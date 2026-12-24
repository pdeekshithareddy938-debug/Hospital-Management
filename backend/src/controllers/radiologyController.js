import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { resolveBranchId } from './labController.js';

const DEFAULT_IMAGING_CATALOG = [
  { code: 'IMG-XR-CHEST', name: 'Digital X-Ray (Chest / Extremity)', modality: 'XRAY', category: 'Radiography', description: 'High-resolution digital radiography', price: 950, preparation: 'Remove metallic jewelry before scan.', turnaroundHours: 2, isActive: true },
  { code: 'IMG-US-ABD', name: 'Ultrasound Abdomen & Pelvis', modality: 'ULTRASOUND', category: 'Sonography', description: 'Abdominal organ & pelvic ultrasound', price: 1800, preparation: 'Fast for 6 hours; drink 3 glasses of water 1 hour prior.', turnaroundHours: 3, isActive: true },
  { code: 'IMG-CT-HEAD', name: 'CT Scan (Brain / Chest / Abdomen)', modality: 'CT', category: 'Computed Tomography', description: 'Multi-slice volumetric CT imaging', price: 4800, preparation: 'Bring recent serum creatinine report if contrast ordered; fast 4 hours.', turnaroundHours: 4, isActive: true },
  { code: 'IMG-MRI-NEURO', name: '3T MRI Scan (Brain / Spine / Joint)', modality: 'MRI', category: 'Magnetic Resonance', description: '3-Tesla radiation-free soft-tissue imaging', price: 7500, preparation: 'MRI safety screening checklist required; remove all metallic implants/watches.', turnaroundHours: 6, isActive: true },
  { code: 'IMG-DOP-VASC', name: 'Color Doppler Vascular Scan', modality: 'DOPPLER', category: 'Vascular Ultrasound', description: 'Venous/arterial blood flow Doppler assessment', price: 2400, preparation: 'Wear comfortable loose clothing.', turnaroundHours: 3, isActive: true },
];

export const getRadiologyDashboard = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const orders = await prisma.radiologyOrder.findMany({
    where: { branch: { hospitalId } },
    include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, report: true },
    orderBy: { orderedAt: 'desc' },
    take: 150,
  });

  const modalityMap = new Map();
  for (const o of orders) {
    modalityMap.set(o.modality, (modalityMap.get(o.modality) || 0) + 1);
  }

  res.status(200).json({
    success: true,
    data: {
      metrics: {
        totalRequests: orders.length,
        pendingAppointments: orders.filter((o) => o.status === 'ORDERED' && !o.scheduledSlot).length,
        scheduledScans: orders.filter((o) => Boolean(o.scheduledSlot) && o.status === 'ORDERED').length,
        awaitingImaging: orders.filter((o) => o.status === 'ORDERED').length,
        inProgress: orders.filter((o) => o.status === 'PROCESSING').length,
        awaitingVerification: orders.filter((o) => o.status === 'VERIFIED').length,
        completedReports: orders.filter((o) => o.status === 'APPROVED').length,
        dailyScans: orders.filter((o) => new Date(o.orderedAt) >= todayStart).length,
        monthlyScans: orders.filter((o) => new Date(o.orderedAt) >= monthStart).length,
      },
      modalityChart: Array.from(modalityMap.entries()).map(([modality, count]) => ({ modality, count })),
      recentOrders: orders.slice(0, 12),
    },
  });
});

export const listImagingCatalog = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const custom = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: 'radiology-imaging-catalog' },
    orderBy: { createdAt: 'desc' },
  });
  const customMap = new Map(custom.map((c) => [c.referenceNo, { id: c.id, code: c.referenceNo, name: c.title, ...(c.detailsJson || {}) }]));
  const merged = DEFAULT_IMAGING_CATALOG.map((d) => customMap.get(d.code) || d);
  for (const [code, val] of customMap.entries()) {
    if (!DEFAULT_IMAGING_CATALOG.some((d) => d.code === code)) merged.push(val);
  }
  res.status(200).json({ success: true, data: { catalog: merged } });
});

export const upsertImagingCatalogItem = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranchId(req);
  const code = req.body.code.trim().toUpperCase();
  const existing = await prisma.departmentRecord.findUnique({ where: { referenceNo: code } });
  const details = {
    modality: req.body.modality,
    category: req.body.category,
    description: req.body.description || '',
    price: Number(req.body.price),
    preparation: req.body.preparation || '',
    turnaroundHours: Number(req.body.turnaroundHours || 4),
    isActive: req.body.isActive !== false,
  };
  const rec = existing
    ? await prisma.departmentRecord.update({ where: { id: existing.id }, data: { title: req.body.name, detailsJson: details } })
    : await prisma.departmentRecord.create({
        data: { branchId, moduleSlug: 'radiology-imaging-catalog', referenceNo: code, title: req.body.name, category: req.body.modality, status: 'ACTIVE', createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: details },
      });
  await recordAuditLog({ userId: req.user.id, action: 'RADIOLOGY_CATALOG_UPDATED', resource: 'DepartmentRecord', resourceId: rec.id, req });
  res.status(200).json({ success: true, message: `Imaging service ${code} saved.`, data: { service: { code, name: req.body.name, ...details } } });
});

