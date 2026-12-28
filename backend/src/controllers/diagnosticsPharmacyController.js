import { prisma } from '../config/database.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { recordAudit, createNotification } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';
import { sendTransactionalEmail } from '../services/brevoService.js';

// === LABORATORY ===
export const listLabCatalog = asyncHandler(async (_req, res) => {
  const tests = await prisma.labTest.findMany({ orderBy: { name: 'asc' } });
  res.json({ success: true, data: { tests } });
});

export const createLabOrder = asyncHandler(async (req, res) => {
  const { patientId, testId, priority = 'ROUTINE' } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const test = await prisma.labTest.findUnique({ where: { id: testId } });
  if (!test) throw new ApiError(404, 'Lab test not found.');

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.labOrder.create({
      data: {
        branchId: branch.id,
        orderNo: `LAB-2026-${String(Date.now()).slice(-6)}`,
        patientId,
        testId,
        orderedBy: `${req.user.firstName} ${req.user.lastName}`,
        priority,
        status: 'ORDERED',
      },
      include: { test: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });
    const invoice = await tx.invoice.create({
      data: {
        branchId: branch.id,
        invoiceNo: `INV-LAB-${String(Date.now()).slice(-6)}`,
        patientId,
        category: 'LAB',
        serviceRef: `LAB:${order.id}`,
        totalAmount: test.price,
        status: 'PENDING',
        items: { create: [{ description: `Lab Test: ${test.name}`, qty: 1, unitPrice: test.price, total: test.price }] },
      },
    });
    return { order, invoice };
  });

  await createNotification({ role: 'LAB_TECHNICIAN', title: `New Lab Order ${result.order.orderNo}`, message: `${result.order.test.name} for ${result.order.patient.firstName}` });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['LAB_TECHNICIAN', 'DOCTOR', 'BILLING_OFFICER'], event: 'data:sync', payload: { type: 'lab_order' } });
  res.status(201).json({ success: true, message: `Ordered ${result.order.orderNo} & auto-billed ₹${test.price}.`, data: result });
});

export const listLabOrders = asyncHandler(async (req, res) => {
  const orders = await prisma.labOrder.findMany({
    where: { branch: { hospitalId: req.user.hospitalId }, ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}) },
    include: { test: true, result: true, patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
    orderBy: { orderedAt: 'desc' },
  });
  const safe = req.user.role === 'PATIENT' ? orders.map((o) => (o.status === 'RELEASED' ? o : { ...o, result: null })) : orders;
  res.json({ success: true, data: { orders: safe } });
});

export const progressLabOrder = asyncHandler(async (req, res) => {
  const { status, value, isAbnormal = false, notes } = req.body;
  const order = await prisma.labOrder.findUnique({ where: { id: req.params.id }, include: { test: true, patient: true } });
  if (!order) throw new ApiError(404, 'Lab order not found.');

  const updated = await prisma.$transaction(async (tx) => {
    const sampleCode = status === 'SAMPLE_COLLECTED' && !order.sampleCode ? `SMP-${String(Date.now()).slice(-6)}` : order.sampleCode;
    if (value !== undefined) {
      await tx.labResult.upsert({
        where: { orderId: order.id },
        update: { value: String(value), isAbnormal: Boolean(isAbnormal), notes: notes || null, ...(status === 'RELEASED' ? { verifiedBy: `${req.user.firstName} ${req.user.lastName}` } : {}) },
        create: { orderId: order.id, value: String(value), unit: order.test.unit, isAbnormal: Boolean(isAbnormal), notes: notes || null, enteredBy: `${req.user.firstName} ${req.user.lastName}` },
      });
    } else if (status === 'RELEASED') {
      await tx.labResult.updateMany({ where: { orderId: order.id }, data: { verifiedBy: `${req.user.firstName} ${req.user.lastName}` } });
    }
    return tx.labOrder.update({
      where: { id: order.id },
      data: { status, sampleCode, ...(status === 'RELEASED' ? { releasedAt: new Date() } : {}) },
      include: { test: true, result: true, patient: true },
    });
  });

  if (status === 'RELEASED') {
    await createNotification({ userId: updated.patient.userId || null, role: 'DOCTOR', title: `Lab Report Released (${updated.orderNo})`, message: `${updated.test.name} verified and released.` });
    if (updated.patient.email) {
      await sendTransactionalEmail({
        userId: updated.patient.userId || null,
        toEmail: updated.patient.email,
        toName: `${updated.patient.firstName} ${updated.patient.lastName}`,
        templateKey: 'LAB_RESULT_RELEASED',
        params: { orderNo: updated.orderNo },
        resourceType: 'LabOrder',
        resourceId: updated.id,
      });
    }
  }
  await recordAudit({ userId: req.user.id, action: `LAB_${status}`, resource: 'LabOrder', resourceId: updated.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['DOCTOR', 'PATIENT', 'LAB_TECHNICIAN'], event: 'data:sync', payload: { type: 'lab_result', orderId: updated.id } });
  res.json({ success: true, message: `Lab order updated to ${status}.`, data: { order: updated } });
});

