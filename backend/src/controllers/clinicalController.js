import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';
import { generateNextPatientMrn } from '../utils/patientAccount.js';

export const listPatients = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const q = (req.query.q || '').trim();

  const where = {
    hospitalId,
    ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    ...(req.user.role === 'PATIENT' ? { userId: req.user.id } : {}),
    ...(q
      ? {
          OR: [
            { mrn: { contains: q, mode: 'insensitive' } },
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
            { phone: { contains: q, mode: 'insensitive' } },
            { appointments: { some: { appointmentNo: { contains: q, mode: 'insensitive' } } } },
          ],
        }
      : {}),
  };

  const patients = await prisma.patient.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  res.status(200).json({ success: true, data: { patients } });
});

export const createPatient = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const phoneTrim = req.body.phone.trim();
  const firstTrim = req.body.firstName.trim();
  const lastTrim = req.body.lastName.trim();

  if (!req.body.allowDuplicate) {
    const duplicate = await prisma.patient.findFirst({
      where: {
        hospitalId,
        phone: phoneTrim,
        firstName: { equals: firstTrim, mode: 'insensitive' },
      },
      select: { id: true, mrn: true, firstName: true, lastName: true, phone: true },
    });
    if (duplicate) {
      throw new ApiError(
        409,
        `Possible duplicate patient detected: ${duplicate.firstName} ${duplicate.lastName} (${duplicate.mrn}, ${duplicate.phone}).`,
        { duplicate }
      );
    }
  }

  const patient = await prisma.$transaction(async (tx) => {
    const mrn = await generateNextPatientMrn(tx);
    const normalizedEmail = req.body.email?.trim().toLowerCase() || null;

    let linkedUserId = null;
    if (normalizedEmail) {
      const existingPatientUser = await tx.user.findFirst({
        where: { hospitalId, email: normalizedEmail, role: 'PATIENT', patientRecord: null },
        select: { id: true },
      });
      if (existingPatientUser) linkedUserId = existingPatientUser.id;
    }

    return tx.patient.create({
      data: {
        hospitalId,
        branchId: targetBranch,
        mrn,
        qrToken: `QR-${mrn}-${Date.now()}`,
        userId: linkedUserId,
        firstName: firstTrim,
        lastName: lastTrim,
        dateOfBirth: new Date(req.body.dateOfBirth),
        gender: req.body.gender,
        bloodGroup: req.body.bloodGroup || null,
        phone: phoneTrim,
        email: normalizedEmail,
        address: req.body.address || null,
        emergencyContact: req.body.emergencyContact || null,
        emergencyPhone: req.body.emergencyPhone || null,
        allergies: req.body.allergies || null,
        existingDiseases: req.body.existingDiseases || null,
        medicalHistory: req.body.medicalHistory || null,
        consentSigned: Boolean(req.body.consentSigned),
      },
    });
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PATIENT_REGISTERED',
    resource: 'Patient',
    resourceId: patient.id,
    req,
  });

  res.status(201).json({ success: true, message: 'Patient registered.', data: { patient } });
});

export const updatePatient = asyncHandler(async (req, res) => {
  const existing = await prisma.patient.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Patient not found.');
  }

  const patient = await prisma.patient.update({
    where: { id: existing.id },
    data: {
      firstName: req.body.firstName?.trim() ?? existing.firstName,
      lastName: req.body.lastName?.trim() ?? existing.lastName,
      phone: req.body.phone?.trim() ?? existing.phone,
      email: req.body.email !== undefined ? req.body.email : existing.email,
      bloodGroup: req.body.bloodGroup !== undefined ? req.body.bloodGroup : existing.bloodGroup,
      address: req.body.address !== undefined ? req.body.address : existing.address,
      emergencyContact: req.body.emergencyContact !== undefined ? req.body.emergencyContact : existing.emergencyContact,
      emergencyPhone: req.body.emergencyPhone !== undefined ? req.body.emergencyPhone : existing.emergencyPhone,
      allergies: req.body.allergies !== undefined ? req.body.allergies : existing.allergies,
      existingDiseases: req.body.existingDiseases !== undefined ? req.body.existingDiseases : existing.existingDiseases,
      medicalHistory: req.body.medicalHistory !== undefined ? req.body.medicalHistory : existing.medicalHistory,
      consentSigned: req.body.consentSigned !== undefined ? Boolean(req.body.consentSigned) : existing.consentSigned,
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PATIENT_UPDATED',
    resource: 'Patient',
    resourceId: patient.id,
    req,
  });

  res.status(200).json({ success: true, message: 'Patient profile updated.', data: { patient } });
});

