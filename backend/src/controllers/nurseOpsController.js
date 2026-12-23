import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';
import { assertNursePatientScope, evaluateVitalAlerts, parseVitalMetadata, resolveNurseScope } from './nurseController.js';

async function getBranchTarget(req, preferredBranchId = null) {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  if (preferredBranchId) return preferredBranchId;
  if (branchId) return branchId;
  const main = await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } });
  return main?.id || (await prisma.branch.findFirst({ where: { hospitalId } }))?.id;
}

export const listCarePlans = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const patientId = String(req.query.patientId || '').trim();
  const statusFilter = String(req.query.status || '').trim();

  const records = await prisma.departmentRecord.findMany({
    where: {
      branch: { hospitalId },
      ...(branchId ? { branchId } : {}),
      moduleSlug: 'nurse-care-plans',
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 80,
  });

  const filtered = records
    .map((r) => ({ id: r.id, referenceNo: r.referenceNo, title: r.title, status: r.status, createdBy: r.createdBy, createdAt: r.createdAt, updatedAt: r.updatedAt, ...(r.detailsJson || {}) }))
    .filter((r) => !patientId || r.patientId === patientId);

  res.status(200).json({ success: true, data: { carePlans: filtered } });
});

export const createCarePlan = asyncHandler(async (req, res) => {
  const patient = await assertNursePatientScope(req, req.body.patientId);
  const targetBranchId = await getBranchTarget(req, patient.admissions?.[0]?.branchId);
  const createdBy = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const refNo = `NCP-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

  const record = await prisma.$transaction(async (tx) => {
    const deptRec = await tx.departmentRecord.create({
      data: {
        branchId: targetBranchId,
        moduleSlug: 'nurse-care-plans',
        referenceNo: refNo,
        title: req.body.title,
        category: 'NURSING_CARE_PLAN',
        status: req.body.status || 'ACTIVE',
        priority: 'ROUTINE',
        createdBy,
        detailsJson: {
          patientId: patient.id,
          mrn: patient.mrn,
          patientName: `${patient.firstName} ${patient.lastName}`,
          admissionId: req.body.admissionId || patient.admissions?.[0]?.id || null,
          careRequirements: req.body.careRequirements,
          interventions: req.body.interventions,
          schedule: req.body.schedule,
          observations: req.body.observations || '',
          progressNotes: req.body.progressNotes || '',
          history: [{ action: 'CREATED', by: createdBy, at: new Date().toISOString(), status: req.body.status || 'ACTIVE' }],
        },
      },
    });

    await tx.clinicalNote.create({
      data: {
        patientId: patient.id,
        admissionId: req.body.admissionId || patient.admissions?.[0]?.id || null,
        authorName: createdBy,
        authorRole: 'NURSE',
        noteType: 'NURSING',
        content: `[Care Plan ${refNo}] ${req.body.title} — Requirements: ${req.body.careRequirements}; Interventions: ${req.body.interventions}`,
      },
    });

    return deptRec;
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'NURSING_CARE_PLAN_CREATED',
    resource: 'DepartmentRecord',
    resourceId: record.id,
    req,
    metadata: { referenceNo: refNo, patientId: patient.id },
  });

  res.status(201).json({ success: true, message: 'Nursing care plan created.', data: { carePlan: { id: record.id, referenceNo: record.referenceNo, title: record.title, status: record.status, createdBy: record.createdBy, createdAt: record.createdAt, ...(record.detailsJson || {}) } } });
});

export const updateCarePlan = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const existing = await prisma.departmentRecord.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId || existing.moduleSlug !== 'nurse-care-plans') {
    throw new ApiError(404, 'Nursing care plan not found.');
  }

  const prev = existing.detailsJson && typeof existing.detailsJson === 'object' ? existing.detailsJson : {};
  const by = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const nextStatus = req.body.status || existing.status;
  const history = [...(Array.isArray(prev.history) ? prev.history : []), { action: 'UPDATED', by, at: new Date().toISOString(), status: nextStatus, progressNotes: req.body.progressNotes || '' }];

  const updated = await prisma.departmentRecord.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      detailsJson: {
        ...prev,
        observations: req.body.observations ?? prev.observations,
        interventions: req.body.interventions ?? prev.interventions,
        schedule: req.body.schedule ?? prev.schedule,
        progressNotes: req.body.progressNotes ?? prev.progressNotes,
        history,
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'NURSING_CARE_PLAN_UPDATED', resource: 'DepartmentRecord', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Care plan updated.', data: { carePlan: { id: updated.id, referenceNo: updated.referenceNo, title: updated.title, status: updated.status, ...(updated.detailsJson || {}) } } });
});

export const listDoctorInstructions = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const [plans, trackingRecords] = await Promise.all([
    prisma.treatmentPlan.findMany({
      where: {
        patient: { hospitalId },
        ...(branchId ? { admission: { branchId } } : {}),
      },
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        admission: { include: { bed: { include: { ward: { select: { name: true } } } } } },
      },
      orderBy: { startDate: 'desc' },
      take: 60,
    }),
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'nurse-instruction-ack' },
      orderBy: { updatedAt: 'desc' },
      take: 120,
    }),
  ]);

  const trackMap = new Map(trackingRecords.map((t) => [t.referenceNo, t]));
  const instructions = plans.map((p) => {
    const track = trackMap.get(`INST-${p.id}`);
    const details = track?.detailsJson && typeof track.detailsJson === 'object' ? track.detailsJson : {};
    return {
      id: p.id,
      title: p.title,
      goals: p.goals,
      instructions: p.instructions,
      doctorPlanStatus: p.status,
      startDate: p.startDate,
      patientId: p.patientId,
      mrn: p.patient?.mrn,
      patientName: `${p.patient?.firstName || ''} ${p.patient?.lastName || ''}`.trim(),
      wardBed: p.admission?.bed ? `${p.admission.bed.ward?.name || ''} · ${p.admission.bed.bedNumber}` : 'OPD / Inpatient',
      doctorName: p.doctor?.user ? `Dr. ${p.doctor.user.firstName} ${p.doctor.user.lastName}` : 'Physician',
      nurseStatus: details.nurseStatus || 'PENDING',
      acknowledgedBy: details.acknowledgedBy || null,
      acknowledgedAt: details.acknowledgedAt || null,
      observations: details.observations || '',
      history: details.history || [],
    };
  });

  res.status(200).json({ success: true, data: { instructions } });
});

export const acknowledgeDoctorInstruction = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const plan = await prisma.treatmentPlan.findUnique({
    where: { id: req.params.id },
    include: {
      patient: { include: { admissions: { orderBy: { admittedAt: 'desc' }, take: 1 } } },
    },
  });
  if (!plan || plan.patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Doctor instruction not found.');
  }

  const targetBranchId = await getBranchTarget(req, plan.patient.admissions?.[0]?.branchId);
  const nurseName = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const refNo = `INST-${plan.id}`;
  const existing = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo } });
  const prevDetails = existing?.detailsJson && typeof existing.detailsJson === 'object' ? existing.detailsJson : {};
  const nextStatus = req.body.action === 'ACKNOWLEDGE' ? 'ACKNOWLEDGED' : req.body.action;
  const nowIso = new Date().toISOString();
  const nextHistory = [
    ...(Array.isArray(prevDetails.history) ? prevDetails.history : []),
    { status: nextStatus, by: nurseName, observations: req.body.observations || '', at: nowIso },
  ];

  const payload = {
    treatmentPlanId: plan.id,
    nurseStatus: nextStatus,
    acknowledgedBy: prevDetails.acknowledgedBy || nurseName,
    acknowledgedAt: prevDetails.acknowledgedAt || nowIso,
    observations: req.body.observations ?? prevDetails.observations ?? '',
    history: nextHistory,
  };

  if (existing) {
    await prisma.departmentRecord.update({
      where: { id: existing.id },
      data: { status: nextStatus, detailsJson: payload },
    });
  } else {
    await prisma.departmentRecord.create({
      data: {
        branchId: targetBranchId,
        moduleSlug: 'nurse-instruction-ack',
        referenceNo: refNo,
        title: plan.title,
        category: 'INSTRUCTION_EXECUTION',
        status: nextStatus,
        priority: 'ROUTINE',
        createdBy: nurseName,
        detailsJson: payload,
      },
    });
  }

  if (['COMPLETED', 'CLARIFICATION_REQUIRED'].includes(nextStatus)) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title:
          nextStatus === 'CLARIFICATION_REQUIRED'
            ? `Order Clarification Requested: ${plan.patient.firstName} ${plan.patient.lastName}`
            : `Doctor Order Completed: ${plan.patient.firstName} ${plan.patient.lastName}`,
        message: `"${plan.title}" marked ${nextStatus} by ${nurseName}.${req.body.observations ? ` Note: ${req.body.observations}` : ''}`,
        severity: nextStatus === 'CLARIFICATION_REQUIRED' ? 'WARNING' : 'INFO',
      },
    });
  }

  await recordAuditLog({
    userId: req.user.id,
    action: `DOCTOR_INSTRUCTION_${nextStatus}`,
    resource: 'TreatmentPlan',
    resourceId: plan.id,
    req,
  });

  res.status(200).json({ success: true, message: `Doctor instruction marked ${nextStatus}.`, data: { tracking: payload } });
});

export const getNurseWardsOverview = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const [wards, transfers, discharges] = await Promise.all([
    prisma.ward.findMany({
      where: { branch: { hospitalId }, ...(branchId ? { branchId } : {}) },
      include: {
        department: { select: { name: true } },
        rooms: true,
        beds: {
          include: {
            room: { select: { roomNumber: true } },
            admissions: {
              where: { status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] } },
              include: {
                patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
                attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
              },
              take: 1,
            },
          },
          orderBy: { bedNumber: 'asc' },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.patientTransfer.findMany({
      where: { admission: { branch: { hospitalId } } },
      include: {
        admission: { include: { patient: { select: { mrn: true, firstName: true, lastName: true } } } },
        fromBed: { select: { bedNumber: true } },
        toBed: { select: { bedNumber: true } },
      },
      orderBy: { transferredAt: 'desc' },
      take: 20,
    }),
    prisma.ipdAdmission.findMany({
      where: { branch: { hospitalId }, status: { in: ['DISCHARGE_PLANNED', 'DISCHARGED'] } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        bed: { include: { ward: { select: { name: true } } } },
        discharge: true,
      },
      orderBy: { updatedAt: 'desc' },
      take: 15,
    }),
  ]);

  res.status(200).json({ success: true, data: { wards, transfers, discharges } });
});

export const listNursingTasks = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const statusFilter = String(req.query.status || '').trim();
  const patientId = String(req.query.patientId || '').trim();
  const wardId = String(req.query.wardId || '').trim();

  const records = await prisma.departmentRecord.findMany({
    where: {
      branch: { hospitalId },
      ...(branchId ? { branchId } : {}),
      moduleSlug: 'nurse-tasks',
      ...(statusFilter ? { status: statusFilter } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const now = Date.now();
  const tasks = records
    .map((r) => {
      const details = r.detailsJson && typeof r.detailsJson === 'object' ? r.detailsJson : {};
      const dueTime = details.dueAt ? new Date(details.dueAt).getTime() : null;
      const isOverdue = Boolean(dueTime && dueTime < now && !['COMPLETED', 'CANCELLED'].includes(r.status));
      return {
        id: r.id,
        referenceNo: r.referenceNo,
        title: r.title,
        status: r.status,
        priority: r.priority,
        createdBy: r.createdBy,
        createdAt: r.createdAt,
        ...details,
        isOverdue,
      };
    })
    .filter((t) => (!patientId || t.patientId === patientId) && (!wardId || t.wardId === wardId));

  res.status(200).json({ success: true, data: { tasks } });
});

export const createNursingTask = asyncHandler(async (req, res) => {
  let patient = null;
  if (req.body.patientId) {
    patient = await assertNursePatientScope(req, req.body.patientId);
  }
  const targetBranchId = await getBranchTarget(req, patient?.admissions?.[0]?.branchId);
  const createdBy = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const refNo = `NTK-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

  const task = await prisma.departmentRecord.create({
    data: {
      branchId: targetBranchId,
      moduleSlug: 'nurse-tasks',
      referenceNo: refNo,
      title: req.body.title,
      category: 'NURSING_TASK',
      status: req.body.status || 'PENDING',
      priority: req.body.priority || 'ROUTINE',
      createdBy,
      detailsJson: {
        patientId: patient?.id || null,
        mrn: patient?.mrn || null,
        patientName: patient ? `${patient.firstName} ${patient.lastName}` : 'Ward-wide',
        admissionId: req.body.admissionId || null,
        wardId: req.body.wardId || null,
        description: req.body.description || '',
        dueAt: req.body.dueAt || new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        completionNotes: req.body.completionNotes || '',
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'NURSING_TASK_CREATED', resource: 'DepartmentRecord', resourceId: task.id, req });
  res.status(201).json({ success: true, message: 'Nursing task scheduled.', data: { task: { id: task.id, referenceNo: task.referenceNo, title: task.title, status: task.status, priority: task.priority, ...(task.detailsJson || {}) } } });
});

export const updateNursingTask = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const existing = await prisma.departmentRecord.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId || existing.moduleSlug !== 'nurse-tasks') {
    throw new ApiError(404, 'Nursing task not found.');
  }

  const prev = existing.detailsJson && typeof existing.detailsJson === 'object' ? existing.detailsJson : {};
  const nextStatus = req.body.status || existing.status;
  const updated = await prisma.departmentRecord.update({
    where: { id: existing.id },
    data: {
      status: nextStatus,
      priority: req.body.priority || existing.priority,
      detailsJson: {
        ...prev,
        completionNotes: req.body.completionNotes ?? prev.completionNotes,
        completedAt: nextStatus === 'COMPLETED' ? new Date().toISOString() : prev.completedAt,
        completedBy: nextStatus === 'COMPLETED' ? `${req.user.firstName} ${req.user.lastName} (RN)` : prev.completedBy,
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `NURSING_TASK_${nextStatus}`, resource: 'DepartmentRecord', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Task marked ${nextStatus}.`, data: { task: { id: updated.id, referenceNo: updated.referenceNo, title: updated.title, status: updated.status, priority: updated.priority, ...(updated.detailsJson || {}) } } });
});

export const listShiftHandovers = asyncHandler(async (req, res) => {
  const { hospitalId, branchId, staffProfile } = await resolveNurseScope(req);
  const handovers = await prisma.departmentRecord.findMany({
    where: {
      branch: { hospitalId },
      ...(branchId ? { branchId } : {}),
      moduleSlug: 'nurse-handovers',
    },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });

  res.status(200).json({
    success: true,
    data: {
      assignedShift: {
        employeeCode: staffProfile?.employeeCode || 'NUR-RN',
        designation: staffProfile?.designation || 'Registered Nurse',
        department: staffProfile?.department?.name || 'Inpatient Nursing',
        shiftPattern: staffProfile?.shiftPattern || 'DAY',
      },
      handovers: handovers.map((h) => ({ id: h.id, referenceNo: h.referenceNo, title: h.title, status: h.status, createdBy: h.createdBy, createdAt: h.createdAt, ...(h.detailsJson || {}) })),
    },
  });
});

export const createShiftHandover = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const targetBranchId = await getBranchTarget(req, branchId);
  const by = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const refNo = `HND-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

  const [pendingMeds, pendingTasks] = await Promise.all([
    prisma.prescription.count({ where: { patient: { hospitalId }, status: { in: ['PENDING', 'PARTIAL'] } } }),
    prisma.departmentRecord.count({ where: { branch: { hospitalId }, moduleSlug: 'nurse-tasks', status: { in: ['PENDING', 'IN_PROGRESS', 'DELAYED'] } } }),
  ]);

  const handover = await prisma.departmentRecord.create({
    data: {
      branchId: targetBranchId,
      moduleSlug: 'nurse-handovers',
      referenceNo: refNo,
      title: `${req.body.shiftType} ${req.body.actionType.replace('_', ' ')} — ${by}`,
      category: req.body.actionType,
      status: req.body.actionType === 'SHIFT_START' ? 'ACTIVE' : 'SUBMITTED',
      priority: 'ROUTINE',
      createdBy: by,
      detailsJson: {
        shiftType: req.body.shiftType,
        actionType: req.body.actionType,
        wardId: req.body.wardId || null,
        incomingNurseName: req.body.incomingNurseName || 'Incoming Duty Nurse',
        sbarSituation: req.body.sbarSituation,
        sbarBackground: req.body.sbarBackground || '',
        sbarAssessment: req.body.sbarAssessment || '',
        sbarRecommendation: req.body.sbarRecommendation || '',
        pendingMedsSummary: req.body.pendingMedsSummary || `${pendingMeds} active medication orders on floor`,
        outstandingTasksSummary: req.body.outstandingTasksSummary || `${pendingTasks} open nursing tasks`,
      },
    },
  });

  if (req.body.actionType === 'HANDOVER') {
    await prisma.notification.create({
      data: {
        role: 'NURSE',
        title: `Shift Handover Submitted (${req.body.shiftType})`,
        message: `${by} submitted SBAR handover to ${req.body.incomingNurseName || 'incoming shift'}.`,
        severity: 'INFO',
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: `NURSE_${req.body.actionType}`, resource: 'DepartmentRecord', resourceId: handover.id, req });
  res.status(201).json({ success: true, message: `${req.body.actionType.replace('_', ' ')} recorded.`, data: { handover: { id: handover.id, referenceNo: handover.referenceNo, title: handover.title, status: handover.status, createdBy: handover.createdBy, createdAt: handover.createdAt, ...(handover.detailsJson || {}) } } });
});

export const listEmergencyAlerts = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const [emergencyCases, icuObservations, escalations] = await Promise.all([
    prisma.emergencyCase.findMany({
      where: { branch: { hospitalId }, ...(branchId ? { branchId } : {}) },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { arrivedAt: 'desc' },
      take: 30,
    }),
    prisma.icuObservation.findMany({
      where: { admission: { branch: { hospitalId } }, alertFlag: true },
      include: { admission: { include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, bed: { select: { bedNumber: true } } } } },
      orderBy: { recordedAt: 'desc' },
      take: 25,
    }),
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'nurse-emergency-escalations' },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      emergencyCases,
      icuAlerts: icuObservations,
      escalations: escalations.map((e) => ({ id: e.id, referenceNo: e.referenceNo, title: e.title, status: e.status, createdBy: e.createdBy, createdAt: e.createdAt, ...(e.detailsJson || {}) })),
    },
  });
});