export const listRadiologyOrders = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const isPatient = ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'].includes(req.user.role);
  const modalityFilter = String(req.query.modality || '').trim().toUpperCase();
  const q = String(req.query.q || '').trim().toLowerCase();

  const orders = await prisma.radiologyOrder.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
      ...(isPatient ? { patient: { userId: req.user.id } } : {}),
      ...(modalityFilter ? { modality: modalityFilter } : {}),
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, gender: true, dateOfBirth: true } },
      report: true,
    },
    orderBy: { orderedAt: 'desc' },
    take: 100,
  });

  const sanitized = orders
    .map((o) => {
      const isReleased = o.status === 'APPROVED' || Boolean(o.releasedAt);
      if (isPatient && !isReleased) {
        return { ...o, findings: null, report: null };
      }
      return o;
    })
    .filter((o) => !q || `${o.orderNo} ${o.studyName} ${o.modality} ${o.patient?.mrn || ''} ${o.patient?.firstName || ''}`.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { orders: sanitized } });
});

export const createRadiologyOrder = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  if (!patient || patient.hospitalId !== hospitalId) throw new ApiError(404, 'Patient not found.');

  const docName = req.user.role === 'DOCTOR' ? `Dr. ${req.user.firstName} ${req.user.lastName}` : `${req.user.firstName} ${req.user.lastName}`;
  const docStaff = await prisma.staffProfile.findUnique({ where: { userId: req.user.id } });
  const priceMap = { MRI: 7500, CT: 4800, DOPPLER: 2400, ULTRASOUND: 1800, XRAY: 950 };
  const fee = priceMap[req.body.modality] || 1500;

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74301)');

    let slotDt = null;
    if (req.body.scheduledSlot) {
      slotDt = new Date(req.body.scheduledSlot);
      if (Number.isNaN(slotDt.getTime())) throw new ApiError(400, 'Invalid scheduled slot datetime.');
      const equip = req.body.equipmentCode || `${req.body.modality}-UNIT-1`;
      const conflict = await tx.radiologyOrder.findFirst({
        where: {
          branchId,
          equipmentCode: equip,
          status: { not: 'CANCELLED' },
          scheduledSlot: { gte: new Date(slotDt.getTime() - 25 * 60000), lte: new Date(slotDt.getTime() + 25 * 60000) },
        },
      });
      if (conflict) throw new ApiError(409, `Scheduling conflict: ${equip} is already booked near that slot (${conflict.orderNo}).`);
    }

    const stamp = String(Date.now()).slice(-6);
    const created = await tx.radiologyOrder.create({
      data: {
        branchId,
        orderNo: `RAD-${new Date().getFullYear()}-${stamp}`,
        patientId: patient.id,
        requestingDoctorId: docStaff?.id || null,
        requestingDoctorName: docName,
        modality: req.body.modality,
        studyName: req.body.studyName,
        bodyPart: req.body.bodyPart || null,
        clinicalIndication: req.body.clinicalIndication || null,
        instructions: req.body.instructions || null,
        priority: req.body.priority || 'ROUTINE',
        scheduledSlot: slotDt,
        equipmentCode: req.body.equipmentCode || `${req.body.modality}-UNIT-1`,
        dicomStudyUid: `1.2.840.360.${Date.now()}`,
      },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });

    let invoice = null;
    if (req.body.createInvoice !== false) {
      invoice = await tx.invoice.create({
        data: {
          branchId,
          invoiceNo: `INV-RAD-${stamp}`,
          patientId: patient.id,
          lineItems: {
            category: 'RADIOLOGY',
            department: 'Radiology',
            doctorName: docName,
            serviceRefs: [`RAD:${created.id}`],
            items: [{ description: `Radiology ${created.modality}: ${created.studyName} (${created.orderNo})`, qty: 1, amount: fee, category: 'Radiology', serviceRef: `RAD:${created.id}` }],
            subtotal: fee,
            discountAmount: 0,
            taxPct: 0,
            taxAmount: 0,
          },
          totalAmount: fee,
          paidAmount: 0,
          status: 'PENDING',
        },
      });
    }

    return { order: created, invoice };
  });

  await prisma.notification.create({
    data: {
      role: 'RADIOLOGIST',
      title: `New Imaging Request ${result.order.orderNo}`,
      message: `${result.order.modality}: ${result.order.studyName} for ${patient.firstName} ${patient.lastName} (${patient.mrn}).`,
      severity: result.order.priority === 'STAT' ? 'CRITICAL' : 'INFO',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'RADIOLOGY_ORDER_CREATED', resource: 'RadiologyOrder', resourceId: result.order.id, req });
  res.status(201).json({ success: true, message: `Radiology request ${result.order.orderNo} created & billed.`, data: result });
});

