import { prisma } from '../config/database.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { recordAudit, createNotification } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';
import { sendTransactionalEmail } from '../services/brevoService.js';

export const listPatients = asyncHandler(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const patients = await prisma.patient.findMany({
    where: {
      hospitalId: req.user.hospitalId,
      ...(req.user.role === 'PATIENT' ? { userId: req.user.id } : {}),
      ...(q
        ? {
            OR: [
              { mrn: { contains: q, mode: 'insensitive' } },
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
              { phone: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 80,
  });
  res.json({ success: true, data: { patients } });
});

export const createPatient = asyncHandler(async (req, res) => {
  const { firstName, lastName, dateOfBirth, gender, bloodGroup, phone, email, address, emergencyContact, emergencyPhone, allergies, medicalHistory } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });

  const dup = await prisma.patient.findFirst({ where: { hospitalId: req.user.hospitalId, phone: phone.trim(), firstName: { equals: firstName.trim(), mode: 'insensitive' } } });
  if (dup) throw new ApiError(409, `Patient already registered under MRN ${dup.mrn}.`);

  const patient = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(88001)');
    const maxRow = await tx.$queryRawUnsafe(`SELECT COALESCE(MAX(CAST(NULLIF(SUBSTRING(mrn FROM '([0-9]+)$'), '') AS BIGINT)), 0) AS n FROM "Patient"`);
    const mrn = `M360-2026-${String(Number(maxRow?.[0]?.n || 0) + 1).padStart(4, '0')}`;
    return tx.patient.create({
      data: {
        hospitalId: req.user.hospitalId,
        branchId: branch.id,
        mrn,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dateOfBirth: new Date(dateOfBirth),
        gender,
        bloodGroup: bloodGroup || null,
        phone: phone.trim(),
        email: email?.trim().toLowerCase() || null,
        address: address || null,
        emergencyContact: emergencyContact || null,
        emergencyPhone: emergencyPhone || null,
        allergies: allergies || null,
        medicalHistory: medicalHistory || null,
      },
    });
  });

  await recordAudit({ userId: req.user.id, action: 'WALKIN_PATIENT_REGISTERED', resource: 'Patient', resourceId: patient.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['RECEPTIONIST', 'DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'], event: 'patient:registered', payload: { mrn: patient.mrn } });
  res.status(201).json({ success: true, message: `Patient registered (${patient.mrn}).`, data: { patient } });
});

export const getPatientChart = asyncHandler(async (req, res) => {
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      appointments: { include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } }, department: true }, orderBy: { scheduledAt: 'desc' } },
      consultations: { include: { diagnoses: true, doctor: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { createdAt: 'desc' } },
      prescriptions: { include: { items: { include: { medicine: true } }, prescriber: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { createdAt: 'desc' } },
      vitals: { orderBy: { recordedAt: 'desc' }, take: 15 },
      nursingNotes: { orderBy: { createdAt: 'desc' }, take: 15 },
      intakeOutputs: { orderBy: { recordedAt: 'desc' }, take: 10 },
      medAdmins: { orderBy: { administeredAt: 'desc' }, take: 15 },
      admissions: { include: { bed: { include: { ward: true } }, dischargeSummary: true }, orderBy: { admittedAt: 'desc' } },
      labOrders: { include: { test: true, result: true }, orderBy: { orderedAt: 'desc' } },
      radiologyOrders: { include: { report: true }, orderBy: { orderedAt: 'desc' } },
      invoices: { include: { items: true, payments: true }, orderBy: { issuedAt: 'desc' } },
    },
  });
  if (!patient || patient.hospitalId !== req.user.hospitalId) throw new ApiError(404, 'Patient not found.');
  if (req.user.role === 'PATIENT' && patient.userId !== req.user.id) {
    throw new ApiError(403, 'Patients may only view their own medical records.');
  }

  // Privacy Shield: Hide unreleased Lab & Radiology results from Patient view
  const safeLabOrders =
    req.user.role === 'PATIENT'
      ? patient.labOrders.map((l) => (l.status === 'RELEASED' ? l : { ...l, result: null }))
      : patient.labOrders;
  const safeRadOrders =
    req.user.role === 'PATIENT'
      ? patient.radiologyOrders.map((r) => (r.status === 'RELEASED' ? r : { ...r, report: null }))
      : patient.radiologyOrders;

  res.json({ success: true, data: { patient: { ...patient, labOrders: safeLabOrders, radiologyOrders: safeRadOrders } } });
});

