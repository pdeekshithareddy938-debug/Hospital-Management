import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { emitHospitalEvent } from '../config/socket.js';

export const listLabOrders = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const [orders, catalog] = await Promise.all([
    prisma.labOrder.findMany({
      where: {
        branch: { hospitalId },
        ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
        ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}),
      },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { orderedAt: 'desc' },
      take: 80,
    }),
    prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } }),
  ]);

  res.status(200).json({ success: true, data: { orders, catalog } });
});

export const createLabOrder = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const catalogItem = await prisma.labTestCatalog.findUnique({ where: { code: req.body.testCode } });
  const stamp = String(Date.now()).slice(-6);

  const order = await prisma.labOrder.create({
    data: {
      branchId: targetBranch,
      orderNo: `LAB-${stamp}`,
      barcode: `BC-${stamp}-${Math.floor(100 + Math.random() * 900)}`,
      patientId: req.body.patientId,
      testCode: req.body.testCode,
      testName: catalogItem?.name || req.body.testName || req.body.testCode,
      referenceRange: catalogItem?.referenceRange || null,
      priority: req.body.priority || 'ROUTINE',
    },
  });

  res.status(201).json({ success: true, message: 'Lab order created with barcode.', data: { order } });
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

export const listRadiologyOrders = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const orders = await prisma.radiologyOrder.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
      ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}),
    },
    include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    orderBy: { orderedAt: 'desc' },
    take: 80,
  });
  res.status(200).json({ success: true, data: { orders } });
});

export const createRadiologyOrder = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const order = await prisma.radiologyOrder.create({
    data: {
      branchId: targetBranch,
      orderNo: `RAD-${String(Date.now()).slice(-6)}`,
      patientId: req.body.patientId,
      modality: req.body.modality,
      studyName: req.body.studyName,
      dicomStudyUid: `1.2.840.360.${Date.now()}`,
    },
  });

  res.status(201).json({ success: true, message: 'Radiology study scheduled.', data: { order } });
});

export const updateRadiologyOrder = asyncHandler(async (req, res) => {
  const order = await prisma.radiologyOrder.update({
    where: { id: req.params.id },
    data: {
      status: req.body.status,
      findings: req.body.findings,
      radiologist: `${req.user.firstName} ${req.user.lastName}`,
      reportedAt: ['VERIFIED', 'APPROVED'].includes(req.body.status) ? new Date() : undefined,
    },
  });
  res.status(200).json({ success: true, message: 'Radiology report updated.', data: { order } });
});

export const listPharmacyInventory = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const medicines = await prisma.pharmacyMedicine.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    },
    include: { batches: { orderBy: { expiryDate: 'asc' } } },
    orderBy: { genericName: 'asc' },
  });
  res.status(200).json({ success: true, data: { medicines } });
});

export const addMedicineCatalogItem = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const { sku, genericName, brandName, category, dosageForm, strength, unitPrice, reorderLevel, batchNumber, expiryDate, quantity } = req.body;

  const result = await prisma.$transaction(async (tx) => {
    const medicine = await tx.pharmacyMedicine.create({
      data: {
        branchId: targetBranch,
        sku: sku.trim().toUpperCase(),
        genericName: genericName.trim(),
        brandName: brandName.trim(),
        category: category || 'General',
        dosageForm: dosageForm || 'Tablet',
        strength: strength || '500mg',
        unitPrice: Number(unitPrice || 10),
        reorderLevel: Number(reorderLevel || 30),
      },
    });

    if (batchNumber && expiryDate) {
      await tx.pharmacyBatch.create({
        data: {
          medicineId: medicine.id,
          batchNumber: batchNumber.trim().toUpperCase(),
          expiryDate: new Date(expiryDate),
          quantity: Number(quantity || 100),
        },
      });
    }
    return medicine;
  });

  res.status(201).json({ success: true, message: 'Medicine added to pharmacy catalog.', data: { medicine: result } });
});

export const dispenseMedicineBatch = asyncHandler(async (req, res) => {
  const { batchId, quantity, prescriptionId = null, patientId = null, createInvoice = false } = req.body;
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new ApiError(400, 'Dispense quantity must be a positive integer.');
  }

  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.pharmacyBatch.findUnique({
      where: { id: batchId },
      include: { medicine: true },
    });
    if (!batch) throw new ApiError(404, 'Medicine batch not found.');

    if (new Date(batch.expiryDate) <= new Date()) {
      throw new ApiError(
        400,
        `DISPENSE BLOCKED: Batch ${batch.batchNumber} expired on ${new Date(batch.expiryDate).toISOString().slice(0, 10)}.`
      );
    }

    if (batch.quantity < qty) {
      throw new ApiError(409, `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.quantity}.`);
    }

    await tx.pharmacyBatch.update({
      where: { id: batch.id },
      data: { quantity: { decrement: qty } },
    });

    const totalCharge = Number(batch.medicine.unitPrice) * qty;

    const dispense = await tx.medicineDispense.create({
      data: {
        prescriptionId,
        batchId: batch.id,
        quantity: qty,
        dispensedBy: `${req.user.firstName} ${req.user.lastName}`,
        totalCharge,
      },
    });

    let invoice = null;
    if (createInvoice && patientId) {
      invoice = await tx.invoice.create({
        data: {
          branchId: batch.medicine.branchId,
          invoiceNo: `INV-PHR-${String(Date.now()).slice(-6)}`,
          patientId,
          lineItems: [
            {
              category: 'PHARMACY',
              description: `${batch.medicine.brandName} (${batch.batchNumber})`,
              qty,
              amount: Number(batch.medicine.unitPrice),
            },
          ],
          totalAmount: totalCharge,
          paidAmount: 0,
          status: 'PENDING',
        },
      });
    }

    return { dispense, invoice };
  });

  res.status(201).json({
    success: true,
    message: result.invoice ? 'Medicine dispensed and pharmacy invoice generated.' : 'Medicine dispensed from valid batch.',
    data: result,
  });
});

export const returnMedicineBatch = asyncHandler(async (req, res) => {
  const { batchId, quantity } = req.body;
  const qty = Number(quantity);
  if (!Number.isInteger(qty) || qty <= 0) throw new ApiError(400, 'Return quantity must be positive.');

  const batch = await prisma.pharmacyBatch.update({
    where: { id: batchId },
    data: { quantity: { increment: qty } },
  });
  res.status(200).json({ success: true, message: `Returned ${qty} units to batch ${batch.batchNumber}.`, data: { batch } });
});
