import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

const DEFAULT_LAB_TESTS = [
  { code: 'CBC', name: 'Complete Blood Count (CBC)', category: 'Hematology', referenceRange: 'WBC 4.0-11.0 x10^9/L; Hb 12-17 g/dL', unit: 'Panel', price: 450, sampleRequirement: 'EDTA Whole Blood (2 mL)', turnaroundHours: 4 },
  { code: 'GLU', name: 'Blood Glucose (Fasting / Random)', category: 'Biochemistry', referenceRange: 'Fasting 70-100', unit: 'mg/dL', price: 180, sampleRequirement: 'Fluoride Plasma (2 mL)', turnaroundHours: 2 },
  { code: 'LIPID', name: 'Lipid Profile', category: 'Biochemistry', referenceRange: 'Total Chol < 200; LDL < 100', unit: 'mg/dL', price: 750, sampleRequirement: 'Serum (3 mL, 10h Fasting)', turnaroundHours: 6 },
  { code: 'TFT', name: 'Thyroid Function Test (T3, T4, TSH)', category: 'Endocrinology', referenceRange: 'TSH 0.4-4.5', unit: 'mIU/L', price: 850, sampleRequirement: 'Serum (3 mL)', turnaroundHours: 8 },
  { code: 'LFT', name: 'Liver Function Test (LFT)', category: 'Biochemistry', referenceRange: 'ALT 7-56; Bilirubin 0.1-1.2', unit: 'U/L / mg/dL', price: 650, sampleRequirement: 'Serum (3 mL)', turnaroundHours: 6 },
  { code: 'KFT', name: 'Kidney Function Test (KFT / Renal Panel)', category: 'Biochemistry', referenceRange: 'Creatinine 0.6-1.3; BUN 7-20', unit: 'mg/dL', price: 620, sampleRequirement: 'Serum (3 mL)', turnaroundHours: 6 },
  { code: 'URINE', name: 'Urine Complete Examination', category: 'Clinical Pathology', referenceRange: 'pH 4.5-8.0; Protein Negative', unit: 'Panel', price: 220, sampleRequirement: 'Sterile Mid-Stream Urine (15 mL)', turnaroundHours: 3 },
  { code: 'HGB', name: 'Hemoglobin (Hb)', category: 'Hematology', referenceRange: '12.0-17.0', unit: 'g/dL', price: 150, sampleRequirement: 'EDTA Whole Blood (2 mL)', turnaroundHours: 2 },
  { code: 'BG', name: 'Blood Grouping & Rh Typing', category: 'Immunohematology', referenceRange: 'ABO & Rh(D)', unit: 'Type', price: 200, sampleRequirement: 'EDTA Whole Blood (2 mL)', turnaroundHours: 2 },
];

export async function resolveBranchId(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  if (branchId) return { hospitalId, branchId };
  const main = await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } });
  const anyB = main || (await prisma.branch.findFirst({ where: { hospitalId } }));
  return { hospitalId, branchId: anyB?.id };
}

export async function ensureDefaultLabCatalog() {
  const count = await prisma.labTestCatalog.count();
  if (count < DEFAULT_LAB_TESTS.length) {
    await prisma.labTestCatalog.createMany({ data: DEFAULT_LAB_TESTS, skipDuplicates: true });
  }
}