export const listDoctorsWithSlots = asyncHandler(async (req, res) => {
  const dateStr = String(req.query.date || new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const q = String(req.query.q || '').trim().toLowerCase();
  const deptId = String(req.query.departmentId || '').trim();

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);
  const defaultSlots = ['09:00', '09:30', '10:00', '10:30', '11:00', '14:00', '14:30', '15:00', '16:00'];

  const [doctors, booked] = await Promise.all([
    prisma.staffProfile.findMany({
      where: { user: { hospitalId: req.user.hospitalId, role: 'DOCTOR', isActive: true }, ...(deptId ? { departmentId: deptId } : {}) },
      include: { user: { select: { firstName: true, lastName: true } }, department: true },
    }),
    prisma.appointment.findMany({
      where: { branch: { hospitalId: req.user.hospitalId }, scheduledAt: { gte: dayStart, lte: dayEnd }, status: { not: 'CANCELLED' } },
      select: { doctorId: true, scheduledAt: true },
    }),
  ]);

  const nowMs = Date.now();
  const formatted = doctors
    .map((d) => {
      const taken = booked.filter((b) => b.doctorId === d.id).map((b) => new Date(b.scheduledAt).toISOString().slice(11, 16));
      return {
        id: d.id,
        name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
        specialization: d.specialization,
        qualification: d.qualification,
        experienceYears: d.experienceYears,
        consultationFee: Number(d.consultationFee),
        departmentId: d.departmentId,
        departmentName: d.department.name,
        isAvailable: d.isAvailable,
        slots: defaultSlots.map((time) => {
          const iso = `${dateStr}T${time}:00.000Z`;
          return { time, iso, available: new Date(iso).getTime() > nowMs && !taken.includes(time) };
        }),
      };
    })
    .filter((d) => !q || `${d.name} ${d.specialization} ${d.departmentName}`.toLowerCase().includes(q));

  res.json({ success: true, data: { date: dateStr, doctors: formatted } });
});

export const listAppointments = asyncHandler(async (req, res) => {
  const appointments = await prisma.appointment.findMany({
    where: {
      branch: { hospitalId: req.user.hospitalId },
      ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}),
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
      doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      department: true,
    },
    orderBy: { scheduledAt: 'desc' },
    take: 100,
  });
  res.json({ success: true, data: { appointments } });
});

export const createAppointment = asyncHandler(async (req, res) => {
  const { doctorId, departmentId, scheduledAt, reason, source = 'ONLINE' } = req.body;
  const targetPatientId = req.user.role === 'PATIENT' ? req.user.patient?.id : req.body.patientId;
  if (!targetPatientId) throw new ApiError(400, 'Valid patient record required.');

  const dt = new Date(scheduledAt);
  if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Appointment date/time must be in the future.');
  }

  const doctor = await prisma.staffProfile.findUnique({ where: { id: doctorId }, include: { user: true } });
  if (!doctor || doctor.user.role !== 'DOCTOR') throw new ApiError(404, 'Doctor not found.');

  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const appointment = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(88002)');
    const conflict = await tx.appointment.findFirst({
      where: {
        doctorId,
        status: { not: 'CANCELLED' },
        scheduledAt: { gte: new Date(dt.getTime() - 14 * 60000), lte: new Date(dt.getTime() + 14 * 60000) },
      },
    });
    if (conflict) throw new ApiError(409, 'Selected time slot is already occupied.');

    const dayStart = new Date(dt);
    dayStart.setUTCHours(0, 0, 0, 0);
    const dayEnd = new Date(dt);
    dayEnd.setUTCHours(23, 59, 59, 999);
    const maxTok = await tx.appointment.aggregate({ _max: { tokenNumber: true }, where: { branchId: branch.id, scheduledAt: { gte: dayStart, lte: dayEnd } } });
    const tokenNumber = (maxTok._max.tokenNumber || 0) + 1;

    return tx.appointment.create({
      data: {
        branchId: branch.id,
        appointmentNo: `APT-2026-${String(Date.now()).slice(-6)}`,
        tokenNumber,
        patientId: targetPatientId,
        doctorId,
        departmentId: departmentId || doctor.departmentId,
        scheduledAt: dt,
        source,
        reason: reason || 'Scheduled Hospital Consultation',
      },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true, email: true, userId: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: true,
      },
    });
  });

  await createNotification({
    role: 'DOCTOR',
    title: `New Appointment ${appointment.appointmentNo}`,
    message: `${appointment.patient.firstName} ${appointment.patient.lastName} booked Token #${appointment.tokenNumber}.`,
  });
  if (appointment.patient.email) {
    await sendTransactionalEmail({
      userId: appointment.patient.userId || req.user.id,
      toEmail: appointment.patient.email,
      toName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
      templateKey: 'APPOINTMENT_BOOKED',
      params: {
        appointmentNo: appointment.appointmentNo,
        tokenNumber: appointment.tokenNumber,
        doctorName: `Dr. ${appointment.doctor.user.firstName} ${appointment.doctor.user.lastName}`,
        scheduledAt: new Date(appointment.scheduledAt).toLocaleString(),
      },
      resourceType: 'Appointment',
      resourceId: appointment.id,
    });
  }
  await recordAudit({ userId: req.user.id, action: 'APPOINTMENT_BOOKED', resource: 'Appointment', resourceId: appointment.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['RECEPTIONIST', 'DOCTOR', 'OPD_COORDINATOR', 'PATIENT'], event: 'appointment:created', payload: { appointmentNo: appointment.appointmentNo } });

  res.status(201).json({ success: true, message: `Booked ${appointment.appointmentNo} (Token #${appointment.tokenNumber}).`, data: { appointment } });
});

