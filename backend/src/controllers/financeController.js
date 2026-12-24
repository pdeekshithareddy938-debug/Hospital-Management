import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

export function moneyRound(val) {
  return Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
}

function getEffectiveInvoiceStatus(inv) {
  const dueDate = inv.lineItems?.dueDate ? new Date(inv.lineItems.dueDate) : null;
  if (
    dueDate &&
    !Number.isNaN(dueDate.getTime()) &&
    dueDate.getTime() < Date.now() &&
    ['PENDING', 'PARTIALLY_PAID'].includes(inv.status) &&
    Number(inv.totalAmount) > Number(inv.paidAmount)
  ) {
    return 'OVERDUE';
  }
  return inv.status;
}

async function resolveBranchId(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  if (branchId) return { hospitalId, branchId };
  const main = await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } });
  const anyBranch = main || (await prisma.branch.findFirst({ where: { hospitalId } }));
  return { hospitalId, branchId: anyBranch?.id };
}

const DEFAULT_SERVICE_CATALOG = [
  { code: 'SRV-OPD-01', name: 'General Specialist OPD Consultation', department: 'OPD', category: 'Consultation', basePrice: 600, taxPct: 0, exempted: true },
  { code: 'SRV-APT-01', name: 'Appointment Registration & Triage Fee', department: 'Reception', category: 'Appointment', basePrice: 150, taxPct: 0, exempted: true },
  { code: 'SRV-INJ-01', name: 'IM / IV Injection Administration', department: 'Nursing', category: 'Injection', basePrice: 250, taxPct: 5, exempted: false },
  { code: 'SRV-NUR-01', name: 'Inpatient Daily Nursing Care Charge', department: 'Nursing', category: 'Nursing', basePrice: 800, taxPct: 0, exempted: true },
  { code: 'SRV-OT-01', name: 'Operation Theatre Suite Usage (Per Hour)', department: 'Operation Theatre', category: 'Operation Theatre', basePrice: 8500, taxPct: 5, exempted: false },
  { code: 'SRV-SUR-01', name: 'Standard Surgical Procedure Package', department: 'Surgery', category: 'Surgery', basePrice: 22000, taxPct: 0, exempted: true },
  { code: 'SRV-ICU-01', name: 'ICU Critical Care & Ventilator Support (Daily)', department: 'ICU', category: 'ICU', basePrice: 9500, taxPct: 0, exempted: true },
  { code: 'SRV-EMR-01', name: 'Emergency Triage & Stabilization Bay', department: 'Emergency', category: 'Emergency', basePrice: 1800, taxPct: 0, exempted: true },
  { code: 'SRV-RAD-XR', name: 'Digital X-Ray Chest / Limb', department: 'Radiology', category: 'Radiology', basePrice: 950, taxPct: 5, exempted: false },
  { code: 'SRV-RAD-CT', name: 'Contrast CT Scan', department: 'Radiology', category: 'Radiology', basePrice: 4800, taxPct: 5, exempted: false },
  { code: 'SRV-RAD-MRI', name: 'MRI Diagnostic Imaging', department: 'Radiology', category: 'Radiology', basePrice: 7500, taxPct: 5, exempted: false },
];

