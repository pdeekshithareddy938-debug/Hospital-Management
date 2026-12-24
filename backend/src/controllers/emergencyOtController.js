import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

export const updateEmergencyCase = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.emergencyCase.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: true },
  });
  if (!existing || existing.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Emergency case not found.');
  }

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const { triageLevel, assignedDoctor, bedId, bedCode, status, treatmentNotes, createInvoice, emergencyFee = 1500 } = req.body;

  const updated = await prisma.$transaction(async (tx) => {
    let resolvedBedCode = bedCode !== undefined ? bedCode : existing.bedCode;

    if (bedId) {
      const targetBed = await tx.bed.findUnique({ where: { id: bedId } });
      if (!targetBed) throw new ApiError(404, 'Target bed not found.');
      if (targetBed.status !== 'AVAILABLE') {
        throw new ApiError(409, `Bed ${targetBed.bedNumber} is currently ${targetBed.status}.`);
      }
      await tx.bed.update({ where: { id: targetBed.id }, data: { status: 'OCCUPIED' } });
      resolvedBedCode = targetBed.bedNumber;
    }

    const nextStatus = status || existing.status;
    if ((nextStatus === 'DISCHARGED' || nextStatus === 'RESOLVED') && resolvedBedCode) {
      await tx.bed.updateMany({
        where: { bedNumber: resolvedBedCode, ward: { branchId: existing.branchId }, status: 'OCCUPIED' },
        data: { status: 'CLEANING' },
      });
    }

    const upd = await tx.emergencyCase.update({
      where: { id: existing.id },
      data: {
        triageLevel: triageLevel || existing.triageLevel,
        assignedDoctor: assignedDoctor !== undefined ? assignedDoctor : existing.assignedDoctor,
        bedCode: resolvedBedCode,
        status: nextStatus,
        resolvedAt: ['DISCHARGED', 'RESOLVED', 'ADMITTED'].includes(nextStatus) ? new Date() : existing.resolvedAt,
      },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });

    if (treatmentNotes) {
      await tx.departmentRecord.create({
        data: {
          branchId: existing.branchId,
          moduleSlug: 'emergency-treatment-log',
          referenceNo: `ERLOG-${existing.caseNo}-${String(Date.now()).slice(-4)}`,
          title: `Emergency Care: ${existing.caseNo}`,
          category: nextStatus,
          status: 'ACTIVE',
          createdBy: actor,
          detailsJson: { caseId: existing.id, triageLevel: upd.triageLevel, assignedDoctor: upd.assignedDoctor, treatmentNotes, bedCode: resolvedBedCode },
        },
      });
    }

    if (createInvoice && existing.patientId) {
      const existingInvoices = await tx.invoice.findMany({ where: { patientId: existing.patientId } });
      const alreadyBilled = existingInvoices.some((inv) => Array.isArray(inv.lineItems?.serviceRefs) && inv.lineItems.serviceRefs.includes(`EMG:${existing.id}`));
      if (!alreadyBilled) {
        await tx.invoice.create({
          data: {
            branchId: existing.branchId,
            invoiceNo: `INV-EMG-${String(Date.now()).slice(-6)}`,
            patientId: existing.patientId,
            lineItems: {
              category: 'EMERGENCY',
              department: 'Emergency & Trauma',
              doctorName: upd.assignedDoctor || actor,
              serviceRefs: [`EMG:${existing.id}`],
              items: [{ description: `Emergency Triage & Stabilization (${existing.caseNo})`, qty: 1, amount: Number(emergencyFee), category: 'Emergency', serviceRef: `EMG:${existing.id}` }],
              subtotal: Number(emergencyFee),
              discountAmount: 0,
              taxPct: 0,
              taxAmount: 0,
            },
            totalAmount: Number(emergencyFee),
            paidAmount: 0,
            status: 'PENDING',
          },
        });
      }
    }

    return upd;
  });

  await recordAuditLog({ userId: req.user.id, action: `EMERGENCY_CASE_${updated.status}`, resource: 'EmergencyCase', resourceId: updated.id, req });
  emitHospitalEvent({ hospitalId, branchId: existing.branchId, roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST'], event: 'emergency:updated', payload: { caseNo: updated.caseNo, status: updated.status } });
  res.status(200).json({ success: true, message: `Emergency case ${updated.caseNo} updated (${updated.status}).`, data: { emergencyCase: updated } });
});

