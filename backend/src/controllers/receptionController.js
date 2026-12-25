import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

export const rescheduleAppointment = asyncHandler(async (req, res) => {
  const existing = await prisma.appointment.findUnique({
    where: { id: req.params.id },
    include: { branch: true },
  });
  if (!existing || existing.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Appointment not found.');
  }
  if (['COMPLETED', 'CANCELLED'].includes(existing.status)) {
    throw new ApiError(400, `Cannot reschedule a ${existing.status.toLowerCase()} appointment.`);
  }

  const newScheduledAt = new Date(req.body.scheduledAt);
  if (Number.isNaN(newScheduledAt.getTime())) {
    throw new ApiError(400, 'Invalid scheduled date/time.');
  }
  if (newScheduledAt.getTime() <= Date.now()) {
    throw new ApiError(400, 'Cannot reschedule an appointment to a past date or time.');
  }
  const targetDoctorId = req.body.doctorId || existing.doctorId;

  const slotStart = new Date(newScheduledAt.getTime() - 14 * 60 * 1000);
  const slotEnd = new Date(newScheduledAt.getTime() + 14 * 60 * 1000);
  const conflict = await prisma.appointment.findFirst({
    where: {
      id: { not: existing.id },
      doctorId: targetDoctorId,
      status: { notIn: ['CANCELLED', 'NO_SHOW'] },
      scheduledAt: { gte: slotStart, lte: slotEnd },
    },
  });
  if (conflict) {
    throw new ApiError(409, 'Selected doctor is already booked for that time slot.');
  }

  const appointment = await prisma.appointment.update({
    where: { id: existing.id },
    data: {
      scheduledAt: newScheduledAt,
      doctorId: targetDoctorId,
      departmentId: req.body.departmentId || existing.departmentId,
      reason: req.body.reason !== undefined ? req.body.reason : existing.reason,
      status: 'SCHEDULED',
    },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      department: { select: { name: true } },
    },
  });

  await prisma.notification.create({
    data: {
      role: 'DOCTOR',
      title: `Appointment Rescheduled (${appointment.appointmentNo})`,
      message: `${appointment.patient.firstName} ${appointment.patient.lastName} (${appointment.patient.mrn}) moved to ${newScheduledAt.toISOString().slice(0, 16).replace('T', ' ')}.`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'APPOINTMENT_RESCHEDULED',
    resource: 'Appointment',
    resourceId: appointment.id,
    req,
    metadata: { scheduledAt: newScheduledAt.toISOString() },
  });

  res.status(200).json({ success: true, message: 'Appointment rescheduled cleanly.', data: { appointment } });
});

export const checkInPatient = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.appointment.findUnique({
    where: { id: req.params.id },
    include: {
      branch: true,
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      department: { select: { name: true } },
    },
  });
  if (!existing || existing.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Appointment not found.');
  }
  if (existing.status === 'CHECKED_IN' || existing.status === 'IN_CONSULTATION') {
    throw new ApiError(409, `Patient already checked in with active Token #${existing.tokenNumber}.`);
  }
  if (['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(existing.status)) {
    throw new ApiError(400, `Cannot check in a ${existing.status} appointment.`);
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73602)');
    const waitingBefore = await tx.appointment.count({
      where: {
        branchId: existing.branchId,
        doctorId: existing.doctorId,
        status: { in: ['CHECKED_IN', 'IN_CONSULTATION'] },
        id: { not: existing.id },
      },
    });
    const position = waitingBefore + 1;
    return tx.appointment.update({
      where: { id: existing.id },
      data: {
        status: 'CHECKED_IN',
        queuePosition: position,
        estimatedWaitMin: waitingBefore > 0 ? waitingBefore * 10 : 5,
      },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true, phone: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: { select: { name: true } },
      },
    });
  });

  await prisma.notification.create({
    data: {
      role: 'DOCTOR',
      title: `Patient Checked In (Token #${updated.tokenNumber})`,
      message: `${updated.patient.firstName} ${updated.patient.lastName} checked in for ${updated.department.name}.`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PATIENT_CHECKED_IN',
    resource: 'Appointment',
    resourceId: updated.id,
    req,
    metadata: { tokenNumber: updated.tokenNumber, queuePosition: updated.queuePosition },
  });

  emitHospitalEvent({
    hospitalId,
    branchId: updated.branchId,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'PATIENT'],
    event: 'queue:updated',
    payload: {
      appointmentId: updated.id,
      tokenNumber: updated.tokenNumber,
      status: 'CHECKED_IN',
      patientName: `${updated.patient.firstName} ${updated.patient.lastName}`,
    },
  });

  res.status(200).json({
    success: true,
    message: `Checked in with Token #${updated.tokenNumber}.`,
    data: { appointment: updated, checkedInAt: new Date().toISOString() },
  });
});