export const getServiceCatalog = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [customItems, labTests, medicines, beds] = await Promise.all([
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'billing-service-catalogue' },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.labTestCatalog.findMany({ take: 30 }),
    prisma.pharmacyMedicine.findMany({ where: { branch: { hospitalId } }, take: 30 }),
    prisma.bed.findMany({
      where: { ward: { branch: { hospitalId } } },
      include: { ward: { select: { name: true, wardType: true } } },
      take: 15,
    }),
  ]);

  const customMap = new Map(customItems.map((c) => [c.referenceNo, { id: c.id, code: c.referenceNo, name: c.title, ...(c.detailsJson || {}), isCustom: true }]));
  const baseServices = DEFAULT_SERVICE_CATALOG.map((item) => customMap.get(item.code) || item);
  for (const [code, val] of customMap.entries()) {
    if (!DEFAULT_SERVICE_CATALOG.some((d) => d.code === code)) baseServices.push(val);
  }

  const syncedLab = labTests.map((t) => ({
    code: `LAB-${t.code}`,
    name: `Lab: ${t.name}`,
    department: 'Laboratory',
    category: 'Laboratory',
    basePrice: Number(t.price),
    taxPct: 0,
    exempted: true,
    sourceId: t.id,
  }));

  const syncedMeds = medicines.map((m) => ({
    code: `PHM-${m.sku}`,
    name: `${m.brandName} (${m.genericName})`,
    department: 'Pharmacy',
    category: 'Pharmacy',
    basePrice: Number(m.unitPrice),
    taxPct: 5,
    exempted: false,
    sourceId: m.id,
  }));

  const bedTypesMap = new Map();
  for (const b of beds) {
    const key = b.bedType;
    if (!bedTypesMap.has(key)) {
      bedTypesMap.set(key, {
        code: `BED-${key}`,
        name: `${b.ward?.name || key} Bed & Room Tariff (Daily)`,
        department: 'Inpatient / Wards',
        category: key === 'ICU' ? 'ICU' : 'Room & Bed',
        basePrice: Number(b.dailyRate),
        taxPct: 0,
        exempted: true,
      });
    }
  }

  res.status(200).json({
    success: true,
    data: {
      services: [...baseServices, ...syncedLab, ...syncedMeds, ...Array.from(bedTypesMap.values())],
    },
  });
});

export const upsertServiceCatalogItem = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranchId(req);
  const existing = await prisma.departmentRecord.findUnique({ where: { referenceNo: req.body.code } });
  const payload = {
    department: req.body.department,
    category: req.body.category,
    basePrice: moneyRound(req.body.basePrice),
    taxPct: moneyRound(req.body.taxPct),
    exempted: Boolean(req.body.exempted),
    isActive: req.body.isActive !== false,
  };

  let record;
  if (existing) {
    record = await prisma.departmentRecord.update({
      where: { id: existing.id },
      data: { title: req.body.name, category: req.body.category, status: req.body.isActive ? 'ACTIVE' : 'ARCHIVED', detailsJson: payload },
    });
  } else {
    record = await prisma.departmentRecord.create({
      data: {
        branchId,
        moduleSlug: 'billing-service-catalogue',
        referenceNo: req.body.code,
        title: req.body.name,
        category: req.body.category,
        status: req.body.isActive ? 'ACTIVE' : 'ARCHIVED',
        priority: 'ROUTINE',
        createdBy: `${req.user.firstName} ${req.user.lastName}`,
        detailsJson: payload,
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'SERVICE_TARIFF_UPDATED', resource: 'DepartmentRecord', resourceId: record.id, req });
  res.status(200).json({ success: true, message: 'Service price tariff saved.', data: { service: { code: record.referenceNo, name: record.title, ...payload } } });
});