export const escalateEmergencyAlert = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const emergencyCase = await prisma.emergencyCase.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
  });
  if (!emergencyCase || emergencyCase.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Emergency case not found.');
  }

  const nurseName = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const refNo = `ESC-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
  const escalation = await prisma.departmentRecord.create({
    data: {
      branchId: emergencyCase.branchId,
      moduleSlug: 'nurse-emergency-escalations',
      referenceNo: refNo,
      title: `Emergency Escalation ${emergencyCase.caseNo}`,
      category: 'EMERGENCY_ESCALATION',
      status: req.body.responseStatus || 'DOCTOR_NOTIFIED',
      priority: 'STAT',
      createdBy: nurseName,
      detailsJson: {
        emergencyCaseId: emergencyCase.id,
        caseNo: emergencyCase.caseNo,
        patientName: emergencyCase.patient ? `${emergencyCase.patient.firstName} ${emergencyCase.patient.lastName}` : emergencyCase.walkInName || 'Unidentified Intake',
        observations: req.body.observations,
        escalateToDoctor: req.body.escalateToDoctor,
        responseStatus: req.body.responseStatus,
      },
    },
  });

  if (req.body.escalateToDoctor) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `URGENT Nurse Escalation: ${emergencyCase.caseNo}`,
        message: `${nurseName}: ${req.body.observations}`,
        severity: 'CRITICAL',
      },
    });
    emitHospitalEvent({
      hospitalId,
      branchId: branchId || emergencyCase.branchId,
      roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE'],
      event: 'emergency:alert',
      payload: { caseNo: emergencyCase.caseNo, observations: req.body.observations, escalatedBy: nurseName },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'NURSE_EMERGENCY_ESCALATED', resource: 'EmergencyCase', resourceId: emergencyCase.id, req });
  res.status(201).json({ success: true, message: 'Emergency observation recorded and escalated.', data: { escalation: { id: escalation.id, referenceNo: escalation.referenceNo, status: escalation.status, ...(escalation.detailsJson || {}) } } });
});

export const listAdmissionSupport = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const admissions = await prisma.ipdAdmission.findMany({
    where: {
      branch: { hospitalId },
      ...(branchId ? { branchId } : {}),
      status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] },
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, allergies: true } },
      attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      bed: { include: { ward: { select: { name: true } } } },
      discharge: true,
    },
    orderBy: { admittedAt: 'desc' },
    take: 40,
  });

  res.status(200).json({ success: true, data: { admissions } });
});

export const recordAdmissionAssessment = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const admission = await prisma.ipdAdmission.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: true },
  });
  if (!admission || admission.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Admission record not found.');
  }

  const authorName = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const content = `[Initial Nursing Assessment] Pain Score: ${req.body.painScore}/10 | Fall Risk: ${req.body.fallRisk} | Orientation: ${req.body.orientedStatus} — ${req.body.assessmentSummary}`;
  const note = await prisma.clinicalNote.create({
    data: {
      patientId: admission.patientId,
      admissionId: admission.id,
      authorName,
      authorRole: 'NURSE',
      noteType: 'NURSING',
      content,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'ADMISSION_NURSING_ASSESSMENT', resource: 'ClinicalNote', resourceId: note.id, req });
  res.status(201).json({ success: true, message: 'Initial nursing admission assessment saved.', data: { note } });
});

export const updateDischargePrep = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const admission = await prisma.ipdAdmission.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
  });
  if (!admission || admission.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Admission record not found.');
  }

  const nurseName = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const prevNotes = Array.isArray(admission.progressNotesJson) ? admission.progressNotesJson : [];
  const nextNotes = [
    ...prevNotes,
    {
      type: 'NURSING_DISCHARGE_PREP',
      checklist: req.body.checklist,
      nursingCleared: req.body.nursingCleared,
      handoverNotes: req.body.handoverNotes || '',
      updatedBy: nurseName,
      at: new Date().toISOString(),
    },
  ];

  // Note: Nurses prepare nursing clearance checklist and notify doctor/billing; only Doctor + clearances can finalize clinical DISCHARGED status.
  const updated = await prisma.ipdAdmission.update({
    where: { id: admission.id },
    data: {
      progressNotesJson: nextNotes,
    },
  });

  if (req.body.nursingCleared) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `Nursing Discharge Prep Complete: ${admission.patient.firstName} ${admission.patient.lastName}`,
        message: `${nurseName} completed bedside discharge checklist for ${admission.admissionNo}. Awaiting clinical discharge approval.`,
        severity: 'INFO',
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'NURSING_DISCHARGE_PREP_UPDATED', resource: 'IpdAdmission', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Discharge preparation checklist updated.', data: { admission: updated } });
});

export const getNurseNotifications = asyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: { OR: [{ role: 'NURSE' }, { role: null }] },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  res.status(200).json({ success: true, data: { notifications } });
});

export const getNurseReport = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const reportType = String(req.params.reportType || 'daily-activities');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(Date.now() - 14 * 86400 * 1000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();

  let columns = [];
  let rows = [];

  if (reportType === 'daily-activities') {
    columns = ['Timestamp', 'Author', 'Type', 'Patient', 'Note'];
    const notes = await prisma.clinicalNote.findMany({
      where: { patient: { hospitalId }, authorRole: 'NURSE', createdAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    rows = notes.map((n) => [n.createdAt.toISOString(), n.authorName, n.noteType, `${n.patient.mrn} · ${n.patient.firstName} ${n.patient.lastName}`, n.content]);
  } else if (reportType === 'patient-care') {
    columns = ['Ref No', 'Title', 'Patient', 'Status', 'Created By', 'Date'];
    const plans = await prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'nurse-care-plans', createdAt: { gte: from, lte: to } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    rows = plans.map((p) => [p.referenceNo, p.title, p.detailsJson?.patientName || '-', p.status, p.createdBy, p.createdAt.toISOString()]);
  } else if (reportType === 'medication-administration' || reportType === 'missed-medication') {
    columns = ['Time', 'Patient', 'Admission', 'Medicine', 'Dose', 'Route', 'Status', 'Administered By', 'Notes'];
    const meds = await prisma.medicationAdministration.findMany({
      where: {
        admission: { branch: { hospitalId } },
        administeredAt: { gte: from, lte: to },
        ...(reportType === 'missed-medication' ? { status: { in: ['MISSED', 'DELAYED', 'HELD'] } } : {}),
      },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, admission: { select: { admissionNo: true } } },
      orderBy: { administeredAt: 'desc' },
      take: 100,
    });
    rows = meds.map((m) => [
      m.administeredAt.toISOString(),
      `${m.patient.mrn} · ${m.patient.firstName} ${m.patient.lastName}`,
      m.admission.admissionNo,
      m.medicineName,
      m.doseGiven,
      m.route,
      m.status,
      m.administeredBy,
      m.notes || '',
    ]);
  } else if (reportType === 'vital-recordings') {
    columns = ['Recorded At', 'Patient', 'BP', 'Pulse', 'Temp (°C)', 'RR', 'SpO2 (%)', 'Alerts', 'Recorded By'];
    const vitals = await prisma.vitalSigns.findMany({
      where: { patient: { hospitalId }, recordedAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { recordedAt: 'desc' },
      take: 100,
    });
    rows = vitals.map((v) => {
      const meta = parseVitalMetadata(v.notes);
      const evalRes = evaluateVitalAlerts({ ...v, bloodGlucose: meta.bloodGlucose });
      return [
        v.recordedAt.toISOString(),
        `${v.patient.mrn} · ${v.patient.firstName} ${v.patient.lastName}`,
        v.bpSystolic ? `${v.bpSystolic}/${v.bpDiastolic || '-'}` : '-',
        v.heartRate ?? '-',
        v.temperature ? Number(v.temperature) : '-',
        v.respiratoryRate ?? '-',
        v.spo2 ?? '-',
        evalRes.isAbnormal ? evalRes.alerts.map((a) => a.message).join('; ') : 'Within limits',
        v.recordedBy,
      ];
    });
  } else if (reportType === 'nursing-tasks') {
    columns = ['Ref', 'Task', 'Patient', 'Priority', 'Status', 'Due', 'Created By'];
    const tasks = await prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'nurse-tasks', createdAt: { gte: from, lte: to } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    rows = tasks.map((t) => [t.referenceNo, t.title, t.detailsJson?.patientName || '-', t.priority, t.status, t.detailsJson?.dueAt || '-', t.createdBy]);
  } else if (reportType === 'ward-occupancy') {
    columns = ['Ward', 'Type', 'Floor', 'Total Beds', 'Occupied', 'Available', 'Maintenance/Cleaning'];
    const wards = await prisma.ward.findMany({
      where: { branch: { hospitalId }, ...(branchId ? { branchId } : {}) },
      include: { beds: true },
    });
    rows = wards.map((w) => [
      w.name,
      w.wardType,
      w.floor,
      w.beds.length,
      w.beds.filter((b) => b.status === 'OCCUPIED').length,
      w.beds.filter((b) => b.status === 'AVAILABLE').length,
      w.beds.filter((b) => ['CLEANING', 'MAINTENANCE', 'RESERVED'].includes(b.status)).length,
    ]);
  } else if (reportType === 'shift-handover') {
    columns = ['Ref', 'Shift', 'Type', 'Incoming Nurse', 'Situation', 'Submitted By', 'Time'];
    const handovers = await prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'nurse-handovers', createdAt: { gte: from, lte: to } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    rows = handovers.map((h) => [
      h.referenceNo,
      h.detailsJson?.shiftType || '-',
      h.detailsJson?.actionType || '-',
      h.detailsJson?.incomingNurseName || '-',
      h.detailsJson?.sbarSituation || '-',
      h.createdBy,
      h.createdAt.toISOString(),
    ]);
  } else {
    throw new ApiError(400, `Unsupported nursing report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, columns, rows, generatedAt: new Date().toISOString() } });
});