export const scheduleRadiologyStudy = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.radiologyOrder.findUnique({ where: { id: req.params.id }, include: { branch: true, patient: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Radiology order not found.');

  const { action, scheduledSlot, equipmentCode, technicianName, preparation } = req.body;
  if (action === 'CANCEL') {
    const cancelled = await prisma.radiologyOrder.update({ where: { id: existing.id }, data: { status: 'CANCELLED' } });
    await recordAuditLog({ userId: req.user.id, action: 'RADIOLOGY_APPOINTMENT_CANCELLED', resource: 'RadiologyOrder', resourceId: existing.id, req });
    return res.status(200).json({ success: true, message: 'Radiology study cancelled.', data: { order: cancelled } });
  }

  const slotDt = scheduledSlot ? new Date(scheduledSlot) : existing.scheduledSlot || new Date(Date.now() + 3600000);
  if (Number.isNaN(slotDt.getTime())) throw new ApiError(400, 'Invalid scheduling date/time.');
  const equip = equipmentCode || existing.equipmentCode || `${existing.modality}-UNIT-1`;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74302)');
    const conflict = await tx.radiologyOrder.findFirst({
      where: {
        id: { not: existing.id },
        branchId: existing.branchId,
        equipmentCode: equip,
        status: { not: 'CANCELLED' },
        scheduledSlot: { gte: new Date(slotDt.getTime() - 25 * 60000), lte: new Date(slotDt.getTime() + 25 * 60000) },
      },
    });
    if (conflict) throw new ApiError(409, `Equipment conflict: ${equip} is already scheduled near that time slot (${conflict.orderNo}).`);

    return tx.radiologyOrder.update({
      where: { id: existing.id },
      data: {
        scheduledSlot: slotDt,
        equipmentCode: equip,
        technicianName: technicianName || existing.technicianName || 'Radiology Technologist',
        instructions: preparation || existing.instructions,
      },
    });
  });

  await prisma.notification.create({
    data: {
      role: 'PATIENT',
      title: `Radiology Appointment Confirmed: ${existing.orderNo}`,
      message: `${existing.modality} (${existing.studyName}) scheduled for ${slotDt.toLocaleString()} on ${equip}. ${preparation || ''}`,
      severity: 'INFO',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `RADIOLOGY_SCHEDULE_${action}`, resource: 'RadiologyOrder', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Radiology slot confirmed on ${equip}.`, data: { order: updated } });
});

export const updateRadiologyOrder = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.radiologyOrder.findUnique({ where: { id: req.params.id }, include: { branch: true, patient: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Radiology order not found.');

  if (req.body.documentRef && !/\.(pdf|png|jpg|jpeg|dcm)$/i.test(req.body.documentRef) && !req.body.documentRef.startsWith('DICOM-')) {
    throw new ApiError(400, 'Unsupported imaging file type. Allowed: DICOM (.dcm), PDF, PNG, JPG.');
  }

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const isVerifiedOrReleased = ['VERIFIED', 'APPROVED'].includes(req.body.status);

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.radiologyOrder.update({
      where: { id: existing.id },
      data: {
        status: req.body.status,
        findings: req.body.findings ?? existing.findings,
        technicianName: req.body.technicianName ?? existing.technicianName,
        radiologist: isVerifiedOrReleased ? actor : existing.radiologist,
        reportedAt: isVerifiedOrReleased ? new Date() : undefined,
        releasedAt: req.body.status === 'APPROVED' ? new Date() : undefined,
      },
    });

    if (req.body.findings || req.body.impression || isVerifiedOrReleased) {
      await tx.radiologyReport.upsert({
        where: { radiologyOrderId: existing.id },
        update: {
          findings: req.body.findings || existing.findings || 'Examination recorded',
          impression: req.body.impression || 'Reviewed by Radiology',
          reportedBy: actor,
          documentRef: req.body.documentRef || undefined,
          verifiedAt: isVerifiedOrReleased ? new Date() : null,
        },
        create: {
          radiologyOrderId: existing.id,
          findings: req.body.findings || 'Examination recorded',
          impression: req.body.impression || 'Reviewed by Radiology',
          reportedBy: actor,
          documentRef: req.body.documentRef || null,
          verifiedAt: isVerifiedOrReleased ? new Date() : null,
        },
      });
    }

    return upd;
  });

  if (req.body.status === 'APPROVED') {
    await prisma.notification.createMany({
      data: [
        { role: 'DOCTOR', title: `Radiology Report Released: ${existing.orderNo}`, message: `${existing.modality} ${existing.studyName} for ${existing.patient.firstName} ${existing.patient.lastName} is ready.`, severity: 'INFO' },
        { role: 'PATIENT', title: `Radiology Report Available: ${existing.studyName}`, message: `Your ${existing.modality} report (${existing.orderNo}) has been verified and released.`, severity: 'INFO' },
      ],
    });
  }

  await recordAuditLog({ userId: req.user.id, action: `RADIOLOGY_REPORT_${req.body.status}`, resource: 'RadiologyOrder', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Radiology workflow updated (${req.body.status}).`, data: { order: updated } });
});