export const searchPatientsBilling = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim();
  const patients = await prisma.patient.findMany({
    where: {
      hospitalId,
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
    },
    include: {
      invoices: { select: { id: true, totalAmount: true, paidAmount: true, status: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 35,
  });

  const formatted = patients.map((p) => {
    const activeInvs = p.invoices.filter((i) => !['CANCELLED', 'REFUNDED', 'DRAFT'].includes(i.status));
    const totalBilled = moneyRound(activeInvs.reduce((s, i) => s + Number(i.totalAmount), 0));
    const totalPaid = moneyRound(activeInvs.reduce((s, i) => s + Number(i.paidAmount), 0));
    return {
      id: p.id,
      mrn: p.mrn,
      firstName: p.firstName,
      lastName: p.lastName,
      phone: p.phone,
      gender: p.gender,
      totalBilled,
      totalPaid,
      outstandingBalance: moneyRound(Math.max(0, totalBilled - totalPaid)),
    };
  });

  res.status(200).json({ success: true, data: { patients: formatted } });
});

export const getPatientBillingProfile = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      appointments: {
        include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } }, department: { select: { name: true } } },
        orderBy: { scheduledAt: 'desc' },
        take: 15,
      },
      opdVisits: {
        include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
        orderBy: { visitedAt: 'desc' },
        take: 15,
      },
      labOrders: { include: { items: { include: { test: true } } }, orderBy: { orderedAt: 'desc' }, take: 20 },
      radiologyOrders: { orderBy: { orderedAt: 'desc' }, take: 20 },
      prescriptions: {
        include: { dispenses: { include: { batch: { include: { medicine: true } } } } },
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
      admissions: {
        include: { bed: { include: { ward: true, room: true } } },
        orderBy: { admittedAt: 'desc' },
        take: 10,
      },
      surgeries: { orderBy: { scheduledStart: 'desc' }, take: 10 },
      emergencyCases: { orderBy: { arrivedAt: 'desc' }, take: 10 },
      invoices: {
        include: { items: true, payments: true, refunds: true },
        orderBy: { issuedAt: 'desc' },
      },
      insuranceClaims: { include: { provider: true }, orderBy: { createdAt: 'desc' } },
    },
  });

  if (!patient || patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Patient record not found.');
  }
  if (req.user.role === 'PATIENT' && patient.userId !== req.user.id) {
    throw new ApiError(403, 'Patients can only access their own financial profile.');
  }

  const billedServiceRefs = new Set();
  for (const inv of patient.invoices) {
    if (inv.status === 'CANCELLED') continue;
    const refs = Array.isArray(inv.lineItems?.serviceRefs) ? inv.lineItems.serviceRefs : [];
    refs.forEach((r) => billedServiceRefs.add(r));
    (inv.lineItems?.items || []).forEach((it) => {
      if (it.serviceRef) billedServiceRefs.add(it.serviceRef);
    });
  }

  const chargeableServices = [];
  for (const apt of patient.appointments) {
    const ref = `APT:${apt.id}`;
    chargeableServices.push({
      serviceRef: ref,
      category: 'Consultation',
      department: apt.department?.name || 'OPD',
      description: `Consultation / Appointment ${apt.appointmentNo} (Dr. ${apt.doctor?.user?.firstName || ''} ${apt.doctor?.user?.lastName || ''})`,
      unitPrice: 600,
      qty: 1,
      alreadyBilled: billedServiceRefs.has(ref),
      date: apt.scheduledAt,
    });
  }
  for (const lab of patient.labOrders) {
    const ref = `LAB:${lab.id}`;
    const itemTotal = (lab.items || []).reduce((s, it) => s + Number(it.price || it.test?.price || 0), 0);
    chargeableServices.push({
      serviceRef: ref,
      category: 'Laboratory',
      department: 'Laboratory',
      description: `Lab Test: ${lab.testName} (${lab.orderNo})`,
      unitPrice: itemTotal > 0 ? itemTotal : 450,
      qty: 1,
      alreadyBilled: billedServiceRefs.has(ref),
      date: lab.orderedAt,
    });
  }
  for (const rad of patient.radiologyOrders) {
    const ref = `RAD:${rad.id}`;
    const defaultRadPrice = rad.modality === 'MRI' ? 7500 : rad.modality === 'CT' ? 4800 : rad.modality === 'ULTRASOUND' ? 1800 : 950;
    chargeableServices.push({
      serviceRef: ref,
      category: 'Radiology',
      department: 'Radiology',
      description: `Radiology ${rad.modality}: ${rad.studyName} (${rad.orderNo})`,
      unitPrice: defaultRadPrice,
      qty: 1,
      alreadyBilled: billedServiceRefs.has(ref),
      date: rad.orderedAt,
    });
  }
  for (const rx of patient.prescriptions) {
    for (const d of rx.dispenses || []) {
      const ref = `PHM:${d.id}`;
      chargeableServices.push({
        serviceRef: ref,
        category: 'Pharmacy',
        department: 'Pharmacy',
        description: `Pharmacy Dispense (${d.batch?.medicine?.brandName || rx.rxNumber}) x${d.quantity}`,
        unitPrice: Number(d.totalCharge || 150),
        qty: 1,
        alreadyBilled: billedServiceRefs.has(ref),
        date: d.dispensedAt,
      });
    }
  }
  for (const adm of patient.admissions) {
    const ref = `ADM:${adm.id}`;
    const endDt = adm.dischargedAt ? new Date(adm.dischargedAt) : new Date();
    const stayDays = Math.max(1, Math.ceil((endDt.getTime() - new Date(adm.admittedAt).getTime()) / 86400000));
    chargeableServices.push({
      serviceRef: ref,
      category: adm.bed?.bedType === 'ICU' ? 'ICU' : 'Room & Bed',
      department: 'Inpatient / Wards',
      description: `Admission ${adm.admissionNo} — ${adm.bed?.ward?.name || 'Ward'} Bed ${adm.bed?.bedNumber || '-'} (${stayDays} day(s))`,
      unitPrice: Number(adm.bed?.dailyRate || 2500),
      qty: stayDays,
      alreadyBilled: billedServiceRefs.has(ref),
      date: adm.admittedAt,
    });
  }
  for (const surg of patient.surgeries) {
    const ref = `SURG:${surg.id}`;
    chargeableServices.push({
      serviceRef: ref,
      category: 'Surgery',
      department: 'Operation Theatre',
      description: `Surgery / OT: ${surg.procedureName}`,
      unitPrice: 22000,
      qty: 1,
      alreadyBilled: billedServiceRefs.has(ref),
      date: surg.scheduledStart,
    });
  }
  for (const er of patient.emergencyCases) {
    const ref = `ER:${er.id}`;
    chargeableServices.push({
      serviceRef: ref,
      category: 'Emergency',
      department: 'Emergency',
      description: `Emergency Triage ${er.caseNo} (${er.triageLevel})`,
      unitPrice: 1800,
      qty: 1,
      alreadyBilled: billedServiceRefs.has(ref),
      date: er.arrivedAt,
    });
  }

  const policies = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: 'insurance-policies' },
    orderBy: { createdAt: 'desc' },
  });
  const patientPolicies = policies
    .map((p) => ({ id: p.id, policyNumber: p.referenceNo, ...(p.detailsJson || {}) }))
    .filter((p) => p.patientId === patient.id);

  const activeInvoices = patient.invoices.filter((i) => !['CANCELLED', 'REFUNDED', 'DRAFT'].includes(i.status));
  const totalBilled = moneyRound(activeInvoices.reduce((s, i) => s + Number(i.totalAmount), 0));
  const totalPaid = moneyRound(activeInvoices.reduce((s, i) => s + Number(i.paidAmount), 0));

  res.status(200).json({
    success: true,
    data: {
      patient: {
        id: patient.id,
        mrn: patient.mrn,
        firstName: patient.firstName,
        lastName: patient.lastName,
        phone: patient.phone,
        gender: patient.gender,
      },
      summary: {
        totalBilled,
        totalPaid,
        outstandingBalance: moneyRound(Math.max(0, totalBilled - totalPaid)),
        invoicesCount: patient.invoices.length,
      },
      chargeableServices,
      invoices: patient.invoices.map((inv) => ({ ...inv, effectiveStatus: getEffectiveInvoiceStatus(inv) })),
      claims: patient.insuranceClaims,
      policies: patientPolicies,
    },
  });
});