export const getLabDashboard = asyncHandler(async (req, res) => {
  await ensureDefaultLabCatalog();
  const { hospitalId } = resolveTenantScope(req);
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [orders, catalog, wfMeta] = await Promise.all([
    prisma.labOrder.findMany({
      where: { branch: { hospitalId } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        sampleCollection: true,
        results: true,
      },
      orderBy: { orderedAt: 'desc' },
      take: 150,
    }),
    prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'lab-order-workflow' } }),
  ]);

  const wfMap = new Map(wfMeta.map((w) => [w.referenceNo, w.detailsJson || {}]));

  const metrics = {
    totalRequests: orders.length,
    pendingRequests: orders.filter((o) => o.status === 'ORDERED').length,
    samplesCollected: orders.filter((o) => o.status === 'SAMPLE_COLLECTED' || Boolean(o.sampleCollection)).length,
    processingTests: orders.filter((o) => o.status === 'PROCESSING' && !wfMap.get(`LABWF-${o.id}`)?.awaitingValidation).length,
    awaitingValidation: orders.filter((o) => o.status === 'VERIFIED' || Boolean(wfMap.get(`LABWF-${o.id}`)?.awaitingValidation && o.status === 'PROCESSING')).length,
    completedReports: orders.filter((o) => o.status === 'APPROVED').length,
    criticalResults: orders.filter((o) => o.isCritical && !o.criticalAckAt).length,
    dailyTestsCount: orders.filter((o) => new Date(o.orderedAt) >= todayStart).length,
    monthlyTestsCount: orders.filter((o) => new Date(o.orderedAt) >= monthStart).length,
    catalogCount: catalog.filter((c) => c.isActive).length,
  };

  const categoryMap = new Map();
  for (const o of orders) {
    const cat = catalog.find((c) => c.code === o.testCode)?.category || 'General';
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
  }

  res.status(200).json({
    success: true,
    data: {
      metrics,
      categoryChart: Array.from(categoryMap.entries()).map(([category, count]) => ({ category, count })),
      criticalAlerts: orders.filter((o) => o.isCritical).slice(0, 10),
      recentOrders: orders.slice(0, 12),
    },
  });
});

export const listLabCatalog = asyncHandler(async (req, res) => {
  await ensureDefaultLabCatalog();
  const q = String(req.query.q || '').trim().toLowerCase();
  const activeOnly = req.query.activeOnly === 'true';
  const catalog = await prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } });
  const filtered = catalog.filter((c) => {
    if (activeOnly && !c.isActive) return false;
    if (q && !`${c.code} ${c.name} ${c.category}`.toLowerCase().includes(q)) return false;
    return true;
  });
  res.status(200).json({ success: true, data: { catalog: filtered } });
});

