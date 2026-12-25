import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';
import { ensurePatientRecordForUser, resolveOrLinkPatientForUser } from '../utils/patientAccount.js';

async function resolveOwnPatient(req) {
  const patient = await resolveOrLinkPatientForUser(req.user);
  if (!patient) {
    throw new ApiError(404, 'No patient profile is linked to this account yet.');
  }
  return patient;
}

export const registerOwnPatientProfile = asyncHandler(async (req, res) => {
  const patient = await prisma.$transaction((tx) =>
    ensurePatientRecordForUser(tx, req.user, {
      firstName: req.body.firstName || req.user.firstName,
      lastName: req.body.lastName || req.user.lastName,
      dateOfBirth: req.body.dateOfBirth,
      gender: req.body.gender,
      bloodGroup: req.body.bloodGroup,
      phone: req.body.phone || req.user.phone,
      email: req.body.email || req.user.email,
      address: req.body.address,
      emergencyContact: req.body.emergencyContact,
      emergencyPhone: req.body.emergencyPhone,
    })
  );
  if (!patient) throw new ApiError(400, 'Unable to initialize patient profile for this branch.');

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_SELF_PROFILE_LINKED', resource: 'Patient', resourceId: patient.id, req });
  res.status(201).json({ success: true, message: `Patient profile active (${patient.mrn}).`, data: { profile: patient } });
});

export const getPatientProfile = asyncHandler(async (req, res) => {
  const patient = await resolveOrLinkPatientForUser(req.user);
  if (!patient) {
    const userAccount = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { firstName: true, lastName: true, email: true, username: true, phone: true, lastLoginAt: true, createdAt: true },
    });
    return res.status(200).json({
      success: true,
      data: { profile: null, userAccount, activity: [] },
    });
  }
  const [userAccount, photoRec, activity] = await Promise.all([
    prisma.user.findUnique({
      where: { id: req.user.id },
      select: { email: true, username: true, phone: true, lastLoginAt: true, createdAt: true },
    }),
    prisma.departmentRecord.findUnique({ where: { referenceNo: `PAT-PHOTO-${patient.id}` } }),
    prisma.auditLog.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      profile: {
        id: patient.id,
        mrn: patient.mrn,
        qrToken: patient.qrToken,
        firstName: patient.firstName,
        lastName: patient.lastName,
        dateOfBirth: patient.dateOfBirth,
        gender: patient.gender,
        bloodGroup: patient.bloodGroup,
        phone: patient.phone,
        email: patient.email || userAccount?.email,
        address: patient.address,
        emergencyContact: patient.emergencyContact,
        emergencyPhone: patient.emergencyPhone,
        createdAt: patient.createdAt,
        photoUrl: photoRec?.detailsJson?.photoUrl || null,
        username: userAccount?.username,
        lastLoginAt: userAccount?.lastLoginAt,
      },
      activity,
    },
  });
});

export const updatePatientProfile = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);

  // Security rule: Reject any attempt by a patient to modify MRN or clinical EHR fields
  const forbiddenFields = ['mrn', 'allergies', 'existingDiseases', 'medicalHistory', 'bloodGroup', 'dateOfBirth', 'gender', 'userId'];
  for (const field of forbiddenFields) {
    if (field in req.body) {
      throw new ApiError(403, `Patients cannot modify protected medical or identity field: ${field}.`);
    }
  }

  const updated = await prisma.patient.update({
    where: { id: patient.id },
    data: {
      phone: req.body.phone ?? patient.phone,
      email: req.body.email !== undefined ? req.body.email : patient.email,
      address: req.body.address !== undefined ? req.body.address : patient.address,
      emergencyContact: req.body.emergencyContact !== undefined ? req.body.emergencyContact : patient.emergencyContact,
      emergencyPhone: req.body.emergencyPhone !== undefined ? req.body.emergencyPhone : patient.emergencyPhone,
    },
  });

  if (req.body.photoUrl !== undefined) {
    const refNo = `PAT-PHOTO-${patient.id}`;
    const existingPhoto = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo } });
    if (existingPhoto) {
      await prisma.departmentRecord.update({
        where: { id: existingPhoto.id },
        data: { detailsJson: { photoUrl: req.body.photoUrl || null } },
      });
    } else if (req.body.photoUrl) {
      await prisma.departmentRecord.create({
        data: {
          branchId: patient.branchId,
          moduleSlug: 'patient-profile-photos',
          referenceNo: refNo,
          title: `Profile Photo — ${patient.mrn}`,
          category: 'PROFILE_MEDIA',
          status: 'ACTIVE',
          createdBy: `${req.user.firstName} ${req.user.lastName}`,
          detailsJson: { photoUrl: req.body.photoUrl },
        },
      });
    }
  }

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_SELF_PROFILE_UPDATED', resource: 'Patient', resourceId: patient.id, req });
  res.status(200).json({ success: true, message: 'Personal contact and emergency details updated.', data: { patient: updated } });
});