export const listInvoices = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();
  const deptFilter = String(req.query.department || '').trim().toLowerCase();

  const invoices = await prisma.invoice.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
      ...(req.user.role === 'PATIENT' || req.user.role === 'AUTHORIZED_PATIENT_ATTENDANT' ? { patient: { userId: req.user.id } } : {}),
    },
    include: {
      patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
      items: true,
      payments: { orderBy: { paidAt: 'desc' } },
      refunds: { orderBy: { refundedAt: 'desc' } },
    },
    orderBy: { issuedAt: 'desc' },
    take: 150,
  });

  const enriched = invoices
    .map((inv) => ({
      ...inv,
      totalAmount: Number(inv.totalAmount),
      paidAmount: Number(inv.paidAmount),
      outstandingBalance: moneyRound(Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount))),
      effectiveStatus: getEffectiveInvoiceStatus(inv),
    }))
    .filter((inv) => {
      if (statusFilter && inv.effectiveStatus !== statusFilter && inv.status !== statusFilter) return false;
      const cat = String(inv.lineItems?.department || inv.lineItems?.category || '').toLowerCase();
      if (deptFilter && !cat.includes(deptFilter)) return false;
      if (q) {
        const hay = `${inv.invoiceNo} ${inv.patient?.mrn || ''} ${inv.patient?.firstName || ''} ${inv.patient?.lastName || ''} ${inv.patient?.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  res.status(200).json({ success: true, data: { invoices: enriched } });
});

export const createInvoice = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  if (!patient || patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Patient not found.');
  }

  const lineItems = req.body.lineItems || [];
  const requestedRefs = new Set([
    ...(Array.isArray(req.body.serviceRefs) ? req.body.serviceRefs : []),
    ...lineItems.map((l) => l.serviceRef).filter(Boolean),
  ]);

  const subtotal = moneyRound(lineItems.reduce((sum, item) => sum + Number(item.amount || 0) * Number(item.qty || 1), 0));
  const discountAmount = moneyRound(Math.max(0, Number(req.body.discountAmount || 0)));
  if (discountAmount > subtotal) {
    throw new ApiError(400, 'Discount cannot exceed invoice subtotal.');
  }
  if (discountAmount > 0 && !['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'ACCOUNTANT', 'BILLING_STAFF'].includes(req.user.role)) {
    throw new ApiError(403, 'Discount authorization is restricted to Administrators, Accountants, or Billing Staff.');
  }

  const taxPct = Math.max(0, Number(req.body.taxPct || 0));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = moneyRound((taxable * taxPct) / 100);
  const computedTotal = moneyRound(taxable + taxAmount);

  const invoice = await prisma.$transaction(async (tx) => {
    if (requestedRefs.size > 0) {
      const existingInvoices = await tx.invoice.findMany({
        where: { patientId: patient.id, status: { not: 'CANCELLED' } },
      });
      for (const existing of existingInvoices) {
        const existingRefs = new Set([
          ...(Array.isArray(existing.lineItems?.serviceRefs) ? existing.lineItems.serviceRefs : []),
          ...(Array.isArray(existing.lineItems?.items) ? existing.lineItems.items.map((i) => i.serviceRef).filter(Boolean) : []),
        ]);
        for (const r of requestedRefs) {
          if (existingRefs.has(r)) {
            throw new ApiError(409, `Duplicate service charge blocked: service ${r} is already billed on invoice ${existing.invoiceNo}.`);
          }
        }
      }
    }

    const created = await tx.invoice.create({
      data: {
        branchId,
        invoiceNo: `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        patientId: patient.id,
        lineItems: {
          category: req.body.category || 'GENERAL',
          department: req.body.department || req.body.category || 'GENERAL',
          doctorName: req.body.doctorName || null,
          dueDate: req.body.dueDate || new Date(Date.now() + 7 * 86400000).toISOString(),
          serviceRefs: Array.from(requestedRefs),
          items: lineItems,
          subtotal,
          discountAmount,
          discountReason: req.body.discountReason || null,
          taxPct,
          taxAmount,
          finalizedAt: req.body.status === 'DRAFT' ? null : new Date().toISOString(),
        },
        totalAmount: computedTotal,
        paidAmount: 0,
        status: req.body.status === 'DRAFT' ? 'DRAFT' : 'PENDING',
      },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
      },
    });

    await tx.invoiceItem.createMany({
      data: lineItems.map((it) => ({
        invoiceId: created.id,
        category: it.category || req.body.category || 'GENERAL',
        description: it.description,
        quantity: Number(it.qty || 1),
        unitPrice: moneyRound(it.amount),
        discount: 0,
        taxRate: taxPct,
        totalPrice: moneyRound(Number(it.amount || 0) * Number(it.qty || 1)),
      })),
    });

    return created;
  });

  await recordAuditLog({
    userId: req.user.id,
    action: invoice.status === 'DRAFT' ? 'INVOICE_DRAFT_CREATED' : 'INVOICE_ISSUED',
    resource: 'Invoice',
    resourceId: invoice.id,
    req,
    metadata: { invoiceNo: invoice.invoiceNo, totalAmount: computedTotal },
  });

  res.status(201).json({ success: true, message: `Invoice ${invoice.invoiceNo} created (${invoice.status}).`, data: { invoice } });
});

