import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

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

  const count = await prisma.patient.count();
  const mrn = `M360-PAT-${String(count + 1).padStart(4, '0')}`;

  const patient = await prisma.patient.create({
    data: {
      hospitalId,
      branchId: targetBranch,
      mrn,
      qrToken: `QR-${mrn}-${Date.now()}`,
      firstName: firstTrim,
      lastName: lastTrim,
      dateOfBirth: new Date(req.body.dateOfBirth),
      gender: req.body.gender,
      bloodGroup: req.body.bloodGroup || null,
      phone: phoneTrim,
      email: req.body.email || null,
      address: req.body.address || null,
      emergencyContact: req.body.emergencyContact || null,
      emergencyPhone: req.body.emergencyPhone || null,
      allergies: req.body.allergies || null,
      existingDiseases: req.body.existingDiseases || null,
      medicalHistory: req.body.medicalHistory || null,
      consentSigned: Boolean(req.body.consentSigned),
    },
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
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      appointments: { orderBy: { scheduledAt: 'desc' }, take: 10 },
      opdVisits: { orderBy: { visitedAt: 'desc' }, take: 10 },
      admissions: { include: { bed: true }, orderBy: { admittedAt: 'desc' }, take: 10 },
      labOrders: { orderBy: { orderedAt: 'desc' }, take: 10 },
      radiologyOrders: { orderBy: { orderedAt: 'desc' }, take: 10 },
      prescriptions: { orderBy: { createdAt: 'desc' }, take: 10 },
      invoices: { orderBy: { issuedAt: 'desc' }, take: 10 },
    },
  });

  if (!patient || patient.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Patient record not found.');
  }
  if (req.user.role === 'PATIENT' && patient.userId !== req.user.id) {
    throw new ApiError(403, 'Patients can only access their own medical record.');
  }

  res.status(200).json({ success: true, data: { patient } });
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

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayCount = await prisma.appointment.count({ where: { createdAt: { gte: todayStart } } });

  const appointment = await prisma.appointment.create({
    data: {
      branchId: targetBranch,
      appointmentNo: `APT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      tokenNumber: todayCount + 101,
      patientId: req.body.patientId,
      doctorId: req.body.doctorId,
      departmentId: req.body.departmentId,
      scheduledAt: new Date(req.body.scheduledAt),
      bookingSource: req.body.bookingSource || 'WALK_IN',
      reason: req.body.reason || null,
    },
    include: {
      patient: { select: { firstName: true, lastName: true, mrn: true } },
      department: { select: { name: true } },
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
  const visit = await prisma.$transaction(async (tx) => {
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
    return created;
  });

  res.status(201).json({ success: true, message: 'OPD consultation recorded.', data: { visit } });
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
      triageLevel: req.body.triageLevel,
      chiefComplaint: req.body.chiefComplaint,
      assignedDoctor: req.body.assignedDoctor || null,
      bedCode: req.body.bedCode || null,
    },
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