export const upsertOperationTheatre = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch = branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const otCode = req.body.otCode.trim().toUpperCase();

  const theatre = await prisma.operationTheatre.upsert({
    where: { branchId_otCode: { branchId: targetBranch, otCode } },
    update: { name: req.body.name.trim(), status: req.body.status || 'AVAILABLE' },
    create: { branchId: targetBranch, otCode, name: req.body.name.trim(), status: req.body.status || 'AVAILABLE' },
  });

  await recordAuditLog({ userId: req.user.id, action: 'OT_SAVED', resource: 'OperationTheatre', resourceId: theatre.id, req });
  res.status(201).json({ success: true, message: `Operation Theatre ${otCode} saved.`, data: { theatre } });
});

export const scheduleSurgery = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const { otId, patientId, procedureName, surgeonName, anaesthetist, scheduledStart, consentVerified = false, otFee = 18500, createInvoice = true } = req.body;

  const [ot, patient] = await Promise.all([
    prisma.operationTheatre.findUnique({ where: { id: otId }, include: { branch: true } }),
    prisma.patient.findUnique({ where: { id: patientId } }),
  ]);
  if (!ot || ot.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Operation theatre not found.');
  if (!patient || patient.hospitalId !== hospitalId) throw new ApiError(404, 'Patient not found.');
  if (ot.status === 'MAINTENANCE') throw new ApiError(409, `${ot.name} is currently under maintenance.`);

  const startDt = new Date(scheduledStart);
  if (Number.isNaN(startDt.getTime())) throw new ApiError(400, 'Invalid scheduled surgery time.');

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(76201)');
    const conflict = await tx.surgerySchedule.findFirst({
      where: {
        otId: ot.id,
        status: { notIn: ['CANCELLED', 'COMPLETED'] },
        scheduledStart: { gte: new Date(startDt.getTime() - 85 * 60000), lte: new Date(startDt.getTime() + 85 * 60000) },
      },
    });
    if (conflict) {
      throw new ApiError(409, `OT scheduling conflict: ${ot.otCode} is already reserved for "${conflict.procedureName}" near that time.`);
    }

    const surgery = await tx.surgerySchedule.create({
      data: {
        otId: ot.id,
        patientId: patient.id,
        procedureName: procedureName.trim(),
        surgeonName: surgeonName.trim(),
        anaesthetist: anaesthetist.trim(),
        scheduledStart: startDt,
        status: 'SCHEDULED',
        checklistPassed: Boolean(consentVerified),
        postOpNotes: consentVerified ? 'Pre-op consent verified at scheduling.' : null,
      },
      include: { ot: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });

    let invoice = null;
    if (createInvoice) {
      invoice = await tx.invoice.create({
        data: {
          branchId: ot.branchId,
          invoiceNo: `INV-OT-${String(Date.now()).slice(-6)}`,
          patientId: patient.id,
          lineItems: {
            category: 'SURGERY',
            department: 'Operation Theatre',
            doctorName: surgeonName.trim(),
            serviceRefs: [`OT:${surgery.id}`],
            items: [{ description: `OT Suite (${ot.otCode}): ${surgery.procedureName}`, qty: 1, amount: Number(otFee), category: 'Surgery', serviceRef: `OT:${surgery.id}` }],
            subtotal: Number(otFee),
            discountAmount: 0,
            taxPct: 0,
            taxAmount: 0,
          },
          totalAmount: Number(otFee),
          paidAmount: 0,
          status: 'PENDING',
        },
      });
    }

    return { surgery, invoice };
  });

  await prisma.notification.createMany({
    data: [
      { role: 'OT_MANAGER', title: `Surgery Scheduled: ${procedureName}`, message: `${patient.firstName} ${patient.lastName} in ${ot.otCode} with ${surgeonName} at ${startDt.toLocaleString()}.`, severity: 'INFO' },
      { role: 'NURSE', title: `Pre-Op Prep Needed: ${procedureName}`, message: `Patient ${patient.mrn} scheduled in ${ot.otCode}. Verify WHO pre-op checklist.`, severity: 'WARNING' },
    ],
  });

  await recordAuditLog({ userId: req.user.id, action: 'SURGERY_SCHEDULED', resource: 'SurgerySchedule', resourceId: result.surgery.id, req });
  res.status(201).json({ success: true, message: `Surgery scheduled in ${ot.otCode} & synced with Billing.`, data: result });
});