export const updateDraftInvoice = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.invoice.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Invoice not found.');
  }
  if (existing.status !== 'DRAFT') {
    throw new ApiError(403, 'Finalized or issued invoices cannot be silently edited. Cancel with an audit reason or process an adjustment.');
  }

  const prevMeta = existing.lineItems && typeof existing.lineItems === 'object' ? existing.lineItems : {};
  const lineItems = req.body.lineItems || prevMeta.items || [];
  const subtotal = moneyRound(lineItems.reduce((s, it) => s + Number(it.amount || 0) * Number(it.qty || 1), 0));
  const discountAmount = moneyRound(req.body.discountAmount !== undefined ? Number(req.body.discountAmount) : Number(prevMeta.discountAmount || 0));
  if (discountAmount > subtotal) throw new ApiError(400, 'Discount cannot exceed subtotal.');
  const taxPct = Math.max(0, req.body.taxPct !== undefined ? Number(req.body.taxPct) : Number(prevMeta.taxPct || 0));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = moneyRound((taxable * taxPct) / 100);
  const computedTotal = moneyRound(taxable + taxAmount);

  const updated = await prisma.$transaction(async (tx) => {
    if (req.body.lineItems) {
      await tx.invoiceItem.deleteMany({ where: { invoiceId: existing.id } });
      await tx.invoiceItem.createMany({
        data: lineItems.map((it) => ({
          invoiceId: existing.id,
          category: it.category || req.body.category || prevMeta.category || 'GENERAL',
          description: it.description,
          quantity: Number(it.qty || 1),
          unitPrice: moneyRound(it.amount),
          discount: 0,
          taxRate: taxPct,
          totalPrice: moneyRound(Number(it.amount || 0) * Number(it.qty || 1)),
        })),
      });
    }

    return tx.invoice.update({
      where: { id: existing.id },
      data: {
        status: req.body.finalize ? 'PENDING' : 'DRAFT',
        totalAmount: computedTotal,
        lineItems: {
          ...prevMeta,
          category: req.body.category || prevMeta.category,
          department: req.body.department || prevMeta.department,
          items: lineItems,
          subtotal,
          discountAmount,
          taxPct,
          taxAmount,
          finalizedAt: req.body.finalize ? new Date().toISOString() : null,
        },
      },
    });
  });

  await recordAuditLog({
    userId: req.user.id,
    action: req.body.finalize ? 'INVOICE_FINALIZED' : 'INVOICE_DRAFT_UPDATED',
    resource: 'Invoice',
    resourceId: updated.id,
    req,
  });

  res.status(200).json({ success: true, message: req.body.finalize ? 'Invoice issued and finalized.' : 'Draft invoice updated.', data: { invoice: updated } });
});