export const upsertLabCatalogItem = asyncHandler(async (req, res) => {
  const code = req.body.code.trim().toUpperCase();
  const item = await prisma.labTestCatalog.upsert({
    where: { code },
    update: {
      name: req.body.name.trim(),
      category: req.body.category.trim(),
      referenceRange: req.body.referenceRange.trim(),
      unit: req.body.unit.trim(),
      price: Number(req.body.price),
      sampleRequirement: req.body.sampleRequirement || undefined,
      turnaroundHours: req.body.turnaroundHours ? Number(req.body.turnaroundHours) : undefined,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : true,
    },
    create: {
      code,
      name: req.body.name.trim(),
      category: req.body.category.trim(),
      referenceRange: req.body.referenceRange.trim(),
      unit: req.body.unit.trim(),
      price: Number(req.body.price),
      sampleRequirement: req.body.sampleRequirement || 'Whole Blood / Serum',
      turnaroundHours: Number(req.body.turnaroundHours || 6),
      isActive: true,
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'LAB_CATALOG_SAVED', resource: 'LabTestCatalog', resourceId: item.id, req });
  res.status(201).json({ success: true, message: `Lab test ${item.code} saved.`, data: { test: item } });
});

export const updateLabCatalogItem = asyncHandler(async (req, res) => {
  const existing = await prisma.labTestCatalog.findUnique({ where: { id: req.params.id } });
  if (!existing) throw new ApiError(404, 'Lab test not found.');
  const updated = await prisma.labTestCatalog.update({
    where: { id: existing.id },
    data: {
      name: req.body.name ?? existing.name,
      category: req.body.category ?? existing.category,
      referenceRange: req.body.referenceRange ?? existing.referenceRange,
      unit: req.body.unit ?? existing.unit,
      price: req.body.price !== undefined ? Number(req.body.price) : existing.price,
      sampleRequirement: req.body.sampleRequirement !== undefined ? req.body.sampleRequirement : existing.sampleRequirement,
      turnaroundHours: req.body.turnaroundHours !== undefined ? Number(req.body.turnaroundHours) : existing.turnaroundHours,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'LAB_CATALOG_UPDATED', resource: 'LabTestCatalog', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Lab test updated.', data: { test: updated } });
});

export const listLabOrders = asyncHandler(async (req, res) => {
  await ensureDefaultLabCatalog();
  const { hospitalId, branchId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();
  const isPatient = ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'].includes(req.user.role);

  const [orders, catalog, wfMeta] = await Promise.all([
    prisma.labOrder.findMany({
      where: {
        branch: { hospitalId },
        ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
        ...(isPatient ? { patient: { userId: req.user.id } } : {}),
      },
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true, gender: true, dateOfBirth: true } },
        items: { include: { test: true } },
        sampleCollection: true,
        results: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { orderedAt: 'desc' },
      take: 120,
    }),
    prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'lab-order-workflow' } }),
  ]);

  const wfMap = new Map(wfMeta.map((w) => [w.referenceNo, w.detailsJson || {}]));

  const sanitized = orders
    .map((o) => {
      const wf = wfMap.get(`LABWF-${o.id}`) || {};
      const isReleased = o.status === 'APPROVED' || Boolean(o.releasedAt);
      const displayStage =
        isReleased
          ? 'RELEASED'
          : o.status === 'VERIFIED'
            ? 'COMPLETED'
            : wf.awaitingValidation
              ? 'AWAITING_VALIDATION'
              : o.sampleCollection?.status === 'REJECTED'
                ? 'SAMPLE_REJECTED'
                : o.status;

      // Privacy Rule: Patients MUST NEVER view unreleased lab results or technician draft notes
      if (isPatient && !isReleased) {
        return {
          ...o,
          resultValue: null,
          results: [],
          isCritical: false,
          workflow: { stage: displayStage },
        };
      }

      return {
        ...o,
        workflow: { ...wf, stage: displayStage },
      };
    })
    .filter((o) => {
      if (statusFilter && o.status !== statusFilter && o.workflow?.stage !== statusFilter) return false;
      if (q && !`${o.orderNo} ${o.barcode} ${o.testName} ${o.patient?.mrn || ''} ${o.patient?.firstName || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

  res.status(200).json({ success: true, data: { orders: sanitized, catalog } });
});

export const createLabOrder = asyncHandler(async (req, res) => {
  await ensureDefaultLabCatalog();
  const { hospitalId, branchId } = await resolveBranchId(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  if (!patient || patient.hospitalId !== hospitalId) throw new ApiError(404, 'Patient not found.');

  const codes = req.body.testCodes?.length ? req.body.testCodes : [req.body.testCode].filter(Boolean);
  if (!codes.length) throw new ApiError(400, 'At least one laboratory test code is required.');

  const catalogItems = await prisma.labTestCatalog.findMany({ where: { code: { in: codes } } });
  const totalAmount = catalogItems.reduce((s, c) => s + Number(c.price || 450), 0) || 450;
  const primaryTest = catalogItems[0];
  const combinedName = catalogItems.length > 1 ? `Panel: ${catalogItems.map((c) => c.code).join(' + ')}` : primaryTest?.name || req.body.testName || codes[0];

  // Prevent duplicate active identical test request within 15 minutes
  const fifteenMinAgo = new Date(Date.now() - 15 * 60 * 1000);
  const duplicate = await prisma.labOrder.findFirst({
    where: {
      patientId: patient.id,
      testCode: codes.join(','),
      status: { not: 'CANCELLED' },
      orderedAt: { gte: fifteenMinAgo },
    },
  });
  if (duplicate) {
    throw new ApiError(409, `Duplicate lab request blocked: ${duplicate.orderNo} for ${combinedName} was already placed.`);
  }

  const requestingDocName = req.user.role === 'DOCTOR' ? `Dr. ${req.user.firstName} ${req.user.lastName}` : `${req.user.firstName} ${req.user.lastName}`;
  const docStaff = await prisma.staffProfile.findUnique({ where: { userId: req.user.id } });

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74201)');
    const stamp = String(Date.now()).slice(-6);
    const created = await tx.labOrder.create({
      data: {
        branchId,
        orderNo: `LAB-${new Date().getFullYear()}-${stamp}`,
        barcode: `BC-${stamp}-${Math.floor(100 + Math.random() * 900)}`,
        patientId: patient.id,
        requestingDoctorId: docStaff?.id || null,
        requestingDoctorName: requestingDocName,
        testCode: codes.join(','),
        testName: combinedName,
        clinicalNotes: req.body.clinicalNotes || null,
        referenceRange: primaryTest?.referenceRange || null,
        priority: req.body.priority || 'ROUTINE',
        items: {
          create: (catalogItems.length ? catalogItems : [{ code: codes[0], name: combinedName, price: 450, id: null }]).map((ct) => ({
            testId: ct.id || null,
            testCode: ct.code,
            testName: ct.name,
            price: Number(ct.price || 450),
          })),
        },
      },
      include: { items: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });

    let invoice = null;
    if (req.body.createInvoice !== false) {
      invoice = await tx.invoice.create({
        data: {
          branchId,
          invoiceNo: `INV-LAB-${stamp}`,
          patientId: patient.id,
          lineItems: {
            category: 'LABORATORY',
            department: 'Laboratory',
            doctorName: requestingDocName,
            serviceRefs: [`LAB:${created.id}`],
            items: created.items.map((it) => ({
              description: `Lab: ${it.testName} (${created.orderNo})`,
              qty: 1,
              amount: Number(it.price),
              category: 'Laboratory',
              serviceRef: `LAB:${created.id}`,
            })),
            subtotal: totalAmount,
            discountAmount: 0,
            taxPct: 0,
            taxAmount: 0,
          },
          totalAmount,
          paidAmount: 0,
          status: 'PENDING',
        },
      });
    }

    return { order: created, invoice };
  });

  await prisma.notification.create({
    data: {
      role: 'LAB_TECHNICIAN',
      title: `New Lab Request ${result.order.orderNo} (${result.order.priority})`,
      message: `${patient.firstName} ${patient.lastName} (${patient.mrn}) — ${combinedName}. Ordered by ${requestingDocName}.`,
      severity: result.order.priority === 'STAT' ? 'CRITICAL' : 'INFO',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'LAB_ORDER_CREATED', resource: 'LabOrder', resourceId: result.order.id, req });
  res.status(201).json({ success: true, message: `Lab request ${result.order.orderNo} created & synced to Laboratory & Billing.`, data: result });
});

export const handleLabSample = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const order = await prisma.labOrder.findUnique({
    where: { id: req.params.id },
    include: { branch: true, patient: true, sampleCollection: true },
  });
  if (!order || order.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Lab order not found.');

  const actor = req.body.collectedBy || `${req.user.firstName} ${req.user.lastName}`;
  const { action, sampleType = 'BLOOD', rejectionReason = '' } = req.body;

  if (action === 'REJECT' && !rejectionReason?.trim()) {
    throw new ApiError(400, 'Sample rejection reason is required.');
  }

  let sample = order.sampleCollection;
  if (action === 'COLLECT' || action === 'RECOLLECT') {
    if (action === 'COLLECT' && sample && sample.status === 'COLLECTED') {
      throw new ApiError(409, `Duplicate sample prevented: specimen ${sample.barcode} already collected.`);
    }
    const newBarcode = `SMP-${String(Date.now()).slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    sample = sample
      ? await prisma.sampleCollection.update({
          where: { id: sample.id },
          data: { barcode: newBarcode, sampleType, collectedBy: actor, collectedAt: new Date(), status: 'COLLECTED' },
        })
      : await prisma.sampleCollection.create({
          data: { labOrderId: order.id, barcode: newBarcode, sampleType, collectedBy: actor, status: 'COLLECTED' },
        });

    await prisma.labOrder.update({ where: { id: order.id }, data: { status: 'SAMPLE_COLLECTED' } });
  } else if (action === 'REJECT') {
    if (sample) {
      sample = await prisma.sampleCollection.update({ where: { id: sample.id }, data: { status: 'REJECTED' } });
    } else {
      sample = await prisma.sampleCollection.create({
        data: {
          labOrderId: order.id,
          barcode: order.barcode,
          sampleType,
          collectedBy: actor,
          status: 'REJECTED',
        },
      });
    }
    await prisma.labOrder.update({ where: { id: order.id }, data: { status: 'ORDERED' } });
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `Lab Sample Rejected: ${order.orderNo}`,
        message: `${order.patient.firstName} ${order.patient.lastName}: ${rejectionReason}. Recollection required.`,
        severity: 'WARNING',
      },
    });
  }

  const wfRef = `LABWF-${order.id}`;
  const wfExisting = await prisma.departmentRecord.findUnique({ where: { referenceNo: wfRef } });
  const prevDetails = wfExisting?.detailsJson || {};
  const history = [...(Array.isArray(prevDetails.history) ? prevDetails.history : []), { event: `SAMPLE_${action}`, reason: rejectionReason, by: actor, at: new Date().toISOString() }];
  const nextDetails = { ...prevDetails, sampleAction: action, rejectionReason, history };
  if (wfExisting) await prisma.departmentRecord.update({ where: { id: wfExisting.id }, data: { detailsJson: nextDetails } });
  else await prisma.departmentRecord.create({ data: { branchId, moduleSlug: 'lab-order-workflow', referenceNo: wfRef, title: order.orderNo, category: 'LAB_WF', status: action, createdBy: actor, detailsJson: nextDetails } });

  await recordAuditLog({ userId: req.user.id, action: `LAB_SAMPLE_${action}`, resource: 'LabOrder', resourceId: order.id, req });
  res.status(200).json({ success: true, message: `Sample status updated (${action}).`, data: { sample } });
});