export const updateAppointmentAction = asyncHandler(async (req, res) => {
  const { status, scheduledAt } = req.body;
  const existing = await prisma.appointment.findUnique({ where: { id: req.params.id }, include: { patient: true } });
  if (!existing) throw new ApiError(404, 'Appointment not found.');
  if (req.user.role === 'PATIENT' && existing.patientId !== req.user.patient?.id) throw new ApiError(403, 'Unauthorized appointment access.');
  if (status === 'CHECKED_IN' && existing.status === 'CHECKED_IN') throw new ApiError(409, 'Patient is already checked in.');

  const updated = await prisma.appointment.update({
    where: { id: existing.id },
    data: {
      status: status || existing.status,
      ...(status === 'CHECKED_IN' ? { checkedInAt: new Date() } : {}),
      ...(scheduledAt ? { scheduledAt: new Date(scheduledAt) } : {}),
    },
    include: { patient: { select: { mrn: true, firstName: true, lastName: true, email: true, userId: true } }, doctor: { include: { user: { select: { firstName: true, lastName: true } } } }, department: true },
  });

  if (updated.patient.email) {
    await sendTransactionalEmail({
      userId: updated.patient.userId || req.user.id,
      toEmail: updated.patient.email,
      toName: `${updated.patient.firstName} ${updated.patient.lastName}`,
      templateKey: updated.status === 'CANCELLED' ? 'APPOINTMENT_CANCELLED' : 'APPOINTMENT_UPDATED',
      params: { appointmentNo: updated.appointmentNo, status: updated.status },
      resourceType: 'Appointment',
      resourceId: updated.id,
    });
  }
  await recordAudit({ userId: req.user.id, action: `APPOINTMENT_${updated.status}`, resource: 'Appointment', resourceId: updated.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['RECEPTIONIST', 'DOCTOR', 'OPD_COORDINATOR', 'PATIENT'], event: 'queue:updated', payload: { appointmentNo: updated.appointmentNo, status: updated.status } });
  res.json({ success: true, message: `Appointment updated to ${updated.status}.`, data: { appointment: updated } });
});