export const getPatientById = asyncHandler(async (req, res) => {
  const isReception = req.user.role === 'RECEPTIONIST';
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      appointments: {
        include: {
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          department: { select: { name: true } },
        },
        orderBy: { scheduledAt: 'desc' },
        take: 15,
      },
      admissions: { include: { bed: { include: { ward: { select: { name: true } } } } }, orderBy: { admittedAt: 'desc' }, take: 10 },
      invoices: { orderBy: { issuedAt: 'desc' }, take: 10 },
      ...(!isReception
        ? {
            opdVisits: { orderBy: { visitedAt: 'desc' }, take: 10 },
            labOrders: { orderBy: { orderedAt: 'desc' }, take: 10 },
            radiologyOrders: { orderBy: { orderedAt: 'desc' }, take: 10 },
            prescriptions: { orderBy: { createdAt: 'desc' }, take: 10 },
          }
        : {}),
    },
  });

  if (!patient || patient.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Patient record not found.');
  }
  if (req.user.role === 'PATIENT' && patient.userId !== req.user.id) {
    throw new ApiError(403, 'Patients can only access their own medical record.');
  }

  // Strip sensitive EHR fields for front-desk staff while keeping registration, emergency contact, and logistics
  const safePatient = isReception
    ? { ...patient, allergies: undefined, existingDiseases: undefined, medicalHistory: undefined }
    : patient;

  res.status(200).json({ success: true, data: { patient: safePatient } });
});

export const listAppointments = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const appointments = await prisma.appointment.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
      ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}),
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
      doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      department: { select: { name: true, code: true } },
    },
    orderBy: { scheduledAt: 'asc' },
    take: 100,
  });

  res.status(200).json({ success: true, data: { appointments } });
});

export const createAppointment = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const scheduledDate = new Date(req.body.scheduledAt);
  if (Number.isNaN(scheduledDate.getTime())) {
    throw new ApiError(400, 'Invalid appointment date/time.');
  }

  const doctor = await prisma.staffProfile.findUnique({
    where: { id: req.body.doctorId },
    include: { user: { select: { firstName: true, lastName: true, isActive: true, role: true } } },
  });
  if (!doctor || !doctor.user?.isActive || doctor.user?.role !== 'DOCTOR') {
    throw new ApiError(404, 'Selected doctor not found or inactive.');
  }
  if (!doctor.isAvailable && req.body.bookingSource === 'WALK_IN') {
    throw new ApiError(409, `Dr. ${doctor.user.firstName} ${doctor.user.lastName} is currently marked unavailable for walk-in intake.`);
  }

  // Prevent doctor double-booking within +/- 14 minutes of the slot
  const slotStart = new Date(scheduledDate.getTime() - 14 * 60 * 1000);
  const slotEnd = new Date(scheduledDate.getTime() + 14 * 60 * 1000);
  const slotConflict = await prisma.appointment.findFirst({
    where: {
      doctorId: req.body.doctorId,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      scheduledAt: { gte: slotStart, lte: slotEnd },
    },
  });
  if (slotConflict) {
    throw new ApiError(409, `Dr. ${doctor.user.firstName} ${doctor.user.lastName} already has an appointment booked at this time slot.`);
  }

  const dayStart = new Date(scheduledDate);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(scheduledDate);
  dayEnd.setHours(23, 59, 59, 999);
  const dupPatient = await prisma.appointment.findFirst({
    where: {
      patientId: req.body.patientId,
      doctorId: req.body.doctorId,
      status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] },
      scheduledAt: { gte: dayStart, lte: dayEnd },
    },
  });
  if (dupPatient) {
    throw new ApiError(409, 'Patient already has an active appointment with this doctor on the selected date.');
  }

  const appointment = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73602)');
    const maxTok = await tx.appointment.aggregate({
      _max: { tokenNumber: true },
      where: { branchId: targetBranch, scheduledAt: { gte: dayStart, lte: dayEnd } },
    });
    const nextToken = (maxTok._max.tokenNumber || 100) + 1;

    return tx.appointment.create({
      data: {
        branchId: targetBranch,
        appointmentNo: `APT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        tokenNumber: nextToken,
        patientId: req.body.patientId,
        doctorId: req.body.doctorId,
        departmentId: req.body.departmentId,
        scheduledAt: scheduledDate,
        bookingSource: req.body.bookingSource || 'WALK_IN',
        reason: req.body.reason || null,
      },
      include: {
        patient: { select: { firstName: true, lastName: true, mrn: true } },
        department: { select: { name: true } },
      },
    });
  });

  await prisma.notification.create({
    data: {
      role: 'DOCTOR',
      title: `New Appointment #${appointment.tokenNumber}`,
      message: `${appointment.patient.firstName} ${appointment.patient.lastName} (${appointment.patient.mrn}) scheduled in ${appointment.department.name}.`,
      severity: 'INFO',
    },
  });

  emitHospitalEvent({
    hospitalId,
    branchId: targetBranch,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'RECEPTIONIST', 'NURSE'],
    event: 'appointment:created',
    payload: {
      appointmentNo: appointment.appointmentNo,
      tokenNumber: appointment.tokenNumber,
      patientName: `${appointment.patient.firstName} ${appointment.patient.lastName}`,
    },
  });

  res.status(201).json({ success: true, message: 'Appointment scheduled.', data: { appointment } });
});