export const cancelInvoice = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.invoice.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Invoice not found.');
  }
  if (existing.status === 'CANCELLED') {
    throw new ApiError(400, 'Invoice is already cancelled.');
  }
  if (Number(existing.paidAmount) > 0) {
    throw new ApiError(409, 'Invoices with collected payments cannot be cancelled directly. Issue a refund first.');
  }

  const prevMeta = existing.lineItems && typeof existing.lineItems === 'object' ? existing.lineItems : {};
  const cancelled = await prisma.invoice.update({
    where: { id: existing.id },
    data: {
      status: 'CANCELLED',
      lineItems: {
        ...prevMeta,
        cancellationReason: req.body.reason,
        cancelledBy: `${req.user.firstName} ${req.user.lastName}`,
        cancelledAt: new Date().toISOString(),
      },
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'INVOICE_CANCELLED',
    resource: 'Invoice',
    resourceId: cancelled.id,
    req,
    metadata: { reason: req.body.reason },
  });

  res.status(200).json({ success: true, message: `Invoice ${cancelled.invoiceNo} cancelled cleanly.`, data: { invoice: cancelled } });
});

export const recordPayment = asyncHandler(async (req, res) => {
  // Explicitly reject any sensitive payment credentials such as card numbers or CVV
  const forbiddenKeys = ['cardNumber', 'cvv', 'cvc', 'pin', 'expiry'];
  for (const fk of forbiddenKeys) {
    if (fk in req.body && req.body[fk]) {
      throw new ApiError(400, `Security policy forbids transmitting or storing raw ${fk} values.`);
    }
  }

  const amount = moneyRound(req.body.amount);
  if (amount <= 0) throw new ApiError(400, 'Payment amount must be greater than zero.');

  const method = req.body.method || 'UPI';
  const txRef = req.body.transactionRef?.trim() || `TXN-${Date.now().toString().slice(-8)}`;
  const idempotencyKey = req.body.idempotencyKey?.trim() || null;

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73901)');
    const invoice = await tx.invoice.findUnique({
      where: { id: req.body.invoiceId },
      include: { branch: true, patient: { select: { id: true, userId: true, mrn: true, firstName: true, lastName: true } } },
    });
    if (!invoice || invoice.branch.hospitalId !== req.user.hospitalId) {
      throw new ApiError(404, 'Invoice not found.');
    }
    if (req.user.role === 'PATIENT' && invoice.patient.userId !== req.user.id) {
      throw new ApiError(403, 'Patients can only pay their own invoices.');
    }
    if (['CANCELLED', 'DRAFT', 'REFUNDED'].includes(invoice.status)) {
      throw new ApiError(400, `Cannot record payment against a ${invoice.status} invoice.`);
    }

    const remaining = moneyRound(Math.max(0, Number(invoice.totalAmount) - Number(invoice.paidAmount)));
    if (!req.body.isAdvance && !req.body.isRefund && amount > remaining + 0.01) {
      throw new ApiError(400, `Payment amount (${amount}) exceeds remaining invoice balance (${remaining}).`);
    }

    // Duplicate payment guard: identical invoice+amount+method within 60 seconds
    const sixtySecsAgo = new Date(Date.now() - 60 * 1000);
    const duplicate = await tx.payment.findFirst({
      where: {
        invoiceId: invoice.id,
        amount,
        method,
        isRefund: Boolean(req.body.isRefund),
        paidAt: { gte: sixtySecsAgo },
      },
    });
    if (duplicate) {
      throw new ApiError(
        409,
        `Duplicate payment blocked: matching ${method} payment (${duplicate.receiptNo}) was just recorded. Verify receipt before retrying.`,
      );
    }

    if (idempotencyKey) {
      const priorKey = await tx.departmentRecord.findUnique({ where: { referenceNo: `IDEMP-${idempotencyKey}` } });
      if (priorKey) {
        throw new ApiError(409, 'Duplicate payment submission prevented (idempotency key already used).');
      }
      await tx.departmentRecord.create({
        data: {
          branchId: invoice.branchId,
          moduleSlug: 'billing-payment-idempotency',
          referenceNo: `IDEMP-${idempotencyKey}`,
          title: `Payment lock for ${invoice.invoiceNo}`,
          category: 'IDEMPOTENCY',
          status: 'COMPLETED',
          createdBy: `${req.user.firstName} ${req.user.lastName}`,
        },
      });
    }

    const nextPaid = moneyRound(
      req.body.isRefund ? Math.max(0, Number(invoice.paidAmount) - amount) : Number(invoice.paidAmount) + amount,
    );
    const nextStatus = req.body.isRefund
      ? 'REFUNDED'
      : nextPaid >= Number(invoice.totalAmount)
        ? 'PAID'
        : 'PARTIALLY_PAID';

    const receiptNo = `RCP-${new Date().getFullYear()}-${String(Date.now()).slice(-7)}`;
    const recordedBy = `${req.user.firstName} ${req.user.lastName}`;
    const payment = await tx.payment.create({
      data: {
        invoiceId: invoice.id,
        receiptNo,
        amount,
        method,
        isAdvance: Boolean(req.body.isAdvance),
        isRefund: Boolean(req.body.isRefund),
        recordedBy: `${recordedBy} | Ref:${txRef}`,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: nextPaid, status: nextStatus },
    });

    return {
      payment,
      invoice: updatedInvoice,
      receipt: {
        receiptNo,
        invoiceNo: invoice.invoiceNo,
        patientName: `${invoice.patient.firstName} ${invoice.patient.lastName}`,
        mrn: invoice.patient.mrn,
        amountReceived: amount,
        method,
        transactionRef: txRef,
        remainingBalance: moneyRound(Math.max(0, Number(updatedInvoice.totalAmount) - Number(updatedInvoice.paidAmount))),
        recordedBy,
        paidAt: payment.paidAt,
      },
    };
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'PAYMENT_RECORDED',
    resource: 'Payment',
    resourceId: result.payment.id,
    req,
    metadata: { receiptNo: result.receipt.receiptNo, amount, method, transactionRef: txRef },
  });

  emitHospitalEvent({
    hospitalId: req.user.hospitalId,
    roles: ['SUPER_ADMIN', 'ACCOUNTANT', 'BILLING_STAFF', 'RECEPTIONIST'],
    event: 'billing:payment_recorded',
    payload: { receiptNo: result.payment.receiptNo, status: result.invoice.status },
  });

  res.status(201).json({ success: true, message: `Payment verified & Receipt ${result.receipt.receiptNo} issued.`, data: result });
});