export const createConsultationAndPrescription = asyncHandler(async (req, res) => {
  const { appointmentId, patientId, symptoms, notes, diagnosis, icdCode, treatmentPlan, followUpDate, admitSuggested, rxItems } = req.body;
  const docProfile = req.user.staffProfile || (await prisma.staffProfile.findFirst({ where: { user: { role: 'DOCTOR' } } }));
  if (!docProfile) throw new ApiError(400, 'Active clinician profile required.');

  const result = await prisma.$transaction(async (tx) => {
    const consultation = await tx.consultation.create({
      data: {
        appointmentId: appointmentId || null,
        patientId,
        doctorId: docProfile.id,
        symptoms,
        notes,
        treatmentPlan,
        admitSuggested: Boolean(admitSuggested),
        followUpDate: followUpDate ? new Date(followUpDate) : null,
      },
    });
    await tx.diagnosis.create({
      data: { consultationId: consultation.id, patientId, icdCode: icdCode || null, description: diagnosis, isPrimary: true },
    });
    if (appointmentId) {
      await tx.opdVisit.upsert({
        where: { appointmentId },
        update: { symptoms, examination: notes, followUpDate: followUpDate ? new Date(followUpDate) : null },
        create: { appointmentId, patientId, doctorId: docProfile.id, symptoms, examination: notes, followUpDate: followUpDate ? new Date(followUpDate) : null },
      });
      await tx.appointment.update({ where: { id: appointmentId }, data: { status: 'COMPLETED' } });
    }

    let prescription = null;
    if (Array.isArray(rxItems) && rxItems.length > 0) {
      prescription = await tx.prescription.create({
        data: {
          rxNumber: `RX-2026-${String(Date.now()).slice(-6)}`,
          consultationId: consultation.id,
          patientId,
          prescriberId: docProfile.id,
          notes: treatmentPlan,
          items: {
            create: rxItems.map((it) => ({
              medicineId: it.medicineId,
              dosage: it.dosage,
              frequency: it.frequency,
              durationDays: Number(it.durationDays || 5),
              quantity: Number(it.quantity || 10),
              instructions: it.instructions || null,
            })),
          },
        },
        include: { items: { include: { medicine: true } } },
      });
    }
    return { consultation, prescription };
  });

  if (result.prescription) {
    await createNotification({
      role: 'PHARMACIST',
      title: `New E-Prescription ${result.prescription.rxNumber}`,
      message: `${result.prescription.items.length} medication item(s) awaiting Pharmacy dispensing.`,
    });
    const pat = await prisma.patient.findUnique({ where: { id: patientId }, select: { email: true, firstName: true, lastName: true, userId: true } });
    if (pat?.email) {
      await sendTransactionalEmail({
        userId: pat.userId || null,
        toEmail: pat.email,
        toName: `${pat.firstName} ${pat.lastName}`,
        templateKey: 'PRESCRIPTION_ISSUED',
        params: { rxNumber: result.prescription.rxNumber },
        resourceType: 'Prescription',
        resourceId: result.prescription.id,
      });
    }
  }
  await recordAudit({ userId: req.user.id, action: 'CONSULTATION_SAVED', resource: 'Consultation', resourceId: result.consultation.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['PHARMACIST', 'NURSE', 'PATIENT', 'RECEPTIONIST'], event: 'data:sync', payload: { type: 'consultation' } });
  res.status(201).json({ success: true, message: 'Consultation, Diagnosis & Prescription saved.', data: result });
});

export const recordNursingEntry = asyncHandler(async (req, res) => {
  const { entryType, patientId, ...rest } = req.body;
  const actor = `${req.user.firstName} ${req.user.lastName}`;
  let record = null;

  if (entryType === 'VITALS') {
    record = await prisma.vitalSign.create({
      data: { patientId, bpSystolic: Number(rest.bpSystolic), bpDiastolic: Number(rest.bpDiastolic), pulse: Number(rest.pulse), temperature: Number(rest.temperature), spo2: Number(rest.spo2), respiratoryRate: Number(rest.respiratoryRate || 16), recordedBy: actor },
    });
  } else if (entryType === 'INTAKE_OUTPUT') {
    record = await prisma.intakeOutputRecord.create({
      data: { patientId, intakeMl: Number(rest.intakeMl), outputMl: Number(rest.outputMl), notes: rest.notes || null, recordedBy: actor },
    });
  } else if (entryType === 'MAR') {
    record = await prisma.medicationAdmin.create({
      data: { patientId, medicineName: rest.medicineName, dosage: rest.dosage, route: rest.route || 'ORAL', status: rest.status || 'GIVEN', administeredBy: actor },
    });
  } else {
    record = await prisma.nursingNote.create({
      data: { patientId, noteType: rest.noteType || 'ASSESSMENT', content: rest.content, nurseName: actor },
    });
  }

  await recordAudit({ userId: req.user.id, action: `NURSE_${entryType}_RECORDED`, resource: 'Patient', resourceId: patientId });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['DOCTOR', 'NURSE'], event: 'data:sync', payload: { type: 'nursing', patientId } });
  res.status(201).json({ success: true, message: 'Nursing clinical observation saved.', data: { record } });
});