export const enterLabResults = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const order = await prisma.labOrder.findUnique({ where: { id: req.params.id }, include: { branch: true, patient: true } });
  if (!order || order.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Lab order not found.');

  if (req.body.documentRef && !/\.(pdf|png|jpg|jpeg|dcm)$/i.test(req.body.documentRef) && !req.body.documentRef.startsWith('LABDOC-')) {
    throw new ApiError(400, 'Unsupported file type. Permitted diagnostic attachments: PDF, PNG, JPG, JPEG, DICOM.');
  }

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const anyCritical = req.body.results.some((r) => Boolean(r.isCritical));
  const summaryResult = req.body.results.map((r) => `${r.parameterName}: ${r.resultValue} ${r.unit || ''}`.trim()).join('; ');

  await prisma.$transaction(async (tx) => {
    await tx.labResult.deleteMany({ where: { labOrderId: order.id } });
    await tx.labResult.createMany({
      data: req.body.results.map((r) => ({
        labOrderId: order.id,
        parameterName: r.parameterName,
        resultValue: r.resultValue,
        unit: r.unit || null,
        referenceRange: r.referenceRange || order.referenceRange || null,
        isCritical: Boolean(r.isCritical),
      })),
    });

    await tx.labOrder.update({
      where: { id: order.id },
      data: {
        status: 'PROCESSING',
        resultValue: summaryResult,
        isCritical: anyCritical,
        technicianName: actor,
      },
    });

    const wfRef = `LABWF-${order.id}`;
    const wfExisting = await tx.departmentRecord.findUnique({ where: { referenceNo: wfRef } });
    const prevDetails = wfExisting?.detailsJson || {};
    const history = [...(Array.isArray(prevDetails.history) ? prevDetails.history : []), { event: 'RESULTS_ENTERED', summaryResult, isCritical: anyCritical, by: actor, at: new Date().toISOString() }];
    const nextDetails = {
      ...prevDetails,
      awaitingValidation: req.body.submitForValidation !== false,
      notes: req.body.notes || '',
      documentRef: req.body.documentRef || null,
      history,
    };
    if (wfExisting) await tx.departmentRecord.update({ where: { id: wfExisting.id }, data: { status: 'AWAITING_VALIDATION', detailsJson: nextDetails } });
    else await tx.departmentRecord.create({ data: { branchId, moduleSlug: 'lab-order-workflow', referenceNo: wfRef, title: order.orderNo, category: 'LAB_WF', status: 'AWAITING_VALIDATION', createdBy: actor, detailsJson: nextDetails } });
  });

  if (anyCritical) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `CRITICAL Lab Value Alert: ${order.orderNo}`,
        message: `${order.patient.firstName} ${order.patient.lastName} (${order.patient.mrn}) — ${summaryResult}. Pending supervisor verification.`,
        severity: 'CRITICAL',
      },
    });
    emitHospitalEvent({
      hospitalId,
      branchId,
      roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'LAB_TECHNICIAN'],
      event: 'lab:critical_result',
      payload: { orderNo: order.orderNo, testName: order.testName, resultValue: summaryResult },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'LAB_RESULTS_ENTERED', resource: 'LabOrder', resourceId: order.id, req, metadata: { anyCritical } });
  res.status(200).json({ success: true, message: 'Lab test results recorded & submitted for validation.' });
});