export const registerWalkIn = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const doctor = await prisma.staffProfile.findUnique({
    where: { id: req.body.doctorId },
    include: { user: { select: { firstName: true, lastName: true, isActive: true, role: true } } },
  });
  if (!doctor || !doctor.user?.isActive || doctor.user?.role !== 'DOCTOR') {
    throw new ApiError(404, 'Selected doctor not found or inactive.');
  }
  if (!doctor.isAvailable) {
    throw new ApiError(409, `Dr. ${doctor.user.firstName} ${doctor.user.lastName} is currently unavailable.`);
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73601)');
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73602)');

    let patientId = req.body.patientId;
    if (!patientId) {
      if (!req.body.patient) {
        throw new ApiError(400, 'Select an existing patient or provide registration details.');
      }
      const pData = req.body.patient;
      const rows = await tx.$queryRawUnsafe(
        `SELECT COALESCE(MAX(CAST(NULLIF(SUBSTRING(mrn FROM '([0-9]+)$'), '') AS BIGINT)), 0) AS max_num FROM "Patient"`
      );
      const nextNum = Number(rows?.[0]?.max_num || 0) + 1;
      const mrn = `M360-PAT-${String(nextNum).padStart(4, '0')}`;

      const createdPatient = await tx.patient.create({
        data: {
          hospitalId,
          branchId: targetBranch,
          mrn,
          qrToken: `QR-${mrn}-${Date.now()}`,
          firstName: pData.firstName.trim(),
          lastName: pData.lastName.trim(),
          dateOfBirth: new Date(pData.dateOfBirth),
          gender: pData.gender,
          bloodGroup: pData.bloodGroup || null,
          phone: pData.phone.trim(),
          email: pData.email || null,
          address: pData.address || null,
          emergencyContact: pData.emergencyContact || null,
          emergencyPhone: pData.emergencyPhone || null,
          consentSigned: Boolean(pData.consentSigned ?? true),
        },
      });
      patientId = createdPatient.id;
    }

    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date();
    dayEnd.setHours(23, 59, 59, 999);

    const [maxTok, waitingBefore] = await Promise.all([
      tx.appointment.aggregate({
        _max: { tokenNumber: true },
        where: { branchId: targetBranch, scheduledAt: { gte: dayStart, lte: dayEnd } },
      }),
      tx.appointment.count({
        where: { branchId: targetBranch, doctorId: req.body.doctorId, status: { in: ['CHECKED_IN', 'IN_CONSULTATION'] } },
      }),
    ]);

    const nextToken = (maxTok._max.tokenNumber || 100) + 1;
    const appointment = await tx.appointment.create({
      data: {
        branchId: targetBranch,
        appointmentNo: `WLK-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        tokenNumber: nextToken,
        patientId,
        doctorId: req.body.doctorId,
        departmentId: req.body.departmentId,
        scheduledAt: new Date(),
        bookingSource: 'WALK_IN',
        status: 'CHECKED_IN',
        queuePosition: waitingBefore + 1,
        estimatedWaitMin: waitingBefore > 0 ? waitingBefore * 10 : 5,
        reason: req.body.reason || 'Walk-in OPD Visit',
      },
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: { select: { name: true } },
      },
    });

    return appointment;
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'WALK_IN_REGISTERED',
    resource: 'Appointment',
    resourceId: result.id,
    req,
    metadata: { tokenNumber: result.tokenNumber, mrn: result.patient.mrn },
  });

  emitHospitalEvent({
    hospitalId,
    branchId: targetBranch,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'],
    event: 'queue:updated',
    payload: { appointmentId: result.id, tokenNumber: result.tokenNumber, status: 'CHECKED_IN' },
  });

  res.status(201).json({
    success: true,
    message: `Walk-in token #${result.tokenNumber} issued for ${result.patient.firstName} ${result.patient.lastName}.`,
    data: { appointment: result },
  });
});