export const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const appointment = await prisma.appointment.update({
    where: { id: req.params.id },
    data: { status: req.body.status },
  });
  res.status(200).json({ success: true, message: 'Appointment status updated.', data: { appointment } });
});

export const listOpdVisits = asyncHandler(async (req, res) => {
  const visits = await prisma.opdVisit.findMany({
    where: { patient: { hospitalId: req.user.hospitalId } },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: { visitedAt: 'desc' },
    take: 50,
  });
  res.status(200).json({ success: true, data: { visits } });
});

export const createOpdVisit = asyncHandler(async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const created = await tx.opdVisit.create({
      data: {
        appointmentId: req.body.appointmentId || null,
        patientId: req.body.patientId,
        doctorId: req.body.doctorId,
        vitalsJson: req.body.vitalsJson || null,
        symptoms: req.body.symptoms || null,
        diagnosis: req.body.diagnosis || null,
        treatmentPlan: req.body.treatmentPlan || null,
        followUpDate: req.body.followUpDate ? new Date(req.body.followUpDate) : null,
      },
    });
    if (req.body.appointmentId) {
      await tx.appointment.update({
        where: { id: req.body.appointmentId },
        data: { status: 'COMPLETED' },
      });
    }

    const doctorRecord = await tx.staffProfile.findUnique({
      where: { id: req.body.doctorId },
      include: { user: { select: { firstName: true, lastName: true } } },
    });
    const doctorLabel = doctorRecord?.user
      ? `Dr. ${doctorRecord.user.firstName} ${doctorRecord.user.lastName}`
      : `${req.user.firstName} ${req.user.lastName}`;

    if (req.body.diagnosis?.trim()) {
      await tx.diagnosis.create({
        data: {
          opdVisitId: created.id,
          patientId: req.body.patientId,
          description: req.body.diagnosis.trim(),
          isPrimary: true,
          diagnosedBy: doctorLabel,
        },
      });
    }

    if (req.body.treatmentPlan?.trim()) {
      await tx.treatmentPlan.create({
        data: {
          patientId: req.body.patientId,
          doctorId: req.body.doctorId,
          opdVisitId: created.id,
          title: req.body.diagnosis?.trim() ? `Plan: ${req.body.diagnosis.trim().slice(0, 80)}` : 'OPD Care Plan',
          instructions: req.body.treatmentPlan.trim(),
          status: 'ACTIVE',
        },
      });
    }

    if (req.body.diagnosis?.trim() || req.body.treatmentPlan?.trim() || req.body.symptoms?.trim()) {
      await tx.medicalRecord.create({
        data: {
          patientId: req.body.patientId,
          opdVisitId: created.id,
          recordType: 'CONSULTATION',
          title: req.body.diagnosis?.trim() || 'OPD Clinical Consultation',
          summary: [
            req.body.symptoms ? `Symptoms: ${req.body.symptoms}` : null,
            req.body.diagnosis ? `Diagnosis: ${req.body.diagnosis}` : null,
            req.body.treatmentPlan ? `Plan: ${req.body.treatmentPlan}` : null,
          ]
            .filter(Boolean)
            .join(' | '),
          recordedBy: doctorLabel,
          isConfidential: false,
        },
      });
    }

    let prescription = null;
    if (Array.isArray(req.body.prescriptionItems) && req.body.prescriptionItems.length > 0) {
      prescription = await tx.prescription.create({
        data: {
          rxNumber: `RX-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
          patientId: req.body.patientId,
          prescriberId: req.body.doctorId,
          opdVisitId: created.id,
          notes: req.body.prescriptionNotes || req.body.treatmentPlan || null,
          status: 'PENDING',
          itemsJson: req.body.prescriptionItems,
          items: {
            create: req.body.prescriptionItems.map((it) => ({
              medicineId: it.medicineId || null,
              medicineName: it.medicineName,
              dosage: it.dosage,
              frequency: it.frequency,
              durationDays: Number(it.durationDays || 5),
              quantity: Number(it.quantity || 10),
              instructions: it.instructions || null,
            })),
          },
        },
        include: { items: true },
      });
    }

    return { visit: created, prescription };
  });

  if (result.prescription) {
    await prisma.notification.create({
      data: {
        role: 'PHARMACIST',
        title: `New Prescription ${result.prescription.rxNumber}`,
        message: `${result.prescription.items.length} medicine item(s) ordered from OPD consultation.`,
        severity: 'INFO',
      },
    });
  }

  res.status(201).json({ success: true, message: 'OPD consultation recorded.', data: result });
});

export const listBedsAndWards = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const wards = await prisma.ward.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    },
    include: { beds: { orderBy: { bedNumber: 'asc' } } },
    orderBy: { code: 'asc' },
  });
  res.status(200).json({ success: true, data: { wards } });
});

export const updateBedStatus = asyncHandler(async (req, res) => {
  const bed = await prisma.bed.update({
    where: { id: req.params.id },
    data: { status: req.body.status },
  });
  res.status(200).json({ success: true, message: 'Bed status updated.', data: { bed } });
});

export const listAdmissions = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const admissions = await prisma.ipdAdmission.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      bed: { include: { ward: { select: { name: true } } } },
      attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
    },
    orderBy: { admittedAt: 'desc' },
    take: 50,
  });
  res.status(200).json({ success: true, data: { admissions } });
});

// Transactional IPD admission preventing double-booking of beds
export const createAdmission = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const admission = await prisma.$transaction(async (tx) => {
    const doctor = await tx.staffProfile.findUnique({
      where: { id: req.body.attendingDoctorId },
      include: { user: { select: { role: true, isActive: true } } },
    });
    if (!doctor || !doctor.user?.isActive || doctor.user?.role !== 'DOCTOR') {
      throw new ApiError(400, 'An active authorized attending doctor is required for inpatient admission.');
    }

    const bed = await tx.bed.findUnique({ where: { id: req.body.bedId } });
    if (!bed) throw new ApiError(404, 'Selected bed not found.');
    if (bed.status !== 'AVAILABLE') {
      throw new ApiError(409, `Bed ${bed.bedNumber} is currently ${bed.status} and cannot be double-booked.`);
    }

    await tx.bed.update({
      where: { id: bed.id },
      data: { status: 'OCCUPIED' },
    });

    const created = await tx.ipdAdmission.create({
      data: {
        branchId: targetBranch,
        admissionNo: `IPD-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        patientId: req.body.patientId,
        attendingDoctorId: req.body.attendingDoctorId,
        bedId: bed.id,
        status: bed.bedType === 'ICU' ? 'IN_ICU' : 'ADMITTED',
        admissionDiagnosis: req.body.admissionDiagnosis || null,
      },
    });

    await tx.bedAllocation.create({
      data: {
        admissionId: created.id,
        bedId: bed.id,
        allocatedBy: `${req.user.firstName} ${req.user.lastName}`,
      },
    });

    return created;
  });

  emitHospitalEvent({
    hospitalId,
    branchId: targetBranch,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'],
    event: 'admission:created',
    payload: { admissionNo: admission.admissionNo },
  });

  res.status(201).json({ success: true, message: 'Patient admitted & bed locked.', data: { admission } });
});