export const listBookableDoctorsAndSlots = asyncHandler(async (req, res) => {
  const dateStr = String(req.query.date || new Date().toISOString().slice(0, 10));
  const deptId = String(req.query.departmentId || '').trim();
  const q = String(req.query.q || '').trim().toLowerCase();

  const dayStart = new Date(`${dateStr}T00:00:00.000Z`);
  const dayEnd = new Date(`${dateStr}T23:59:59.999Z`);

  const [departments, doctors, bookedApts] = await Promise.all([
    prisma.department.findMany({
      where: { hospitalId: req.user.hospitalId, isActive: true },
      orderBy: { name: 'asc' },
    }),
    prisma.staffProfile.findMany({
      where: {
        user: { hospitalId: req.user.hospitalId, role: 'DOCTOR', isActive: true },
        ...(deptId ? { departmentId: deptId } : {}),
      },
      include: {
        user: { select: { firstName: true, lastName: true } },
        department: { select: { id: true, name: true, code: true } },
        appointmentSchedules: { where: { isActive: true } },
      },
    }),
    prisma.appointment.findMany({
      where: {
        branch: { hospitalId: req.user.hospitalId },
        scheduledAt: { gte: dayStart, lte: dayEnd },
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      },
      select: { doctorId: true, scheduledAt: true },
    }),
  ]);

  const defaultSlots = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00', '16:00', '16:30'];

  const formattedDoctors = doctors
    .map((d) => {
      const fullName = `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim();
      const docBookedTimes = bookedApts
        .filter((a) => a.doctorId === d.id)
        .map((a) => new Date(a.scheduledAt).toISOString().slice(11, 16));
      const nowMs = Date.now();
      const slots = defaultSlots.map((slot) => {
        const slotIso = `${dateStr}T${slot}:00.000Z`;
        const isPast = new Date(slotIso).getTime() <= nowMs;
        return {
          time: slot,
          iso: slotIso,
          available: !isPast && !docBookedTimes.includes(slot),
        };
      });
      return {
        id: d.id,
        name: fullName,
        specialization: d.specialization || 'General Medicine',
        qualification: d.qualification || 'MBBS, MD',
        consultationFee: Number(d.consultationFee || 600),
        departmentId: d.departmentId,
        departmentName: d.department?.name || 'OPD',
        isAvailable: d.isAvailable,
        shiftPattern: d.shiftPattern,
        slots,
      };
    })
    .filter((d) => !q || `${d.name} ${d.specialization} ${d.departmentName}`.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { date: dateStr, departments, doctors: formattedDoctors } });
});

export const listOwnAppointments = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const appointments = await prisma.appointment.findMany({
    where: { patientId: patient.id },
    include: {
      doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      department: { select: { id: true, name: true, code: true } },
    },
    orderBy: { scheduledAt: 'desc' },
    take: 60,
  });

  // Live queue metrics for any active appointments
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const activeApts = appointments.filter((a) => ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status));
  const queueCards = [];

  for (const apt of activeApts.slice(0, 5)) {
    const docQueue = await prisma.appointment.findMany({
      where: {
        doctorId: apt.doctorId,
        scheduledAt: { gte: todayStart },
        status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] },
      },
      orderBy: { tokenNumber: 'asc' },
    });
    const inConsult = docQueue.find((q) => q.status === 'IN_CONSULTATION');
    const aheadCount = docQueue.filter((q) => q.tokenNumber < apt.tokenNumber && q.status !== 'IN_CONSULTATION').length;
    queueCards.push({
      appointmentId: apt.id,
      appointmentNo: apt.appointmentNo,
      tokenNumber: apt.tokenNumber,
      status: apt.status,
      doctorName: `Dr. ${apt.doctor?.user?.firstName || ''} ${apt.doctor?.user?.lastName || ''}`.trim(),
      doctorAvailable: apt.doctor?.isAvailable ?? true,
      departmentName: apt.department?.name || 'OPD',
      scheduledAt: apt.scheduledAt,
      currentServingToken: inConsult?.tokenNumber || docQueue[0]?.tokenNumber || null,
      queuePosition: aheadCount + 1,
      estimatedWaitMin: docQueue.length > 0 ? aheadCount * 15 : null,
    });
  }

  res.status(200).json({ success: true, data: { appointments, queueCards } });
});

export const bookOwnAppointment = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const scheduledAt = new Date(req.body.scheduledAt);
  if (Number.isNaN(scheduledAt.getTime())) throw new ApiError(400, 'Invalid appointment date/time.');
  if (scheduledAt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Appointments cannot be booked in the past. Please choose a future date and time.');
  }

  const doctor = await prisma.staffProfile.findUnique({
    where: { id: req.body.doctorId },
    include: { user: { select: { hospitalId: true, firstName: true, lastName: true } }, department: true },
  });
  if (!doctor || doctor.user.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Selected doctor not found.');
  }
  const departmentId = req.body.departmentId || doctor.departmentId;
  if (!departmentId) throw new ApiError(400, 'Department is required for booking.');

  const slotStart = new Date(scheduledAt.getTime() - 14 * 60 * 1000);
  const slotEnd = new Date(scheduledAt.getTime() + 14 * 60 * 1000);

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74001)');
    const conflict = await tx.appointment.findFirst({
      where: {
        doctorId: doctor.id,
        status: { notIn: ['CANCELLED', 'NO_SHOW'] },
        scheduledAt: { gte: slotStart, lte: slotEnd },
      },
    });
    if (conflict) {
      throw new ApiError(409, 'Selected time slot is already booked. Please choose another available slot.');
    }

    const dayStart = new Date(scheduledAt);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(scheduledAt);
    dayEnd.setHours(23, 59, 59, 999);
    const latest = await tx.appointment.findFirst({
      where: { branchId: patient.branchId, scheduledAt: { gte: dayStart, lte: dayEnd } },
      orderBy: { tokenNumber: 'desc' },
    });
    const nextToken = (latest?.tokenNumber || 0) + 1;

    return tx.appointment.create({
      data: {
        branchId: patient.branchId,
        appointmentNo: `APT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        tokenNumber: nextToken,
        patientId: patient.id,
        doctorId: doctor.id,
        departmentId,
        scheduledAt,
        bookingSource: 'ONLINE',
        status: 'SCHEDULED',
        reason: req.body.reason || 'Patient Portal Online Consultation',
      },
      include: {
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: { select: { name: true } },
      },
    });
  });

  await prisma.notification.create({
    data: {
      role: 'RECEPTIONIST',
      title: `New Patient Booking ${created.appointmentNo}`,
      message: `${patient.firstName} ${patient.lastName} booked Token #${created.tokenNumber} with Dr. ${doctor.user.firstName} ${doctor.user.lastName}.`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_APPOINTMENT_BOOKED', resource: 'Appointment', resourceId: created.id, req });
  emitHospitalEvent({
    hospitalId: req.user.hospitalId,
    branchId: patient.branchId,
    roles: ['SUPER_ADMIN', 'RECEPTIONIST', 'DOCTOR'],
    event: 'queue:updated',
    payload: { appointmentNo: created.appointmentNo, tokenNumber: created.tokenNumber },
  });

  res.status(201).json({ success: true, message: `Appointment ${created.appointmentNo} booked (Token #${created.tokenNumber}).`, data: { appointment: created } });
});

export const rescheduleOwnAppointment = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const apt = await prisma.appointment.findUnique({ where: { id: req.params.id } });
  if (!apt || apt.patientId !== patient.id) throw new ApiError(404, 'Appointment not found for your account.');
  if (['COMPLETED', 'CANCELLED', 'IN_CONSULTATION'].includes(apt.status)) {
    throw new ApiError(400, `Cannot reschedule an appointment in ${apt.status} status.`);
  }

  const newScheduledAt = new Date(req.body.scheduledAt);
  if (Number.isNaN(newScheduledAt.getTime())) throw new ApiError(400, 'Invalid date/time.');
  const slotStart = new Date(newScheduledAt.getTime() - 14 * 60 * 1000);
  const slotEnd = new Date(newScheduledAt.getTime() + 14 * 60 * 1000);

  const conflict = await prisma.appointment.findFirst({
    where: {
      id: { not: apt.id },
      doctorId: apt.doctorId,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      scheduledAt: { gte: slotStart, lte: slotEnd },
    },
  });
  if (conflict) throw new ApiError(409, 'Target time slot is already booked.');

  const updated = await prisma.appointment.update({
    where: { id: apt.id },
    data: { scheduledAt: newScheduledAt, reason: req.body.reason ?? apt.reason, status: 'SCHEDULED' },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_APPOINTMENT_RESCHEDULED', resource: 'Appointment', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Appointment rescheduled cleanly.', data: { appointment: updated } });
});

