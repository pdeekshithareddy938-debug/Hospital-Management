import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

const DEFAULT_CATEGORIES = [
  { code: 'CAT-TAB', name: 'Tablets', description: 'Oral solid tablet formulations' },
  { code: 'CAT-CAP', name: 'Capsules', description: 'Oral capsule formulations' },
  { code: 'CAT-SYR', name: 'Syrups', description: 'Oral liquid and pediatric suspensions' },
  { code: 'CAT-INJ', name: 'Injections', description: 'IV, IM, and sterile parenteral vials' },
  { code: 'CAT-ABX', name: 'Antibiotics', description: 'Antimicrobial and antibacterial agents' },
  { code: 'CAT-PAN', name: 'Pain relief', description: 'Analgesics and anti-inflammatory drugs' },
  { code: 'CAT-VIT', name: 'Vitamins', description: 'Supplements and micronutrients' },
  { code: 'CAT-SUR', name: 'Surgical supplies', description: 'Sutures, sterile drapes, and OT kits' },
  { code: 'CAT-CON', name: 'Medical consumables', description: 'Syringes, cannulas, gloves, and dressings' },
];

export async function resolveBranch(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  if (branchId) return { hospitalId, branchId };
  const main = await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } });
  const anyB = main || (await prisma.branch.findFirst({ where: { hospitalId } }));
  return { hospitalId, branchId: anyB?.id };
}

async function getAlertsThresholds(hospitalId) {
  const cfg = await prisma.departmentRecord.findFirst({
    where: { branch: { hospitalId }, moduleSlug: 'pharmacy-alerts-config' },
  });
  return cfg?.detailsJson || { expiryAlertDays: 60, lowStockDefault: 30 };
}

export async function getEnrichedMedicines(hospitalId, branchId = null) {
  const [medicines, metaRecords, batchMetaRecords] = await Promise.all([
    prisma.pharmacyMedicine.findMany({
      where: { branch: { hospitalId }, ...(branchId ? { branchId } : {}) },
      include: {
        categoryRef: true,
        batches: { include: { supplier: { select: { id: true, name: true } } }, orderBy: { expiryDate: 'asc' } },
      },
      orderBy: { genericName: 'asc' },
    }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-medicine-meta' } }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-batch-meta' } }),
  ]);

  const metaMap = new Map(metaRecords.map((m) => [m.referenceNo, m.detailsJson || {}]));
  const batchMetaMap = new Map(batchMetaRecords.map((b) => [b.referenceNo, b.detailsJson || {}]));
  const now = new Date();

  return medicines.map((med) => {
    const meta = metaMap.get(`MED-${med.id}`) || {};
    const enrichedBatches = med.batches.map((b) => {
      const bm = batchMetaMap.get(`BATCH-${b.id}`) || {};
      const isExpired = new Date(b.expiryDate) <= now;
      const batchStatus = isExpired ? 'EXPIRED' : bm.status || 'ACTIVE';
      return {
        ...b,
        sellingPrice: Number(bm.sellingPrice || med.unitPrice),
        purchasePrice: Number(bm.purchasePrice || meta.purchasePrice || Number(med.unitPrice) * 0.7),
        purchaseQty: bm.purchaseQty ?? b.quantity,
        manufacturer: bm.manufacturer || meta.manufacturer || 'Standard Pharma',
        mfgDate: bm.mfgDate || null,
        status: batchStatus,
        isExpired,
      };
    });

    const sellableQty = enrichedBatches
      .filter((b) => !b.isExpired && b.status === 'ACTIVE')
      .reduce((s, b) => s + b.quantity, 0);
    const totalQty = enrichedBatches.reduce((s, b) => s + b.quantity, 0);
    const isActive = meta.isActive !== false;
    const stockStatus =
      sellableQty <= 0
        ? enrichedBatches.some((b) => b.isExpired && b.quantity > 0)
          ? 'EXPIRED'
          : 'OUT_OF_STOCK'
        : sellableQty <= med.reorderLevel
          ? 'LOW_STOCK'
          : 'AVAILABLE';

    return {
      ...med,
      unitPrice: Number(med.unitPrice),
      purchasePrice: Number(meta.purchasePrice ?? Number(med.unitPrice) * 0.7),
      taxPct: Number(meta.taxPct ?? 5),
      manufacturer: meta.manufacturer || 'Standard Pharma',
      unit: meta.unit || 'Unit / Strip',
      storageInstructions: meta.storageInstructions || 'Store below 25°C in dry place',
      prescriptionRequired: meta.prescriptionRequired !== false,
      description: meta.description || '',
      isActive,
      sellableQty,
      totalQty,
      stockStatus,
      batches: enrichedBatches,
    };
  });
}