export const transferAdmissionBed = asyncHandler(async (req, res) => {
  const { newBedId, reason } = req.body;
  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.ipdAdmission.findUnique({
      where: { id: req.params.id },
      include: { branch: { select: { hospitalId: true } } },
    });
    if (!existing || existing.branch.hospitalId !== req.user.hospitalId) {
      throw new ApiError(404, 'Admission not found.');
    }
    if (existing.status === 'DISCHARGED') throw new ApiError(400, 'Cannot transfer a discharged patient.');

    const targetBed = await tx.bed.findUnique({ where: { id: newBedId } });
    if (!targetBed) throw new ApiError(404, 'Target bed not found.');
    if (targetBed.status !== 'AVAILABLE') {
      throw new ApiError(409, `Target bed ${targetBed.bedNumber} is ${targetBed.status}.`);
    }

    if (existing.bedId) {
      await tx.bed.update({ where: { id: existing.bedId }, data: { status: 'CLEANING' } });
      await tx.bedAllocation.updateMany({
        where: { admissionId: existing.id, isActive: true },
        data: { isActive: false, releasedAt: new Date() },
      });
    }
    await tx.bed.update({ where: { id: targetBed.id }, data: { status: 'OCCUPIED' } });
    await tx.bedAllocation.create({
      data: {
        admissionId: existing.id,
        bedId: targetBed.id,
        allocatedBy: `${req.user.firstName} ${req.user.lastName}`,
      },
    });
    await tx.patientTransfer.create({
      data: {
        admissionId: existing.id,
        fromBedId: existing.bedId || null,
        toBedId: targetBed.id,
        reason: reason || 'Clinical ward transfer',
        transferredBy: `${req.user.firstName} ${req.user.lastName}`,
      },
    });

    const prevNotes = Array.isArray(existing.progressNotesJson) ? existing.progressNotesJson : [];
    return tx.ipdAdmission.update({
      where: { id: existing.id },
      data: {
        bedId: targetBed.id,
        status: targetBed.bedType === 'ICU' ? 'IN_ICU' : 'TRANSFERRED',
        progressNotesJson: [
          ...prevNotes,
          { note: `Transferred to ${targetBed.bedNumber}: ${reason || 'Clinical transfer'}`, at: new Date().toISOString(), by: `${req.user.firstName} ${req.user.lastName}` },
        ],
      },
    });
  });

  res.status(200).json({ success: true, message: 'Patient transferred to new bed.', data: { admission: updated } });
});