export const listReceipts = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const methodFilter = String(req.query.method || '').trim().toUpperCase();
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : null;
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : null;

  const payments = await prisma.payment.findMany({
    where: {
      invoice: {
        branch: { hospitalId },
        ...(req.user.role === 'PATIENT' || req.user.role === 'AUTHORIZED_PATIENT_ATTENDANT'
          ? { patient: { userId: req.user.id } }
          : {}),
      },
      ...(methodFilter ? { method: methodFilter } : {}),
      ...(from && to ? { paidAt: { gte: from, lte: to } } : {}),
    },
    include: {
      invoice: {
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true, phone: true } },
        },
      },
    },
    orderBy: { paidAt: 'desc' },
    take: 150,
  });

  const receipts = payments
    .map((p) => {
      const [staffPart, refPart] = String(p.recordedBy || '').split('| Ref:');
      const total = Number(p.invoice?.totalAmount || 0);
      const paid = Number(p.invoice?.paidAmount || 0);
      return {
        id: p.id,
        receiptNo: p.receiptNo,
        invoiceId: p.invoiceId,
        invoiceNo: p.invoice?.invoiceNo,
        patientId: p.invoice?.patientId,
        mrn: p.invoice?.patient?.mrn,
        patientName: `${p.invoice?.patient?.firstName || ''} ${p.invoice?.patient?.lastName || ''}`.trim(),
        phone: p.invoice?.patient?.phone,
        amountReceived: Number(p.amount),
        method: p.method,
        transactionRef: refPart?.trim() || p.receiptNo,
        isRefund: p.isRefund,
        isAdvance: p.isAdvance,
        remainingBalance: moneyRound(Math.max(0, total - paid)),
        recordedBy: staffPart?.trim() || p.recordedBy,
        paidAt: p.paidAt,
      };
    })
    .filter((r) => !q || `${r.receiptNo} ${r.invoiceNo} ${r.mrn} ${r.patientName} ${r.transactionRef}`.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { receipts } });
});