export const getLiveQueue = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const doctorId = (req.query.doctorId || '').trim();
  const departmentId = (req.query.departmentId || '').trim();

  const queue = await prisma.appointment.findMany({
    where: {
      branch: { hospitalId },
      ...(doctorId ? { doctorId } : {}),
      ...(departmentId ? { departmentId } : {}),
      status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] },
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
      doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      department: { select: { id: true, name: true } },
    },
    orderBy: [{ status: 'asc' }, { tokenNumber: 'asc' }],
    take: 60,
  });

  const nowServing = queue.find((q) => q.status === 'IN_CONSULTATION') || null;
  const waiting = queue.filter((q) => q.status === 'CHECKED_IN');
  const pendingCheckIn = queue.filter((q) => ['SCHEDULED', 'CONFIRMED'].includes(q.status));

  res.status(200).json({
    success: true,
    data: { nowServing, waiting, pendingCheckIn, queue },
  });
});

export const performQueueAction = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const { action, doctorId, appointmentId } = req.body;

  let target = null;
  if (action === 'CALL_NEXT') {
    const nextWaiting = await prisma.appointment.findFirst({
      where: {
        branch: { hospitalId },
        ...(doctorId ? { doctorId } : {}),
        status: { in: ['CHECKED_IN', 'CONFIRMED', 'SCHEDULED'] },
      },
      orderBy: [{ status: 'asc' }, { tokenNumber: 'asc' }],
    });
    if (!nextWaiting) {
      throw new ApiError(404, 'No waiting patients available in queue.');
    }
    target = await prisma.appointment.update({
      where: { id: nextWaiting.id },
      data: { status: 'IN_CONSULTATION', queuePosition: 0 },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: { select: { name: true } },
      },
    });
  } else {
    if (!appointmentId) throw new ApiError(400, 'appointmentId is required for this queue action.');
    const existing = await prisma.appointment.findUnique({ where: { id: appointmentId }, include: { branch: true } });
    if (!existing || existing.branch.hospitalId !== hospitalId) {
      throw new ApiError(404, 'Queue token not found.');
    }
    const nextStatus =
      action === 'SKIP' ? 'NO_SHOW' : action === 'COMPLETE' ? 'COMPLETED' : existing.status;

    target = await prisma.appointment.update({
      where: { id: existing.id },
      data: { status: nextStatus },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        department: { select: { name: true } },
      },
    });
  }

  await recordAuditLog({
    userId: req.user.id,
    action: `QUEUE_${action}`,
    resource: 'Appointment',
    resourceId: target.id,
    req,
    metadata: { tokenNumber: target.tokenNumber, status: target.status },
  });

  emitHospitalEvent({
    hospitalId,
    branchId: target.branchId,
    roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'PATIENT'],
    event: 'queue:updated',
    payload: {
      action,
      appointmentId: target.id,
      tokenNumber: target.tokenNumber,
      status: target.status,
      patientName: `${target.patient.firstName} ${target.patient.lastName}`,
    },
  });

  res.status(200).json({
    success: true,
    message: `Token #${target.tokenNumber}: ${action} applied (${target.status}).`,
    data: { appointment: target },
  });
});

export const listDoctorsAvailability = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const doctors = await prisma.staffProfile.findMany({
    where: { user: { hospitalId, role: 'DOCTOR', isActive: true } },
    include: {
      user: { select: { id: true, firstName: true, lastName: true, phone: true } },
      department: { select: { id: true, code: true, name: true } },
      appointments: {
        where: { status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] } },
        select: { id: true },
      },
    },
    orderBy: { user: { firstName: 'asc' } },
  });

  res.status(200).json({
    success: true,
    data: {
      doctors: doctors.map((d) => ({
        id: d.id,
        name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
        phone: d.user.phone,
        departmentId: d.departmentId,
        departmentName: d.department?.name || 'General Medicine',
        specialization: d.specialization || d.designation,
        shiftPattern: d.shiftPattern,
        isAvailable: d.isAvailable,
        activeQueueCount: d.appointments.length,
        consultationFee: Number(d.consultationFee || 500),
      })),
    },
  });
});

export const coordinateDischargePlan = asyncHandler(async (req, res) => {
  const existing = await prisma.ipdAdmission.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
  });
  if (!existing || existing.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Admission record not found.');
  }
  if (existing.status === 'DISCHARGED') {
    throw new ApiError(400, 'Patient has already been discharged.');
  }

  const admission = await prisma.ipdAdmission.update({
    where: { id: existing.id },
    data: { status: 'DISCHARGE_PLANNED' },
  });

  await prisma.notification.create({
    data: {
      role: 'DOCTOR',
      title: `Discharge Coordination: ${existing.admissionNo}`,
      message: `Front desk flagged ${existing.patient.firstName} ${existing.patient.lastName} (${existing.patient.mrn}) for clinical discharge clearances.`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'DISCHARGE_COORDINATION_REQUESTED',
    resource: 'IpdAdmission',
    resourceId: admission.id,
    req,
  });

  res.status(200).json({
    success: true,
    message: 'Admission flagged for multi-department discharge clearance (requires clinical sign-off).',
    data: { admission },
  });
});