export const cancelOwnAppointment = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const apt = await prisma.appointment.findUnique({ where: { id: req.params.id } });
  if (!apt || apt.patientId !== patient.id) throw new ApiError(404, 'Appointment not found for your account.');
  if (['COMPLETED', 'CANCELLED'].includes(apt.status)) {
    throw new ApiError(400, `Appointment is already ${apt.status.toLowerCase()}.`);
  }

  const updated = await prisma.appointment.update({
    where: { id: apt.id },
    data: { status: 'CANCELLED', reason: req.body.reason ? `${apt.reason || ''} [Cancelled: ${req.body.reason}]` : apt.reason },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_APPOINTMENT_CANCELLED', resource: 'Appointment', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Appointment ${updated.appointmentNo} cancelled.`, data: { appointment: updated } });
});

export const getOwnMedicalRecords = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const [opdVisits, diagnoses, clinicalNotes, treatmentPlans, medicalRecords, admissions, prescriptions, vitalSigns, documents] = await Promise.all([
    prisma.opdVisit.findMany({
      where: { patientId: patient.id },
      include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { visitedAt: 'desc' },
    }),
    prisma.diagnosis.findMany({ where: { patientId: patient.id }, orderBy: { diagnosedAt: 'desc' } }),
    prisma.clinicalNote.findMany({
      where: { patientId: patient.id, authorRole: { in: ['DOCTOR', 'SUPER_ADMIN'] } },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.treatmentPlan.findMany({
      where: { patientId: patient.id },
      include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { startDate: 'desc' },
    }),
    prisma.medicalRecord.findMany({ where: { patientId: patient.id }, orderBy: { recordedAt: 'desc' } }),
    prisma.ipdAdmission.findMany({
      where: { patientId: patient.id },
      include: { bed: { include: { ward: true } }, discharge: true, attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { admittedAt: 'desc' },
    }),
    prisma.prescription.findMany({
      where: { patientId: patient.id },
      include: {
        items: true,
        dispenses: { include: { batch: { include: { medicine: true } } } },
        prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.vitalSigns.findMany({
      where: { patientId: patient.id },
      orderBy: { recordedAt: 'desc' },
      take: 15,
    }),
    prisma.patientDocument.findMany({
      where: { patientId: patient.id },
      orderBy: { uploadedAt: 'desc' },
    }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      allergies: patient.allergies || 'No documented allergies',
      existingDiseases: patient.existingDiseases || 'None recorded',
      medicalHistory: patient.medicalHistory || 'No prior surgical/chronic history recorded',
      opdVisits,
      diagnoses,
      clinicalNotes,
      treatmentPlans,
      medicalRecords,
      admissions,
      prescriptions,
      vitalSigns,
      documents,
    },
  });
});

export const getOwnLabAndRadiologyReports = asyncHandler(async (req, res) => {
  const patient = await resolveOwnPatient(req);
  const [rawLab, rawRad] = await Promise.all([
    prisma.labOrder.findMany({
      where: { patientId: patient.id },
      include: { items: { include: { test: true } }, sampleCollection: true, results: { orderBy: { createdAt: 'desc' } } },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.radiologyOrder.findMany({
      where: { patientId: patient.id },
      include: { report: true },
      orderBy: { orderedAt: 'desc' },
    }),
  ]);

  // Privacy Guard: Never expose unreleased lab results or radiology impressions before release
  const labOrders = rawLab.map((o) =>
    o.status === 'APPROVED' || Boolean(o.releasedAt)
      ? o
      : { ...o, resultValue: null, results: [], isCritical: false }
  );
  const radiologyOrders = rawRad.map((o) =>
    o.status === 'APPROVED' || Boolean(o.releasedAt)
      ? o
      : { ...o, findings: null, report: null }
  );

  res.status(200).json({ success: true, data: { labOrders, radiologyOrders } });
});

export const getOwnNotifications = asyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { OR: [{ role: 'PATIENT' }, { role: null }] },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  res.status(200).json({ success: true, data: { notifications } });
});