export const dischargePatient = asyncHandler(async (req, res) => {
  const {
    doctorCleared = true,
    nursingCleared = true,
    pharmacyCleared = true,
    billingCleared = true,
    insuranceCleared = true,
    dischargeSummary,
  } = req.body || {};

  if (!doctorCleared || !nursingCleared || !pharmacyCleared || !billingCleared) {
    throw new ApiError(
      400,
      'Discharge checklist incomplete: Doctor, Nursing, Pharmacy, and Billing clearances are all required before final discharge.'
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.ipdAdmission.findUnique({
      where: { id: req.params.id },
      include: { branch: { select: { hospitalId: true } } },
    });
    if (!existing || existing.branch.hospitalId !== req.user.hospitalId) {
      throw new ApiError(404, 'Admission record not found.');
    }
    if (existing.status === 'DISCHARGED') throw new ApiError(400, 'Patient is already discharged.');

    if (existing.bedId) {
      await tx.bed.update({
        where: { id: existing.bedId },
        data: { status: 'CLEANING' },
      });
      await tx.bedAllocation.updateMany({
        where: { admissionId: existing.id, isActive: true },
        data: { isActive: false, releasedAt: new Date() },
      });
    }

    const summaryText = dischargeSummary || 'Clinical discharge completed with full departmental clearance.';
    await tx.discharge.upsert({
      where: { admissionId: existing.id },
      update: {
        doctorCleared,
        nursingCleared,
        pharmacyCleared,
        billingCleared,
        insuranceCleared,
        dischargeSummary: summaryText,
        approvedBy: `${req.user.firstName} ${req.user.lastName}`,
      },
      create: {
        admissionId: existing.id,
        doctorCleared,
        nursingCleared,
        pharmacyCleared,
        billingCleared,
        insuranceCleared,
        dischargeSummary: summaryText,
        approvedBy: `${req.user.firstName} ${req.user.lastName}`,
      },
    });

    const prevNotes = Array.isArray(existing.progressNotesJson) ? existing.progressNotesJson : [];

    return tx.ipdAdmission.update({
      where: { id: existing.id },
      data: {
        status: 'DISCHARGED',
        dischargeSummary: summaryText,
        progressNotesJson: [
          ...prevNotes,
          {
            clearances: { doctorCleared, nursingCleared, pharmacyCleared, billingCleared, insuranceCleared },
            approvedBy: `${req.user.firstName} ${req.user.lastName}`,
            at: new Date().toISOString(),
          },
        ],
        dischargedAt: new Date(),
      },
    });
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PATIENT_DISCHARGED',
    resource: 'IpdAdmission',
    resourceId: updated.id,
    req,
  });

  res.status(200).json({ success: true, message: 'Patient discharged with full clearances and bed marked for cleaning.', data: { admission: updated } });
});