export const getReceptionReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = req.params.reportType;
  const fromDate = req.query.from ? new Date(req.query.from) : null;
  const toDate = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : null;

  const dateRange = (field) =>
    fromDate || toDate
      ? { [field]: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) } }
      : {};

  let rows = [];
  if (reportType === 'daily-registrations') {
    const list = await prisma.patient.findMany({ where: { hospitalId, ...dateRange('createdAt') }, orderBy: { createdAt: 'desc' } });
    rows = list.map((p) => ({ MRN: p.mrn, Name: `${p.firstName} ${p.lastName}`, Gender: p.gender, Phone: p.phone, RegisteredAt: p.createdAt.toISOString() }));
  } else if (reportType === 'appointments') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, ...dateRange('scheduledAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { scheduledAt: 'desc' } });
    rows = list.map((a) => ({ AptNo: a.appointmentNo, Token: a.tokenNumber, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Department: a.department.name, Source: a.bookingSource, Status: a.status, ScheduledAt: a.scheduledAt.toISOString() }));
  } else if (reportType === 'waiting-queue') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] } }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { tokenNumber: 'asc' } });
    rows = list.map((a) => ({ Token: a.tokenNumber, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Department: a.department.name, Status: a.status, EstWaitMin: a.estimatedWaitMin }));
  } else if (reportType === 'walk-ins') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, bookingSource: 'WALK_IN', ...dateRange('scheduledAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { scheduledAt: 'desc' } });
    rows = list.map((a) => ({ AptNo: a.appointmentNo, Token: a.tokenNumber, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Department: a.department.name, Status: a.status, Date: a.scheduledAt.toISOString() }));
  } else if (reportType === 'check-ins') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, status: { in: ['CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED'] }, ...dateRange('scheduledAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { updatedAt: 'desc' } });
    rows = list.map((a) => ({ Token: a.tokenNumber, AptNo: a.appointmentNo, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Status: a.status, CheckedInAt: a.updatedAt.toISOString() }));
  } else if (reportType === 'completed') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, status: 'COMPLETED', ...dateRange('scheduledAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { updatedAt: 'desc' } });
    rows = list.map((a) => ({ AptNo: a.appointmentNo, Token: a.tokenNumber, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Department: a.department.name, CompletedAt: a.updatedAt.toISOString() }));
  } else if (reportType === 'cancelled') {
    const list = await prisma.appointment.findMany({ where: { branch: { hospitalId }, status: 'CANCELLED', ...dateRange('scheduledAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, department: { select: { name: true } } }, orderBy: { updatedAt: 'desc' } });
    rows = list.map((a) => ({ AptNo: a.appointmentNo, Token: a.tokenNumber, Patient: `${a.patient.firstName} ${a.patient.lastName}`, Department: a.department.name, Status: a.status, UpdatedAt: a.updatedAt.toISOString() }));
  } else if (reportType === 'discharges') {
    const list = await prisma.ipdAdmission.findMany({ where: { branch: { hospitalId }, status: { in: ['DISCHARGE_PLANNED', 'DISCHARGED'] }, ...dateRange('updatedAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, bed: { select: { bedNumber: true } } }, orderBy: { updatedAt: 'desc' } });
    rows = list.map((adm) => ({ AdmissionNo: adm.admissionNo, Patient: `${adm.patient.firstName} ${adm.patient.lastName}`, Bed: adm.bed?.bedNumber || '-', Status: adm.status, UpdatedAt: adm.updatedAt.toISOString() }));
  } else if (reportType === 'admissions') {
    const list = await prisma.ipdAdmission.findMany({ where: { branch: { hospitalId }, ...dateRange('admittedAt') }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, bed: { select: { bedNumber: true } } }, orderBy: { admittedAt: 'desc' } });
    rows = list.map((adm) => ({ AdmissionNo: adm.admissionNo, Patient: `${adm.patient.firstName} ${adm.patient.lastName}`, Bed: adm.bed?.bedNumber || '-', Status: adm.status, AdmittedAt: adm.admittedAt.toISOString() }));
  } else {
    throw new ApiError(400, `Unsupported reception report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, count: rows.length, rows } });
});