export const getPharmacyDashboard = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const scopeBranch = req.user.role === 'BRANCH_ADMIN' ? branchId : null;
  const thresholds = await getAlertsThresholds(hospitalId);

  const now = new Date();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const soonDate = new Date(now.getTime() + Number(thresholds.expiryAlertDays || 60) * 86400000);

  const [medicines, prescriptions, dispenses, suppliers, purchaseOrders, auditLogs] = await Promise.all([
    getEnrichedMedicines(hospitalId, scopeBranch),
    prisma.prescription.findMany({
      where: { patient: { hospitalId } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
        items: true,
        dispenses: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
    prisma.medicineDispense.findMany({
      where: { batch: { medicine: { branch: { hospitalId } } } },
      include: {
        batch: { include: { medicine: { select: { brandName: true, genericName: true, category: true } } } },
        prescription: { select: { rxNumber: true, patient: { select: { mrn: true, firstName: true, lastName: true } } } },
      },
      orderBy: { dispensedAt: 'desc' },
      take: 50,
    }),
    prisma.supplier.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({ where: { branch: { hospitalId } }, orderBy: { createdAt: 'desc' }, take: 25 }),
    prisma.auditLog.findMany({
      where: { action: { startsWith: 'PHARMACY_' } },
      include: { user: { select: { firstName: true, lastName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
  ]);

  const activeMeds = medicines.filter((m) => m.isActive);
  const lowStockList = activeMeds.filter((m) => m.stockStatus === 'LOW_STOCK');
  const outOfStockList = activeMeds.filter((m) => m.stockStatus === 'OUT_OF_STOCK');

  const allBatches = activeMeds.flatMap((m) =>
    m.batches.map((b) => ({ ...b, medicineName: m.brandName, genericName: m.genericName, sku: m.sku })),
  );
  const expiredBatches = allBatches.filter((b) => b.isExpired && b.quantity > 0);
  const expiringBatches = allBatches.filter((b) => !b.isExpired && b.status === 'ACTIVE' && b.quantity > 0 && new Date(b.expiryDate) <= soonDate);
  const recalledBatches = allBatches.filter((b) => b.status === 'RECALLED' || b.status === 'QUARANTINED');

  const pendingRx = prescriptions.filter((r) => ['PENDING', 'PARTIAL'].includes(r.status));
  const completedRx = prescriptions.filter((r) => r.status === 'DISPENSED');
  const todaysSales = dispenses.filter((d) => new Date(d.dispensedAt) >= todayStart).reduce((s, d) => s + Number(d.totalCharge), 0);
  const monthlySales = dispenses.filter((d) => new Date(d.dispensedAt) >= monthStart).reduce((s, d) => s + Number(d.totalCharge), 0);
  const pendingPOs = purchaseOrders.filter((po) => ['DRAFT', 'PENDING_APPROVAL', 'REQUESTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'].includes(po.status));

  res.status(200).json({
    success: true,
    data: {
      metrics: {
        totalMedicines: activeMeds.length,
        availableMedicines: activeMeds.filter((m) => m.stockStatus === 'AVAILABLE').length,
        lowStockMedicines: lowStockList.length,
        outOfStockMedicines: outOfStockList.length,
        expiringMedicines: expiringBatches.length,
        expiredMedicines: expiredBatches.length,
        totalPrescriptionsReceived: prescriptions.length,
        pendingPrescriptions: pendingRx.length,
        completedDispensingOrders: completedRx.length,
        todaysPharmacySales: Number(todaysSales.toFixed(2)),
        monthlyPharmacyRevenue: Number(monthlySales.toFixed(2)),
        pendingPurchaseOrders: pendingPOs.length,
      },
      thresholds,
      medicineStockOverview: activeMeds.slice(0, 15),
      recentPrescriptions: prescriptions.slice(0, 10),
      recentSales: dispenses.slice(0, 12),
      lowStockAlerts: [...outOfStockList, ...lowStockList],
      expiryAlerts: { expiringBatches, expiredBatches, recalledBatches },
      supplierOverview: suppliers.slice(0, 10),
      pharmacyActivity: auditLogs,
    },
  });
});

export const listMedicineCategories = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  let categories = await prisma.medicineCategory.findMany({ orderBy: { name: 'asc' } });
  if (categories.length < DEFAULT_CATEGORIES.length) {
    await prisma.medicineCategory.createMany({ data: DEFAULT_CATEGORIES, skipDuplicates: true });
    categories = await prisma.medicineCategory.findMany({ orderBy: { name: 'asc' } });
  }
  const medCounts = await prisma.pharmacyMedicine.groupBy({
    by: ['category'],
    where: { branch: { hospitalId } },
    _count: true,
  });
  const countMap = new Map(medCounts.map((c) => [c.category.toLowerCase(), c._count]));
  res.status(200).json({
    success: true,
    data: {
      categories: categories.map((c) => ({ ...c, medicineCount: countMap.get(c.name.toLowerCase()) || 0 })),
    },
  });
});

export const createMedicineCategory = asyncHandler(async (req, res) => {
  const code = (req.body.code || `CAT-${req.body.name.slice(0, 4)}-${String(Date.now()).slice(-3)}`).toUpperCase();
  const cat = await prisma.medicineCategory.create({
    data: { code, name: req.body.name.trim(), description: req.body.description || null },
  });
  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_CATEGORY_CREATED', resource: 'MedicineCategory', resourceId: cat.id, req });
  res.status(201).json({ success: true, message: 'Medicine category saved.', data: { category: cat } });
});

export const updateMedicineCategory = asyncHandler(async (req, res) => {
  const cat = await prisma.medicineCategory.update({
    where: { id: req.params.id },
    data: { name: req.body.name.trim(), description: req.body.description ?? undefined },
  });
  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_CATEGORY_UPDATED', resource: 'MedicineCategory', resourceId: cat.id, req });
  res.status(200).json({ success: true, message: 'Category updated.', data: { category: cat } });
});

export const listPharmacyMedicines = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();

  let list = await getEnrichedMedicines(hospitalId, req.user.role === 'BRANCH_ADMIN' ? branchId : null);
  list = list.filter((m) => {
    if (category && m.category.toLowerCase() !== category) return false;
    if (statusFilter === 'INACTIVE' && m.isActive) return false;
    if (statusFilter === 'ACTIVE' && !m.isActive) return false;
    if (['LOW_STOCK', 'OUT_OF_STOCK', 'EXPIRED', 'AVAILABLE'].includes(statusFilter) && m.stockStatus !== statusFilter) return false;
    if (q) {
      const hay = `${m.sku} ${m.genericName} ${m.brandName} ${m.manufacturer} ${m.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  res.status(200).json({ success: true, data: { medicines: list } });
});

export const addMedicineCatalogItem = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const skuUpper = req.body.sku.trim().toUpperCase();

  const existingDup = await prisma.pharmacyMedicine.findFirst({
    where: {
      branchId,
      OR: [
        { sku: skuUpper },
        {
          genericName: { equals: req.body.genericName.trim(), mode: 'insensitive' },
          strength: { equals: req.body.strength || '500mg', mode: 'insensitive' },
          dosageForm: { equals: req.body.dosageForm || 'Tablet', mode: 'insensitive' },
        },
      ],
    },
  });
  if (existingDup) {
    throw new ApiError(409, `Medicine already exists in catalogue (${existingDup.sku} — ${existingDup.brandName}). Update or add a batch instead.`);
  }

  const categoryName = (req.body.category || 'Tablets').trim();
  const catRow = await prisma.medicineCategory.findFirst({ where: { name: { equals: categoryName, mode: 'insensitive' } } });

  const result = await prisma.$transaction(async (tx) => {
    const medicine = await tx.pharmacyMedicine.create({
      data: {
        branchId,
        categoryId: catRow?.id || null,
        sku: skuUpper,
        genericName: req.body.genericName.trim(),
        brandName: req.body.brandName.trim(),
        category: categoryName,
        dosageForm: req.body.dosageForm || 'Tablet',
        strength: req.body.strength || '500mg',
        unitPrice: Number(req.body.unitPrice || 10),
        reorderLevel: Number(req.body.reorderLevel ?? 30),
      },
    });

    await tx.departmentRecord.create({
      data: {
        branchId,
        moduleSlug: 'pharmacy-medicine-meta',
        referenceNo: `MED-${medicine.id}`,
        title: medicine.brandName,
        category: categoryName,
        status: 'ACTIVE',
        createdBy: `${req.user.firstName} ${req.user.lastName}`,
        detailsJson: {
          manufacturer: req.body.manufacturer || 'MicroPharma Labs',
          unit: req.body.unit || 'Strip / Unit',
          purchasePrice: Number(req.body.purchasePrice ?? Number(req.body.unitPrice) * 0.7),
          taxPct: Number(req.body.taxPct ?? 5),
          storageInstructions: req.body.storageInstructions || 'Store in cool dry place (<25°C)',
          prescriptionRequired: req.body.prescriptionRequired !== false,
          description: req.body.description || '',
          isActive: true,
        },
      },
    });

    if (req.body.batchNumber && req.body.expiryDate) {
      await tx.pharmacyBatch.create({
        data: {
          medicineId: medicine.id,
          batchNumber: req.body.batchNumber.trim().toUpperCase(),
          expiryDate: new Date(req.body.expiryDate),
          quantity: Number(req.body.quantity ?? 100),
        },
      });
    }
    return medicine;
  });

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_MEDICINE_ADDED', resource: 'PharmacyMedicine', resourceId: result.id, req });
  res.status(201).json({ success: true, message: 'Medicine added to pharmacy catalogue.', data: { medicine: result } });
});

export const updateMedicineCatalogItem = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const existing = await prisma.pharmacyMedicine.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Medicine not found.');

  const catRow = req.body.category
    ? await prisma.medicineCategory.findFirst({ where: { name: { equals: req.body.category.trim(), mode: 'insensitive' } } })
    : null;

  const updated = await prisma.pharmacyMedicine.update({
    where: { id: existing.id },
    data: {
      genericName: req.body.genericName ?? existing.genericName,
      brandName: req.body.brandName ?? existing.brandName,
      category: req.body.category ?? existing.category,
      categoryId: catRow ? catRow.id : existing.categoryId,
      dosageForm: req.body.dosageForm ?? existing.dosageForm,
      strength: req.body.strength ?? existing.strength,
      unitPrice: req.body.unitPrice !== undefined ? Number(req.body.unitPrice) : existing.unitPrice,
      reorderLevel: req.body.reorderLevel !== undefined ? Number(req.body.reorderLevel) : existing.reorderLevel,
    },
  });

  const metaRef = `MED-${existing.id}`;
  const metaRec = await prisma.departmentRecord.findUnique({ where: { referenceNo: metaRef } });
  const prevMeta = metaRec?.detailsJson || {};
  const nextMeta = {
    manufacturer: req.body.manufacturer !== undefined ? req.body.manufacturer : prevMeta.manufacturer,
    unit: req.body.unit !== undefined ? req.body.unit : prevMeta.unit,
    purchasePrice: req.body.purchasePrice !== undefined ? Number(req.body.purchasePrice) : prevMeta.purchasePrice,
    taxPct: req.body.taxPct !== undefined ? Number(req.body.taxPct) : prevMeta.taxPct,
    storageInstructions: req.body.storageInstructions !== undefined ? req.body.storageInstructions : prevMeta.storageInstructions,
    prescriptionRequired: req.body.prescriptionRequired !== undefined ? req.body.prescriptionRequired : prevMeta.prescriptionRequired,
    description: req.body.description !== undefined ? req.body.description : prevMeta.description,
    isActive: req.body.isActive !== undefined ? req.body.isActive : (prevMeta.isActive ?? true),
  };

  if (metaRec) {
    await prisma.departmentRecord.update({ where: { id: metaRec.id }, data: { status: nextMeta.isActive ? 'ACTIVE' : 'ARCHIVED', detailsJson: nextMeta } });
  } else {
    await prisma.departmentRecord.create({
      data: { branchId, moduleSlug: 'pharmacy-medicine-meta', referenceNo: metaRef, title: updated.brandName, category: updated.category, status: nextMeta.isActive ? 'ACTIVE' : 'ARCHIVED', createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: nextMeta },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_MEDICINE_UPDATED', resource: 'PharmacyMedicine', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Medicine information updated.', data: { medicine: { ...updated, ...nextMeta } } });
});

export const getMedicineHistory = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const med = await prisma.pharmacyMedicine.findUnique({
    where: { id: req.params.id },
    include: {
      branch: true,
      batches: {
        include: {
          supplier: { select: { name: true } },
          dispenses: { orderBy: { dispensedAt: 'desc' }, take: 20 },
        },
        orderBy: { expiryDate: 'asc' },
      },
    },
  });
  if (!med || med.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Medicine not found.');
  const adjustments = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: { in: ['pharmacy-stock-adjustments', 'pharmacy-returns'] } },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  const medAdjustments = adjustments.filter((a) => a.detailsJson?.medicineId === med.id);
  res.status(200).json({ success: true, data: { medicine: med, adjustments: medAdjustments } });
});

export const listBatches = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();
  const medicines = await getEnrichedMedicines(hospitalId);
  const batches = medicines
    .flatMap((m) =>
      m.batches.map((b) => ({
        ...b,
        medicineId: m.id,
        sku: m.sku,
        brandName: m.brandName,
        genericName: m.genericName,
        category: m.category,
      })),
    )
    .filter((b) => {
      if (statusFilter === 'EXPIRING_SOON') {
        const soon = Date.now() + 60 * 86400000;
        if (b.isExpired || new Date(b.expiryDate).getTime() > soon) return false;
      } else if (statusFilter && b.status !== statusFilter) {
        return false;
      }
      if (q && !`${b.batchNumber} ${b.brandName} ${b.genericName} ${b.sku}`.toLowerCase().includes(q)) return false;
      return true;
    });

  res.status(200).json({ success: true, data: { batches } });
});

export const createBatch = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const medicine = await prisma.pharmacyMedicine.findUnique({ where: { id: req.body.medicineId }, include: { branch: true } });
  if (!medicine || medicine.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Medicine not found.');

  const batchNo = req.body.batchNumber.trim().toUpperCase();
  const dup = await prisma.pharmacyBatch.findUnique({ where: { medicineId_batchNumber: { medicineId: medicine.id, batchNumber: batchNo } } });
  if (dup) throw new ApiError(409, `Batch ${batchNo} already exists for ${medicine.brandName}.`);

  const batch = await prisma.$transaction(async (tx) => {
    const created = await tx.pharmacyBatch.create({
      data: {
        medicineId: medicine.id,
        supplierId: req.body.supplierId || null,
        batchNumber: batchNo,
        expiryDate: new Date(req.body.expiryDate),
        quantity: Number(req.body.quantity),
      },
    });
    await tx.departmentRecord.create({
      data: {
        branchId,
        moduleSlug: 'pharmacy-batch-meta',
        referenceNo: `BATCH-${created.id}`,
        title: `${medicine.brandName} (${batchNo})`,
        category: 'BATCH_META',
        status: new Date(req.body.expiryDate) <= new Date() ? 'EXPIRED' : 'ACTIVE',
        createdBy: `${req.user.firstName} ${req.user.lastName}`,
        detailsJson: {
          manufacturer: req.body.manufacturer || 'Standard Pharma',
          mfgDate: req.body.mfgDate || null,
          purchaseQty: Number(req.body.quantity),
          purchasePrice: Number(req.body.purchasePrice ?? Number(medicine.unitPrice) * 0.7),
          sellingPrice: Number(req.body.sellingPrice ?? medicine.unitPrice),
          status: 'ACTIVE',
        },
      },
    });
    return created;
  });

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_BATCH_ADDED', resource: 'PharmacyBatch', resourceId: batch.id, req });
  res.status(201).json({ success: true, message: `Batch ${batchNo} added cleanly.`, data: { batch } });
});

export const updateBatch = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const batch = await prisma.pharmacyBatch.findUnique({ where: { id: req.params.id }, include: { medicine: { include: { branch: true } } } });
  if (!batch || batch.medicine.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Batch not found.');

  if (req.body.expiryDate) {
    await prisma.pharmacyBatch.update({ where: { id: batch.id }, data: { expiryDate: new Date(req.body.expiryDate) } });
  }
  const refNo = `BATCH-${batch.id}`;
  const metaRec = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo } });
  const nextDetails = { ...(metaRec?.detailsJson || {}), status: req.body.status || metaRec?.detailsJson?.status || 'ACTIVE', notes: req.body.notes || '' };
  if (metaRec) {
    await prisma.departmentRecord.update({ where: { id: metaRec.id }, data: { status: nextDetails.status, detailsJson: nextDetails } });
  } else {
    await prisma.departmentRecord.create({
      data: { branchId, moduleSlug: 'pharmacy-batch-meta', referenceNo: refNo, title: batch.batchNumber, category: 'BATCH_META', status: nextDetails.status, createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: nextDetails },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_BATCH_UPDATED', resource: 'PharmacyBatch', resourceId: batch.id, req, metadata: { status: nextDetails.status } });
  res.status(200).json({ success: true, message: `Batch ${batch.batchNumber} updated (${nextDetails.status}).`, data: { status: nextDetails.status } });
});

export const listPharmacyPrescriptions = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();

  const [prescriptions, statusRecords] = await Promise.all([
    prisma.prescription.findMany({
      where: { patient: { hospitalId } },
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } },
        prescriber: { include: { user: { select: { firstName: true, lastName: true } }, department: { select: { name: true } } } },
        items: { include: { medicine: true } },
        dispenses: { include: { batch: { include: { medicine: { select: { id: true, brandName: true, genericName: true } } } } }, orderBy: { dispensedAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-rx-workflow' } }),
  ]);

  const statusMap = new Map(statusRecords.map((r) => [r.referenceNo, r.detailsJson || {}]));

  const formatted = prescriptions
    .map((rx) => {
      const wf = statusMap.get(`RXWF-${rx.id}`) || {};
      const totalDispensedQty = rx.dispenses.reduce((s, d) => s + d.quantity, 0);
      const totalOrderedQty = rx.items.reduce((s, i) => s + i.quantity, 0);
      return {
        ...rx,
        workflowStatus: wf.status || (rx.status === 'DISPENSED' ? 'DISPENSED' : rx.status === 'PARTIAL' ? 'PARTIALLY_DISPENSED' : 'RECEIVED'),
        reviewNotes: wf.notes || '',
        totalOrderedQty,
        totalDispensedQty,
        remainingQty: Math.max(0, totalOrderedQty - totalDispensedQty),
      };
    })
    .filter((rx) => {
      if (statusFilter === 'PENDING' && !['PENDING', 'PARTIAL'].includes(rx.status)) return false;
      if (statusFilter === 'DISPENSED' && rx.status !== 'DISPENSED') return false;
      if (q) {
        const hay = `${rx.rxNumber} ${rx.patient?.mrn || ''} ${rx.patient?.firstName || ''} ${rx.patient?.lastName || ''} ${rx.prescriber?.user?.firstName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  res.status(200).json({ success: true, data: { prescriptions: formatted } });
});

export const updatePrescriptionReviewStatus = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const rx = await prisma.prescription.findUnique({
    where: { id: req.params.id },
    include: { patient: true },
  });
  if (!rx || rx.patient.hospitalId !== hospitalId) throw new ApiError(404, 'Prescription not found.');

  const refNo = `RXWF-${rx.id}`;
  const existing = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo } });
  const payload = { status: req.body.status, notes: req.body.notes || '', updatedBy: `${req.user.firstName} ${req.user.lastName}`, updatedAt: new Date().toISOString() };

  if (existing) {
    await prisma.departmentRecord.update({ where: { id: existing.id }, data: { status: req.body.status, detailsJson: payload } });
  } else {
    await prisma.departmentRecord.create({
      data: { branchId, moduleSlug: 'pharmacy-rx-workflow', referenceNo: refNo, title: rx.rxNumber, category: 'RX_REVIEW', status: req.body.status, createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: payload },
    });
  }

  if (req.body.status === 'CLARIFICATION_REQUESTED') {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `Pharmacy Clarification Requested: ${rx.rxNumber}`,
        message: `${rx.patient.firstName} ${rx.patient.lastName} (${rx.patient.mrn}): ${req.body.notes || 'Please confirm dosage/strength before dispensing.'}`,
        severity: 'WARNING',
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_RX_STATUS_UPDATED', resource: 'Prescription', resourceId: rx.id, req, metadata: { status: req.body.status } });
  res.status(200).json({ success: true, message: `Prescription status updated to ${req.body.status}.`, data: { workflow: payload } });
});

export const dispenseMedicineBatch = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const { batchId, quantity, prescriptionId = null, patientId = null, createInvoice = false, idempotencyKey = null, items = [] } = req.body;

  const linesToDispense = items.length > 0 ? items : [{ batchId, quantity }];
  if (!linesToDispense.length || !linesToDispense[0].quantity) {
    throw new ApiError(400, 'Dispense items and positive integer quantities are required.');
  }

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(74101)');

    if (idempotencyKey) {
      const dupKey = await tx.departmentRecord.findUnique({ where: { referenceNo: `PHR-IDEMP-${idempotencyKey}` } });
      if (dupKey) throw new ApiError(409, 'Duplicate dispensing prevented (idempotency lock active).');
      await tx.departmentRecord.create({
        data: { branchId, moduleSlug: 'pharmacy-dispense-idemp', referenceNo: `PHR-IDEMP-${idempotencyKey}`, title: 'Dispense lock', category: 'IDEMP', status: 'COMPLETED', createdBy: `${req.user.firstName} ${req.user.lastName}` },
      });
    }

    let rx = null;
    if (prescriptionId) {
      rx = await tx.prescription.findUnique({
        where: { id: prescriptionId },
        include: { patient: true, items: true, dispenses: true },
      });
      if (!rx || rx.patient.hospitalId !== hospitalId) throw new ApiError(404, 'Prescription not found.');
      if (rx.status === 'DISPENSED') {
        throw new ApiError(409, `Duplicate dispensing blocked: Prescription ${rx.rxNumber} is already completely DISPENSED.`);
      }
    }

    const dispenses = [];
    const invoiceLines = [];
    let grandTotal = 0;

    for (const line of linesToDispense) {
      const qty = Number(line.quantity);
      if (!Number.isInteger(qty) || qty <= 0) throw new ApiError(400, 'Dispense quantity must be a positive integer.');

      let targetBatch = null;
      if (line.batchId) {
        targetBatch = await tx.pharmacyBatch.findUnique({ where: { id: line.batchId }, include: { medicine: true } });
        if (!targetBatch || targetBatch.medicine.branchId !== branchId && !targetBatch.medicine) throw new ApiError(404, 'Medicine batch not found.');
      } else if (line.medicineId) {
        // FEFO (First Expiry, First Out) excluding expired & quarantined/recalled batches
        const candidates = await tx.pharmacyBatch.findMany({
          where: { medicineId: line.medicineId, expiryDate: { gt: new Date() }, quantity: { gte: qty } },
          include: { medicine: true },
          orderBy: { expiryDate: 'asc' },
        });
        for (const cand of candidates) {
          const bm = await tx.departmentRecord.findUnique({ where: { referenceNo: `BATCH-${cand.id}` } });
          if (!bm || bm.detailsJson?.status === 'ACTIVE') {
            targetBatch = cand;
            break;
          }
        }
        if (!targetBatch) throw new ApiError(409, 'No valid unexpired batch with sufficient stock available via FEFO.');
      } else {
        throw new ApiError(400, 'Either batchId or medicineId is required for dispensing.');
      }

      const bm = await tx.departmentRecord.findUnique({ where: { referenceNo: `BATCH-${targetBatch.id}` } });
      if (bm && ['RECALLED', 'QUARANTINED'].includes(bm.detailsJson?.status)) {
        throw new ApiError(400, `DISPENSE BLOCKED: Batch ${targetBatch.batchNumber} is ${bm.detailsJson.status}.`);
      }
      if (new Date(targetBatch.expiryDate) <= new Date()) {
        throw new ApiError(400, `DISPENSE BLOCKED: Batch ${targetBatch.batchNumber} expired on ${new Date(targetBatch.expiryDate).toISOString().slice(0, 10)}.`);
      }
      if (targetBatch.quantity < qty) {
        throw new ApiError(409, `Insufficient stock in batch ${targetBatch.batchNumber}. Available: ${targetBatch.quantity}.`);
      }

      // Check prescribed upper limit if tied to a prescription item
      if (rx && line.prescriptionItemId) {
        const rxItem = rx.items.find((it) => it.id === line.prescriptionItemId);
        if (!rxItem) throw new ApiError(400, 'Prescription item mismatch.');
        const alreadyForRx = rx.dispenses.reduce((s, d) => s + d.quantity, 0);
        const totalRxOrdered = rx.items.reduce((s, it) => s + it.quantity, 0);
        if (alreadyForRx + qty > totalRxOrdered) {
          throw new ApiError(400, `Cannot dispense (${qty}) beyond remaining authorized prescription quantity (${Math.max(0, totalRxOrdered - alreadyForRx)}).`);
        }
      }

      await tx.pharmacyBatch.update({ where: { id: targetBatch.id }, data: { quantity: { decrement: qty } } });

      const metaRec = await tx.departmentRecord.findUnique({ where: { referenceNo: `MED-${targetBatch.medicineId}` } });
      const taxPct = Number(metaRec?.detailsJson?.taxPct ?? 5);
      const subtotal = Number((Number(targetBatch.medicine.unitPrice) * qty).toFixed(2));
      const taxAmt = Number(((subtotal * taxPct) / 100).toFixed(2));
      const lineTotal = Number((subtotal + taxAmt).toFixed(2));
      grandTotal = Number((grandTotal + lineTotal).toFixed(2));

      const disp = await tx.medicineDispense.create({
        data: {
          prescriptionId: rx?.id || prescriptionId || null,
          batchId: targetBatch.id,
          quantity: qty,
          dispensedBy: `${req.user.firstName} ${req.user.lastName}`,
          totalCharge: lineTotal,
        },
      });
      dispenses.push(disp);
      invoiceLines.push({
        description: `${targetBatch.medicine.brandName} (${targetBatch.batchNumber}) x${qty}`,
        qty,
        amount: Number(targetBatch.medicine.unitPrice),
        category: 'PHARMACY',
        serviceRef: `PHM:${disp.id}`,
      });
    }

    if (rx) {
      const totalOrdered = rx.items.reduce((s, i) => s + i.quantity, 0);
      const totalNowDispensed = rx.dispenses.reduce((s, d) => s + d.quantity, 0) + dispenses.reduce((s, d) => s + d.quantity, 0);
      const nextRxStatus = totalNowDispensed >= totalOrdered && totalOrdered > 0 ? 'DISPENSED' : 'PARTIAL';
      await tx.prescription.update({ where: { id: rx.id }, data: { status: nextRxStatus } });
    }

    const resolvedPatientId = patientId || rx?.patientId || null;
    let invoice = null;
    if (createInvoice && resolvedPatientId && grandTotal > 0) {
      const serviceRefs = invoiceLines.map((l) => l.serviceRef);
      invoice = await tx.invoice.create({
        data: {
          branchId,
          invoiceNo: `INV-PHR-${String(Date.now()).slice(-6)}`,
          patientId: resolvedPatientId,
          lineItems: {
            category: 'PHARMACY',
            department: 'Pharmacy',
            serviceRefs,
            items: invoiceLines,
            subtotal: grandTotal,
            discountAmount: 0,
            taxPct: 0,
            taxAmount: 0,
          },
          totalAmount: grandTotal,
          paidAmount: 0,
          status: 'PENDING',
        },
      });
    }

    return { dispense: dispenses[0], dispenses, invoice };
  });

  if (prescriptionId || patientId) {
    await prisma.notification.create({
      data: {
        role: 'PATIENT',
        title: 'Pharmacy Prescription Dispensed',
        message: 'Your prescribed medicines have been dispensed cleanly and synced to your portal.',
        severity: 'INFO',
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_MEDICINE_DISPENSED', resource: 'MedicineDispense', resourceId: result.dispense.id, req });
  emitHospitalEvent({ hospitalId, branchId, roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'BILLING_STAFF', 'PATIENT'], event: 'pharmacy:dispensed', payload: { count: result.dispenses.length } });

  res.status(201).json({
    success: true,
    message: result.invoice ? 'Medicines dispensed via FEFO and Pharmacy invoice generated.' : 'Medicines dispensed from valid unexpired batch.',
    data: result,
  });
});

export const getPharmacyAlerts = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const thresholds = await getAlertsThresholds(hospitalId);
  const medicines = await getEnrichedMedicines(hospitalId);
  const now = new Date();
  const soonDate = new Date(now.getTime() + Number(thresholds.expiryAlertDays || 60) * 86400000);

  const activeMeds = medicines.filter((m) => m.isActive);
  const lowStock = activeMeds.filter((m) => m.stockStatus === 'LOW_STOCK');
  const outOfStock = activeMeds.filter((m) => m.stockStatus === 'OUT_OF_STOCK');
  const allBatches = activeMeds.flatMap((m) => m.batches.map((b) => ({ ...b, brandName: m.brandName, sku: m.sku })));
  const expiring = allBatches.filter((b) => !b.isExpired && b.status === 'ACTIVE' && b.quantity > 0 && new Date(b.expiryDate) <= soonDate);
  const expired = allBatches.filter((b) => b.isExpired && b.quantity > 0);
  const recalled = allBatches.filter((b) => ['RECALLED', 'QUARANTINED'].includes(b.status));
  const pendingPOs = await prisma.purchaseOrder.findMany({
    where: { branch: { hospitalId }, status: { in: ['DRAFT', 'PENDING_APPROVAL', 'REQUESTED', 'APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED'] } },
    orderBy: { createdAt: 'asc' },
  });

  res.status(200).json({
    success: true,
    data: { thresholds, lowStock, outOfStock, expiring, expired, recalled, pendingPOs },
  });
});

export const updatePharmacyAlertsConfig = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const existing = await prisma.departmentRecord.findFirst({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-alerts-config' } });
  const cfg = existing
    ? await prisma.departmentRecord.update({ where: { id: existing.id }, data: { detailsJson: req.body } })
    : await prisma.departmentRecord.create({
        data: { branchId, moduleSlug: 'pharmacy-alerts-config', referenceNo: `PHR-ALRT-${hospitalId.slice(0, 6)}`, title: 'Pharmacy Alert Thresholds', category: 'CONFIG', status: 'ACTIVE', createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: req.body },
      });
  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_ALERTS_CONFIG_UPDATED', resource: 'DepartmentRecord', resourceId: cfg.id, req });
  res.status(200).json({ success: true, message: 'Alert thresholds saved.', data: { config: req.body } });
});