// === RADIOLOGY ===
export const listRadiologyOrders = asyncHandler(async (req, res) => {
  const orders = await prisma.radiologyOrder.findMany({
    where: { branch: { hospitalId: req.user.hospitalId }, ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}) },
    include: { report: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
    orderBy: { orderedAt: 'desc' },
  });
  const safe = req.user.role === 'PATIENT' ? orders.map((o) => (o.status === 'RELEASED' ? o : { ...o, report: null })) : orders;
  res.json({ success: true, data: { orders: safe } });
});

export const createRadiologyOrder = asyncHandler(async (req, res) => {
  const { patientId, modality, studyName } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const fees = { XRAY: 900, ULTRASOUND: 1800, CT: 4500, MRI: 7200 };
  const fee = fees[modality] || 1500;

  const result = await prisma.$transaction(async (tx) => {
    const order = await tx.radiologyOrder.create({
      data: { branchId: branch.id, orderNo: `RAD-2026-${String(Date.now()).slice(-6)}`, patientId, modality, studyName, orderedBy: `${req.user.firstName} ${req.user.lastName}` },
    });
    const invoice = await tx.invoice.create({
      data: { branchId: branch.id, invoiceNo: `INV-RAD-${String(Date.now()).slice(-6)}`, patientId, category: 'RADIOLOGY', serviceRef: `RAD:${order.id}`, totalAmount: fee, status: 'PENDING', items: { create: [{ description: `${modality}: ${studyName}`, qty: 1, unitPrice: fee, total: fee }] } },
    });
    return { order, invoice };
  });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['RADIOLOGIST', 'DOCTOR', 'BILLING_OFFICER'], event: 'data:sync', payload: { type: 'radiology_order' } });
  res.status(201).json({ success: true, message: `Radiology order ${result.order.orderNo} created & billed.`, data: result });
});

export const progressRadiologyOrder = asyncHandler(async (req, res) => {
  const { status, findings, impression, imageRef, scheduledSlot } = req.body;
  const order = await prisma.radiologyOrder.findUnique({ where: { id: req.params.id } });
  if (!order) throw new ApiError(404, 'Radiology order not found.');

  const updated = await prisma.$transaction(async (tx) => {
    if (findings || impression) {
      await tx.radiologyReport.upsert({
        where: { orderId: order.id },
        update: { findings: findings || 'Verified', impression: impression || 'Reviewed', imageRef: imageRef || null },
        create: { orderId: order.id, findings: findings || 'Verified', impression: impression || 'Reviewed', imageRef: imageRef || '/demo-dicom/study-preview.png', radiologist: `${req.user.firstName} ${req.user.lastName}` },
      });
    }
    return tx.radiologyOrder.update({
      where: { id: order.id },
      data: { status, ...(scheduledSlot ? { scheduledSlot: new Date(scheduledSlot) } : {}), ...(status === 'RELEASED' ? { releasedAt: new Date() } : {}) },
      include: { report: true, patient: true },
    });
  });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['DOCTOR', 'PATIENT', 'RADIOLOGIST'], event: 'data:sync', payload: { type: 'radiology_report' } });
  res.json({ success: true, message: `Radiology order updated to ${status}.`, data: { order: updated } });
});