export const getDiagnosticsReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = String(req.params.reportType || 'daily-lab');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();

  const [labOrders, radOrders, invoices] = await Promise.all([
    prisma.labOrder.findMany({
      where: { branch: { hospitalId }, orderedAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.radiologyOrder.findMany({
      where: { branch: { hospitalId }, orderedAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { orderedAt: 'desc' },
    }),
    prisma.invoice.findMany({
      where: { branch: { hospitalId }, issuedAt: { gte: from, lte: to } },
      orderBy: { issuedAt: 'desc' },
    }),
  ]);

  let columns = [];
  let rows = [];

  if (reportType === 'daily-lab' || reportType === 'monthly-lab') {
    columns = ['Period', 'Total Tests', 'Completed', 'Critical'];
    const map = new Map();
    for (const o of labOrders) {
      const k = reportType === 'monthly-lab' ? o.orderedAt.toISOString().slice(0, 7) : o.orderedAt.toISOString().slice(0, 10);
      const cur = map.get(k) || { total: 0, done: 0, crit: 0 };
      cur.total += 1;
      if (o.status === 'APPROVED') cur.done += 1;
      if (o.isCritical) cur.crit += 1;
      map.set(k, cur);
    }
    rows = Array.from(map.entries()).map(([k, v]) => [k, v.total, v.done, v.crit]);
  } else if (reportType === 'pending-investigations' || reportType === 'completed-investigations') {
    const isDone = reportType === 'completed-investigations';
    columns = ['Department', 'Order #', 'Patient', 'Test / Study', 'Status', 'Date'];
    rows = [
      ...labOrders.filter((o) => (isDone ? o.status === 'APPROVED' : o.status !== 'APPROVED')).map((o) => ['Laboratory', o.orderNo, `${o.patient.mrn} · ${o.patient.firstName}`, o.testName, o.status, o.orderedAt.toISOString().slice(0, 10)]),
      ...radOrders.filter((o) => (isDone ? o.status === 'APPROVED' : o.status !== 'APPROVED')).map((o) => ['Radiology', o.orderNo, `${o.patient.mrn} · ${o.patient.firstName}`, `${o.modality}: ${o.studyName}`, o.status, o.orderedAt.toISOString().slice(0, 10)]),
    ];
  } else if (reportType === 'critical-results') {
    columns = ['Order #', 'Patient', 'Test', 'Result', 'Doctor Ack', 'Ordered At'];
    rows = labOrders.filter((o) => o.isCritical).map((o) => [o.orderNo, `${o.patient.mrn} · ${o.patient.firstName}`, o.testName, o.resultValue || '-', o.criticalAckBy || 'Pending Ack', o.orderedAt.toISOString().slice(0, 16)]);
  } else if (reportType === 'radiology-appointments' || reportType === 'imaging-utilization') {
    columns = ['Order #', 'Modality', 'Study', 'Equipment', 'Slot', 'Status'];
    rows = radOrders.map((o) => [o.orderNo, o.modality, o.studyName, o.equipmentCode || '-', o.scheduledSlot ? o.scheduledSlot.toISOString().slice(0, 16) : 'Unscheduled', o.status]);
  } else if (reportType === 'diagnostics-revenue') {
    columns = ['Department', 'Invoice #', 'Total Amount', 'Paid', 'Status', 'Date'];
    rows = invoices
      .filter((i) => ['LABORATORY', 'RADIOLOGY'].includes(String(i.lineItems?.category || '').toUpperCase()))
      .map((i) => [i.lineItems?.category, i.invoiceNo, Number(i.totalAmount), Number(i.paidAmount), i.status, i.issuedAt.toISOString().slice(0, 10)]);
  } else {
    throw new ApiError(400, `Unsupported diagnostics report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, columns, rows, generatedAt: new Date().toISOString() } });
});