export const listWardsAndBeds = asyncHandler(async (req, res) => {
  const wards = await prisma.ward.findMany({
    where: { branch: { hospitalId: req.user.hospitalId } },
    include: { beds: { orderBy: { bedNumber: 'asc' } } },
    orderBy: { code: 'asc' },
  });
  res.json({ success: true, data: { wards } });
});

export const updateBedStatus = asyncHandler(async (req, res) => {
  const bed = await prisma.bed.update({ where: { id: req.params.id }, data: { status: req.body.status } });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['BED_MANAGER', 'RECEPTIONIST', 'IPD_COORDINATOR', 'NURSE'], event: 'data:sync', payload: { type: 'bed', bedId: bed.id } });
  res.json({ success: true, data: { bed } });
});

export const listAdmissions = asyncHandler(async (req, res) => {
  const admissions = await prisma.ipdAdmission.findMany({
    where: { branch: { hospitalId: req.user.hospitalId } },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
      bed: { include: { ward: true } },
      attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      dischargeSummary: true,
    },
    orderBy: { admittedAt: 'desc' },
  });
  res.json({ success: true, data: { admissions } });
});

export const createAdmission = asyncHandler(async (req, res) => {
  const { patientId, attendingDoctorId, bedId, diagnosis } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });

  const admission = await prisma.$transaction(async (tx) => {
    const bed = await tx.bed.findUnique({ where: { id: bedId } });
    if (!bed) throw new ApiError(404, 'Bed not found.');
    if (bed.status !== 'AVAILABLE') throw new ApiError(409, `Bed ${bed.bedNumber} is currently ${bed.status}.`);

    await tx.bed.update({ where: { id: bed.id }, data: { status: 'OCCUPIED' } });
    const adm = await tx.ipdAdmission.create({
      data: { branchId: branch.id, admissionNo: `IPD-2026-${String(Date.now()).slice(-6)}`, patientId, attendingDoctorId, bedId: bed.id, diagnosis: diagnosis || 'Inpatient care', status: 'ADMITTED' },
      include: { patient: true, bed: true },
    });
    await tx.bedAllocation.create({ data: { admissionId: adm.id, bedId: bed.id } });
    return adm;
  });

  await recordAudit({ userId: req.user.id, action: 'PATIENT_ADMITTED', resource: 'IpdAdmission', resourceId: admission.id });
  if (admission.patient?.email) {
    await sendTransactionalEmail({
      userId: admission.patient.userId || null,
      toEmail: admission.patient.email,
      toName: `${admission.patient.firstName} ${admission.patient.lastName}`,
      templateKey: 'ADMISSION_CREATED',
      params: { admissionNo: admission.admissionNo, bedNumber: admission.bed?.bedNumber || '' },
      resourceType: 'IpdAdmission',
      resourceId: admission.id,
    });
  }
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['IPD_COORDINATOR', 'NURSE', 'DOCTOR', 'BED_MANAGER', 'BILLING_OFFICER'], event: 'admission:created', payload: { admissionNo: admission.admissionNo } });
  res.status(201).json({ success: true, message: `Patient admitted (${admission.admissionNo}) & bed locked.`, data: { admission } });
});

export const transferAdmissionBed = asyncHandler(async (req, res) => {
  const { newBedId, reason } = req.body;
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.ipdAdmission.findUnique({ where: { id: req.params.id }, include: { bed: true } });
    if (!existing || existing.status === 'DISCHARGED') throw new ApiError(400, 'Active admission required.');
    const target = await tx.bed.findUnique({ where: { id: newBedId } });
    if (!target || target.status !== 'AVAILABLE') throw new ApiError(409, 'Target bed unavailable.');

    await tx.bed.update({ where: { id: existing.bedId }, data: { status: 'CLEANING' } });
    await tx.bed.update({ where: { id: target.id }, data: { status: 'OCCUPIED' } });
    await tx.patientTransfer.create({ data: { admissionId: existing.id, fromBedCode: existing.bed.bedNumber, toBedCode: target.bedNumber, reason: reason || 'Ward transfer' } });
    return tx.ipdAdmission.update({ where: { id: existing.id }, data: { bedId: target.id } });
  });
  res.json({ success: true, message: 'Patient transferred cleanly.', data: { admission: updated } });
});