export const validateOrReleaseLabReport = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const order = await prisma.labOrder.findUnique({ where: { id: req.params.id }, include: { branch: true, patient: true } });
  if (!order || order.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Lab order not found.');

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const { action, notes = '' } = req.body;
  const nextStatus = action === 'RELEASE' ? 'APPROVED' : action === 'VALIDATE' ? 'VERIFIED' : 'PROCESSING';

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.labOrder.update({
      where: { id: order.id },
      data: {
        status: nextStatus,
        approvedBy: action === 'REQUEST_CORRECTION' ? null : actor,
        reportedAt: action !== 'REQUEST_CORRECTION' ? new Date() : null,
        releasedAt: action === 'RELEASE' ? new Date() : null,
      },
    });

    if (action !== 'REQUEST_CORRECTION') {
      await tx.labResult.updateMany({ where: { labOrderId: order.id }, data: { verifiedBy: actor, verifiedAt: new Date() } });
    }

    const wfRef = `LABWF-${order.id}`;
    const wfExisting = await tx.departmentRecord.findUnique({ where: { referenceNo: wfRef } });
    const prev = wfExisting?.detailsJson || {};
    const history = [...(Array.isArray(prev.history) ? prev.history : []), { event: `REPORT_${action}`, notes, by: actor, at: new Date().toISOString() }];
    const nextDetails = { ...prev, awaitingValidation: false, validatorNotes: notes, history };
    if (wfExisting) await tx.departmentRecord.update({ where: { id: wfExisting.id }, data: { status: nextStatus, detailsJson: nextDetails } });
    else await tx.departmentRecord.create({ data: { branchId, moduleSlug: 'lab-order-workflow', referenceNo: wfRef, title: order.orderNo, category: 'LAB_WF', status: nextStatus, createdBy: actor, detailsJson: nextDetails } });

    return upd;
  });

  if (action === 'RELEASE') {
    await prisma.notification.createMany({
      data: [
        { role: 'DOCTOR', title: `Lab Report Released: ${order.orderNo}`, message: `${order.testName} report for ${order.patient.firstName} ${order.patient.lastName} is ready.`, severity: order.isCritical ? 'CRITICAL' : 'INFO' },
        { role: 'PATIENT', title: `Lab Report Available: ${order.testName}`, message: `Your laboratory report (${order.orderNo}) has been verified and released.`, severity: 'INFO' },
      ],
    });
  }

  await recordAuditLog({ userId: req.user.id, action: `LAB_REPORT_${action}`, resource: 'LabOrder', resourceId: order.id, req });
  res.status(200).json({ success: true, message: `Lab report ${action.toLowerCase().replace('_', ' ')} completed.`, data: { order: updated } });
});