// === PHARMACY & PRESCRIPTIONS ===
export const listPharmacyCatalogAndRx = asyncHandler(async (req, res) => {
  const [medicines, prescriptions, dispenses] = await Promise.all([
    prisma.medicine.findMany({ where: { branch: { hospitalId: req.user.hospitalId } }, include: { batches: { orderBy: { expiryDate: 'asc' } } }, orderBy: { brandName: 'asc' } }),
    prisma.prescription.findMany({
      where: { patient: { hospitalId: req.user.hospitalId }, ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}) },
      include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } }, prescriber: { include: { user: { select: { firstName: true, lastName: true } } } }, items: { include: { medicine: true } }, dispenses: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.medicineDispense.findMany({ include: { medicine: true, batch: true }, orderBy: { dispensedAt: 'desc' }, take: 25 }),
  ]);
  res.json({ success: true, data: { medicines, prescriptions, dispenses } });
});

export const createMedicine = asyncHandler(async (req, res) => {
  const { sku, genericName, brandName, category, dosageForm, strength, reorderLevel, unitPrice, batchNumber, quantity, expiryDate } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const med = await prisma.medicine.create({
    data: {
      branchId: branch.id,
      sku: sku.trim().toUpperCase(),
      genericName,
      brandName,
      category,
      dosageForm,
      strength,
      reorderLevel: Number(reorderLevel || 30),
      unitPrice: Number(unitPrice),
      batches: batchNumber ? { create: [{ batchNumber, quantity: Number(quantity || 100), expiryDate: new Date(expiryDate) }] } : undefined,
    },
    include: { batches: true },
  });
  res.status(201).json({ success: true, message: `Medicine ${med.brandName} added.`, data: { medicine: med } });
});

export const dispensePrescription = asyncHandler(async (req, res) => {
  const { prescriptionId, medicineId, batchId, quantity } = req.body;
  const qty = Number(quantity);
  if (qty <= 0) throw new ApiError(400, 'Dispense quantity must be positive.');

  const result = await prisma.$transaction(async (tx) => {
    const batch = await tx.pharmacyBatch.findUnique({ where: { id: batchId }, include: { medicine: true } });
    if (!batch) throw new ApiError(404, 'Pharmacy batch not found.');
    if (new Date(batch.expiryDate) <= new Date()) throw new ApiError(400, `Batch ${batch.batchNumber} is expired and locked from dispensing.`);
    if (batch.quantity < qty) throw new ApiError(400, `Insufficient stock in batch ${batch.batchNumber} (available: ${batch.quantity}).`);

    await tx.pharmacyBatch.update({ where: { id: batch.id }, data: { quantity: { decrement: qty } } });
    const totalAmount = Number(batch.medicine.unitPrice) * qty;
    const dispense = await tx.medicineDispense.create({
      data: { prescriptionId: prescriptionId || null, medicineId: medicineId || batch.medicineId, batchId: batch.id, quantity: qty, totalAmount, dispensedBy: `${req.user.firstName} ${req.user.lastName}` },
    });

    let invoice = null;
    if (prescriptionId) {
      const rx = await tx.prescription.update({ where: { id: prescriptionId }, data: { status: 'DISPENSED' } });
      const branch = await tx.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
      const existingInv = await tx.invoice.findUnique({ where: { serviceRef: `RX:${rx.id}` } });
      if (!existingInv) {
        invoice = await tx.invoice.create({
          data: {
            branchId: branch.id,
            invoiceNo: `INV-PHR-${String(Date.now()).slice(-6)}`,
            patientId: rx.patientId,
            category: 'PHARMACY',
            serviceRef: `RX:${rx.id}`,
            totalAmount,
            status: 'PENDING',
            items: { create: [{ description: `${batch.medicine.brandName} x${qty}`, qty, unitPrice: batch.medicine.unitPrice, total: totalAmount }] },
          },
        });
      }
    }
    return { dispense, invoice };
  });

  await recordAudit({ userId: req.user.id, action: 'PHARMACY_DISPENSED', resource: 'MedicineDispense', resourceId: result.dispense.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['DOCTOR', 'BILLING_OFFICER', 'PATIENT'], event: 'data:sync', payload: { type: 'pharmacy' } });
  res.status(201).json({ success: true, message: 'Medicine dispensed, batch stock updated & pharmacy bill synced.', data: result });
});