export const updateSurgeryWorkflow = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.surgerySchedule.findUnique({
    where: { id: req.params.id },
    include: { ot: { include: { branch: true } }, patient: true },
  });
  if (!existing || existing.ot.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Surgery schedule not found.');

  const { status, checklistPassed, postOpNotes } = req.body;
  if (status === 'IN_PROGRESS' && checklistPassed === false && !existing.checklistPassed) {
    throw new ApiError(400, 'WHO Pre-Operative Safety Checklist must be passed before starting surgery.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.surgerySchedule.update({
      where: { id: existing.id },
      data: {
        status: status || existing.status,
        checklistPassed: checklistPassed !== undefined ? Boolean(checklistPassed) : existing.checklistPassed,
        postOpNotes: postOpNotes !== undefined ? postOpNotes : existing.postOpNotes,
      },
      include: { ot: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });

    if (status === 'IN_PROGRESS') {
      await tx.operationTheatre.update({ where: { id: existing.otId }, data: { status: 'IN_SURGERY' } });
    } else if (status === 'RECOVERY' || status === 'COMPLETED' || status === 'CANCELLED') {
      await tx.operationTheatre.update({ where: { id: existing.otId }, data: { status: 'AVAILABLE' } });
    }

    return upd;
  });

  await recordAuditLog({ userId: req.user.id, action: `SURGERY_${updated.status}`, resource: 'SurgerySchedule', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Surgery status updated to ${updated.status}.`, data: { surgery: updated } });
});

export const dispatchAmbulance = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const unit = await prisma.ambulanceUnit.findUnique({ where: { id: req.body.ambulanceId }, include: { branch: true } });
  if (!unit || unit.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Ambulance unit not found.');
  if (unit.status !== 'AVAILABLE') throw new ApiError(409, `Ambulance ${unit.vehicleNumber} is currently ${unit.status}.`);

  const result = await prisma.$transaction(async (tx) => {
    await tx.ambulanceUnit.update({ where: { id: unit.id }, data: { status: 'DISPATCHED' } });
    const dispatch = await tx.ambulanceDispatch.create({
      data: {
        ambulanceId: unit.id,
        callerName: req.body.callerName.trim(),
        pickupLocation: req.body.pickupLocation.trim(),
        priority: req.body.priority || 'EMERGENCY',
        status: 'DISPATCHED',
      },
    });
    return dispatch;
  });

  await recordAuditLog({ userId: req.user.id, action: 'AMBULANCE_DISPATCHED', resource: 'AmbulanceDispatch', resourceId: result.id, req });
  res.status(201).json({ success: true, message: `Ambulance ${unit.vehicleNumber} dispatched.`, data: { dispatch: result } });
});

export const completeAmbulanceDispatch = asyncHandler(async (req, res) => {
  const dispatch = await prisma.ambulanceDispatch.findUnique({ where: { id: req.params.id }, include: { ambulance: { include: { branch: true } } } });
  if (!dispatch || dispatch.ambulance.branch.hospitalId !== req.user.hospitalId) throw new ApiError(404, 'Dispatch record not found.');

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.ambulanceDispatch.update({ where: { id: dispatch.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
    await tx.ambulanceUnit.update({ where: { id: dispatch.ambulanceId }, data: { status: 'AVAILABLE' } });
    return upd;
  });

  await recordAuditLog({ userId: req.user.id, action: 'AMBULANCE_RETURNED', resource: 'AmbulanceDispatch', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Ambulance returned and marked AVAILABLE.', data: { dispatch: updated } });
});