export const acknowledgeCriticalLabAlert = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const order = await prisma.labOrder.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!order || order.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Lab order not found.');

  const actor = `Dr. ${req.user.firstName} ${req.user.lastName}`;
  const updated = await prisma.labOrder.update({
    where: { id: order.id },
    data: { criticalAckBy: actor, criticalAckAt: new Date() },
  });
  await recordAuditLog({ userId: req.user.id, action: 'LAB_CRITICAL_ACKNOWLEDGED', resource: 'LabOrder', resourceId: order.id, req });
  res.status(200).json({ success: true, message: 'Critical laboratory result acknowledged.', data: { order: updated } });
});

export const updateLabOrder = asyncHandler(async (req, res) => {
  const order = await prisma.labOrder.update({
    where: { id: req.params.id },
    data: {
      status: req.body.status,
      resultValue: req.body.resultValue,
      isCritical: Boolean(req.body.isCritical),
      technicianName: req.body.technicianName || `${req.user.firstName} ${req.user.lastName}`,
      reportedAt: ['VERIFIED', 'APPROVED'].includes(req.body.status) ? new Date() : undefined,
      releasedAt: req.body.status === 'APPROVED' ? new Date() : undefined,
    },
  });

  if (order.isCritical) {
    emitHospitalEvent({
      hospitalId: req.user.hospitalId,
      roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE'],
      event: 'lab:critical_result',
      payload: { orderNo: order.orderNo, testName: order.testName, resultValue: order.resultValue },
    });
  }

  res.status(200).json({ success: true, message: 'Lab order updated.', data: { order } });
});