export const listEmergencyCases = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const cases = await prisma.emergencyCase.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    },
    include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    orderBy: { arrivedAt: 'desc' },
    take: 50,
  });
  res.status(200).json({ success: true, data: { cases } });
});

export const createEmergencyCase = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const emergencyCase = await prisma.emergencyCase.create({
    data: {
      branchId: targetBranch,
      caseNo: `ER-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      patientId: req.body.patientId || null,
      walkInName: req.body.walkInName || null,
      triageLevel: req.user.role === 'RECEPTIONIST' ? 'URGENT' : req.body.triageLevel,
      chiefComplaint: req.body.chiefComplaint,
      assignedDoctor: req.body.assignedDoctor || null,
      bedCode: req.body.bedCode || null,
    },
  });

  await prisma.notification.create({
    data: {
      role: 'DOCTOR',
      title: `Emergency Intake ${emergencyCase.caseNo}`,
      message: `${req.body.walkInName || 'Registered Patient'} — ${req.body.chiefComplaint}. Clinical triage verification required.`,
      severity: 'CRITICAL',
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'EMERGENCY_INTAKE_REGISTERED',
    resource: 'EmergencyCase',
    resourceId: emergencyCase.id,
    req,
    metadata: { triageLevel: emergencyCase.triageLevel, registeredByRole: req.user.role },
  });

  emitHospitalEvent({
    hospitalId,
    branchId: targetBranch,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'AMBULANCE_MANAGER'],
    event: 'emergency:alert',
    payload: {
      caseNo: emergencyCase.caseNo,
      triageLevel: emergencyCase.triageLevel,
      chiefComplaint: emergencyCase.chiefComplaint,
    },
  });

  res.status(201).json({ success: true, message: 'Emergency triage recorded.', data: { emergencyCase } });
});

export const listClinicalPrescriptions = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const patientId = (req.query.patientId || '').trim();
  const prescriptions = await prisma.prescription.findMany({
    where: {
      patient: { hospitalId },
      ...(patientId ? { patientId } : {}),
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
      prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
      items: true,
    },
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  res.status(200).json({ success: true, data: { prescriptions } });
});

export const createClinicalPrescription = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  if (!patient || patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Patient not found.');
  }

  let prescriberId = req.body.prescriberId || null;
  if (!prescriberId) {
    const ownProfile = await prisma.staffProfile.findUnique({ where: { userId: req.user.id } });
    if (ownProfile) {
      prescriberId = ownProfile.id;
    } else {
      const fallbackDoc = await prisma.staffProfile.findFirst({ where: { user: { hospitalId, role: 'DOCTOR', isActive: true } } });
      prescriberId = fallbackDoc?.id || null;
    }
  }
  if (!prescriberId) {
    throw new ApiError(400, 'An active prescribing clinician profile is required.');
  }

  const prescription = await prisma.prescription.create({
    data: {
      rxNumber: `RX-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      patientId: patient.id,
      prescriberId,
      opdVisitId: req.body.opdVisitId || null,
      admissionId: req.body.admissionId || null,
      notes: req.body.notes || null,
      status: 'PENDING',
      itemsJson: req.body.items,
      items: {
        create: req.body.items.map((it) => ({
          medicineId: it.medicineId || null,
          medicineName: it.medicineName,
          dosage: it.dosage,
          frequency: it.frequency,
          durationDays: Number(it.durationDays || 5),
          quantity: Number(it.quantity || 10),
          instructions: it.instructions || null,
        })),
      },
    },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
      items: true,
    },
  });

  await prisma.notification.create({
    data: {
      role: 'PHARMACIST',
      title: `New E-Prescription ${prescription.rxNumber}`,
      message: `${patient.firstName} ${patient.lastName} (${patient.mrn}): ${prescription.items.length} medication item(s) ready for pharmacy processing.`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PRESCRIPTION_ISSUED',
    resource: 'Prescription',
    resourceId: prescription.id,
    req,
  });

  res.status(201).json({ success: true, message: 'Prescription issued and sent to Pharmacy.', data: { prescription } });
});