export const completeDischarge = asyncHandler(async (req, res) => {
  const { summaryText, doctorApproved = true, billingCleared = true } = req.body;
  if (!doctorApproved || !billingCleared) {
    throw new ApiError(400, 'Doctor approval and Billing clearance are both mandatory before completing discharge.');
  }

  const discharged = await prisma.$transaction(async (tx) => {
    const adm = await tx.ipdAdmission.findUnique({ where: { id: req.params.id } });
    if (!adm) throw new ApiError(404, 'Admission not found.');
    if (adm.status === 'DISCHARGED') throw new ApiError(400, 'Already discharged.');

    await tx.bed.update({ where: { id: adm.bedId }, data: { status: 'CLEANING' } });
    await tx.bedAllocation.updateMany({ where: { admissionId: adm.id, releasedAt: null }, data: { releasedAt: new Date() } });
    await tx.dischargeSummary.create({
      data: { admissionId: adm.id, doctorApproved: true, billingCleared: true, summaryText: summaryText || 'Patient clinically stable at discharge.', approvedBy: `${req.user.firstName} ${req.user.lastName}` },
    });
    return tx.ipdAdmission.update({ where: { id: adm.id }, data: { status: 'DISCHARGED', dischargedAt: new Date() } });
  });

  await recordAudit({ userId: req.user.id, action: 'PATIENT_DISCHARGED', resource: 'IpdAdmission', resourceId: discharged.id });
  const patDis = await prisma.patient.findUnique({ where: { id: discharged.patientId }, select: { email: true, firstName: true, lastName: true, userId: true } });
  if (patDis?.email) {
    await sendTransactionalEmail({
      userId: patDis.userId || null,
      toEmail: patDis.email,
      toName: `${patDis.firstName} ${patDis.lastName}`,
      templateKey: 'DISCHARGE_SUMMARY',
      params: { admissionNo: discharged.admissionNo },
      resourceType: 'IpdAdmission',
      resourceId: discharged.id,
    });
  }
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['RECEPTIONIST', 'NURSE', 'BED_MANAGER', 'BILLING_OFFICER', 'PATIENT'], event: 'data:sync', payload: { type: 'discharge', admissionId: discharged.id } });
  res.json({ success: true, message: 'Patient discharged cleanly; bed released to CLEANING status.', data: { admission: discharged } });
});

export const listEmergencies = asyncHandler(async (req, res) => {
  const cases = await prisma.emergencyCase.findMany({
    where: { branch: { hospitalId: req.user.hospitalId } },
    include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    orderBy: { arrivedAt: 'desc' },
  });
  res.json({ success: true, data: { cases } });
});

export const createEmergency = asyncHandler(async (req, res) => {
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const c = await prisma.emergencyCase.create({
    data: {
      branchId: branch.id,
      caseNo: `ER-2026-${String(Date.now()).slice(-6)}`,
      patientId: req.body.patientId || null,
      walkInName: req.body.walkInName || null,
      triageLevel: req.body.triageLevel || 'URGENT',
      chiefComplaint: req.body.chiefComplaint,
      assignedDoctor: req.body.assignedDoctor || 'Dr. Elena Vance',
      assignedNurse: req.body.assignedNurse || 'Priya Menon',
    },
  });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['DOCTOR', 'NURSE', 'EMERGENCY_COORDINATOR'], event: 'emergency:alert', payload: { caseNo: c.caseNo, triageLevel: c.triageLevel } });
  res.status(201).json({ success: true, message: `Emergency case ${c.caseNo} logged.`, data: { case: c } });
});

export const updateEmergency = asyncHandler(async (req, res) => {
  const c = await prisma.emergencyCase.update({
    where: { id: req.params.id },
    data: {
      status: req.body.status,
      triageLevel: req.body.triageLevel || undefined,
      assignedDoctor: req.body.assignedDoctor || undefined,
      resolvedAt: ['DISCHARGED', 'ADMITTED'].includes(req.body.status) ? new Date() : undefined,
    },
  });
  res.json({ success: true, data: { case: c } });
});