export const listClinicalMedicalRecords = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const patientId = (req.query.patientId || '').trim();
  const patientFilter = patientId ? { patientId } : { patient: { hospitalId } };

  const [medicalRecords, diagnoses, treatmentPlans, allergies, opdVisits, admissions] = await Promise.all([
    prisma.medicalRecord.findMany({
      where: patientFilter,
      include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
      orderBy: { recordedAt: 'desc' },
      take: 40,
    }),
    prisma.diagnosis.findMany({
      where: patientFilter,
      include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
      orderBy: { diagnosedAt: 'desc' },
      take: 40,
    }),
    prisma.treatmentPlan.findMany({
      where: patientFilter,
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 40,
    }),
    prisma.allergy.findMany({
      where: patientFilter,
      include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
      orderBy: { notedAt: 'desc' },
      take: 40,
    }),
    prisma.opdVisit.findMany({
      where: patientFilter,
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { visitedAt: 'desc' },
      take: 30,
    }),
    prisma.ipdAdmission.findMany({
      where: patientFilter,
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
        bed: { include: { ward: { select: { name: true } } } },
      },
      orderBy: { admittedAt: 'desc' },
      take: 20,
    }),
  ]);

  res.status(200).json({
    success: true,
    data: { medicalRecords, diagnoses, treatmentPlans, allergies, opdVisits, admissions },
  });
});

export const createClinicalRecordEntry = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  if (!patient || patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Patient not found.');
  }
  const actorName = `${req.user.role === 'DOCTOR' ? 'Dr. ' : ''}${req.user.firstName} ${req.user.lastName}`;
  const entryType = req.body.entryType || 'RECORD';

  let created = null;
  if (entryType === 'DIAGNOSIS') {
    if (!req.body.summary && !req.body.title) throw new ApiError(400, 'Diagnosis description is required.');
    created = await prisma.diagnosis.create({
      data: {
        patientId: patient.id,
        icdCode: req.body.icdCode || null,
        description: (req.body.summary || req.body.title).trim(),
        isPrimary: req.body.isPrimary ?? true,
        diagnosedBy: actorName,
      },
    });
  } else if (entryType === 'TREATMENT_PLAN') {
    const docProfile =
      (await prisma.staffProfile.findUnique({ where: { userId: req.user.id } })) ||
      (await prisma.staffProfile.findFirst({ where: { user: { hospitalId, role: 'DOCTOR', isActive: true } } }));
    if (!docProfile) throw new ApiError(400, 'Active doctor profile required for treatment plan.');
    created = await prisma.treatmentPlan.create({
      data: {
        patientId: patient.id,
        doctorId: docProfile.id,
        title: (req.body.title || 'Clinical Care Plan').trim(),
        goals: req.body.goals || null,
        instructions: (req.body.summary || req.body.title || 'Follow clinical protocol').trim(),
        status: 'ACTIVE',
      },
    });
  } else if (entryType === 'ALLERGY') {
    if (!req.body.allergen) throw new ApiError(400, 'Allergen name is required.');
    created = await prisma.allergy.create({
      data: {
        patientId: patient.id,
        allergen: req.body.allergen.trim(),
        reaction: req.body.reaction || null,
        severity: req.body.severity || 'MODERATE',
      },
    });
  } else {
    if (!req.body.title || !req.body.summary) throw new ApiError(400, 'Record title and summary are required.');
    created = await prisma.medicalRecord.create({
      data: {
        patientId: patient.id,
        recordType: req.body.recordType || 'CONSULTATION',
        title: req.body.title.trim(),
        summary: req.body.summary.trim(),
        recordedBy: actorName,
        isConfidential: false,
      },
    });
  }

  await recordAuditLog({
    userId: req.user.id,
    action: `CLINICAL_${entryType}_CREATED`,
    resource: 'MedicalRecord',
    resourceId: created.id,
    req,
  });

  res.status(201).json({ success: true, message: `${entryType} recorded in patient chart.`, data: { entry: created } });
});
