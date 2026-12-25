import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { recordAudit } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';

// === BILLING & PAYMENTS ===
export const listInvoices = asyncHandler(async (req, res) => {
  const invoices = await prisma.invoice.findMany({
    where: { branch: { hospitalId: req.user.hospitalId }, ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}) },
    include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } }, items: true, payments: true, refunds: true },
    orderBy: { issuedAt: 'desc' },
  });
  res.json({ success: true, data: { invoices, paymentGatewayMode: env.paymentGatewayMode } });
});

export const createInvoice = asyncHandler(async (req, res) => {
  const { patientId, category, serviceRef, items } = req.body;
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  if (serviceRef) {
    const dup = await prisma.invoice.findUnique({ where: { serviceRef } });
    if (dup) throw new ApiError(409, `Charge ${serviceRef} is already billed under ${dup.invoiceNo}.`);
  }

  const totalAmount = items.reduce((s, it) => s + Number(it.qty || 1) * Number(it.unitPrice), 0);
  const invoice = await prisma.invoice.create({
    data: {
      branchId: branch.id,
      invoiceNo: `INV-2026-${String(Date.now()).slice(-6)}`,
      patientId,
      category: category || 'OPD',
      serviceRef: serviceRef || null,
      totalAmount,
      status: 'PENDING',
      items: { create: items.map((it) => ({ description: it.description, qty: Number(it.qty || 1), unitPrice: Number(it.unitPrice), total: Number(it.qty || 1) * Number(it.unitPrice) })) },
    },
    include: { items: true, patient: { select: { mrn: true, firstName: true, lastName: true } } },
  });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['BILLING_OFFICER', 'PATIENT'], event: 'data:sync', payload: { type: 'invoice' } });
  res.status(201).json({ success: true, message: `Invoice ${invoice.invoiceNo} generated.`, data: { invoice } });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const { invoiceId, amount, method = 'UPI', transactionRef } = req.body;
  const payAmt = Number(amount);
  if (payAmt <= 0) throw new ApiError(400, 'Payment amount must be positive.');

  const result = await prisma.$transaction(async (tx) => {
    const inv = await tx.invoice.findUnique({ where: { id: invoiceId } });
    if (!inv) throw new ApiError(404, 'Invoice not found.');
    if (req.user.role === 'PATIENT' && req.user.patient?.id !== inv.patientId) throw new ApiError(403, 'Unauthorized invoice payment.');
    const balance = Number(inv.totalAmount) - Number(inv.paidAmount);
    if (payAmt > balance + 0.01) throw new ApiError(400, `Amount exceeds remaining balance ₹${balance.toFixed(2)}.`);

    const payment = await tx.payment.create({
      data: { invoiceId: inv.id, receiptNo: `RCP-${String(Date.now()).slice(-7)}`, amount: payAmt, method, transactionRef: transactionRef || `SANDBOX-${Date.now().toString().slice(-6)}`, mode: 'SANDBOX' },
    });
    const newPaid = Number(inv.paidAmount) + payAmt;
    const newStatus = newPaid >= Number(inv.totalAmount) - 0.01 ? 'PAID' : 'PARTIAL';
    const updatedInv = await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: newPaid, status: newStatus } });
    return { payment, invoice: updatedInv };
  });

  await recordAudit({ userId: req.user.id, action: 'PAYMENT_RECORDED', resource: 'Payment', resourceId: result.payment.id });
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['BILLING_OFFICER', 'PATIENT', 'RECEPTIONIST', 'HOSPITAL_ADMIN'], event: 'billing:payment_recorded', payload: { receiptNo: result.payment.receiptNo } });
  res.status(201).json({ success: true, message: `Sandbox receipt ${result.payment.receiptNo} recorded.`, data: result });
});

export const createRefund = asyncHandler(async (req, res) => {
  const { invoiceId, amount, reason } = req.body;
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv || Number(amount) > Number(inv.paidAmount)) throw new ApiError(400, 'Refund cannot exceed paid amount.');

  const refund = await prisma.$transaction(async (tx) => {
    const rf = await tx.refund.create({ data: { invoiceId, refundNo: `RFD-${String(Date.now()).slice(-6)}`, amount: Number(amount), reason } });
    await tx.invoice.update({ where: { id: invoiceId }, data: { status: 'REFUNDED' } });
    return rf;
  });
  res.status(201).json({ success: true, message: `Refund ${refund.refundNo} processed.`, data: { refund } });
});

// === INSURANCE & TPA ===
export const listInsuranceData = asyncHandler(async (req, res) => {
  const [providers, policies, claims] = await Promise.all([
    prisma.insuranceProvider.findMany({ orderBy: { name: 'asc' } }),
    prisma.insurancePolicy.findMany({ where: { patient: { hospitalId: req.user.hospitalId } }, include: { provider: true, patient: { select: { mrn: true, firstName: true, lastName: true } } } }),
    prisma.insuranceClaim.findMany({ where: { patient: { hospitalId: req.user.hospitalId } }, include: { provider: true, patient: { select: { mrn: true, firstName: true, lastName: true } }, invoice: true }, orderBy: { createdAt: 'desc' } }),
  ]);
  res.json({ success: true, data: { providers, policies, claims } });
});

export const createInsuranceClaim = asyncHandler(async (req, res) => {
  const { patientId, providerId, invoiceId, claimedAmount } = req.body;
  const claim = await prisma.insuranceClaim.create({
    data: { claimNo: `CLM-${String(Date.now()).slice(-6)}`, patientId, providerId, invoiceId: invoiceId || null, claimedAmount: Number(claimedAmount), status: 'SUBMITTED' },
  });
  res.status(201).json({ success: true, message: `Claim ${claim.claimNo} submitted.`, data: { claim } });
});

export const updateInsuranceClaim = asyncHandler(async (req, res) => {
  const claim = await prisma.insuranceClaim.update({
    where: { id: req.params.id },
    data: { status: req.body.status, approvedAmount: req.body.approvedAmount ? Number(req.body.approvedAmount) : undefined },
  });
  res.json({ success: true, data: { claim } });
});

// === OPERATION THEATRE ===
export const listOperationTheatres = asyncHandler(async (req, res) => {
  const [theatres, surgeries] = await Promise.all([
    prisma.operationTheatre.findMany({ where: { branch: { hospitalId: req.user.hospitalId } } }),
    prisma.surgery.findMany({ include: { ot: true, patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { scheduledStart: 'asc' } }),
  ]);
  res.json({ success: true, data: { theatres, surgeries } });
});

export const scheduleSurgery = asyncHandler(async (req, res) => {
  const { otId, patientId, procedureName, surgeonName, anaesthetist, scheduledStart, checklistOk } = req.body;
  const start = new Date(scheduledStart);
  const conflict = await prisma.surgery.findFirst({
    where: { otId, status: { in: ['SCHEDULED', 'IN_PROGRESS'] }, scheduledStart: { gte: new Date(start.getTime() - 59 * 60000), lte: new Date(start.getTime() + 59 * 60000) } },
  });
  if (conflict) throw new ApiError(409, 'Operation Theatre already booked during this time window.');
  const surgery = await prisma.surgery.create({ data: { otId, patientId, procedureName, surgeonName, anaesthetist, scheduledStart: start, checklistOk: Boolean(checklistOk) } });
  res.status(201).json({ success: true, message: 'Surgery scheduled cleanly.', data: { surgery } });
});

export const updateSurgeryStatus = asyncHandler(async (req, res) => {
  const { status, checklistOk, postOpNotes } = req.body;
  const s = await prisma.surgery.findUnique({ where: { id: req.params.id } });
  if (!s) throw new ApiError(404, 'Surgery not found.');
  if (status === 'IN_PROGRESS' && !(checklistOk ?? s.checklistOk)) throw new ApiError(400, 'Pre-op WHO checklist verification is mandatory before starting surgery.');
  const updated = await prisma.surgery.update({ where: { id: s.id }, data: { status, checklistOk: checklistOk ?? s.checklistOk, postOpNotes: postOpNotes ?? s.postOpNotes } });
  res.json({ success: true, data: { surgery: updated } });
});

// === INVENTORY & PROCUREMENT ===
export const listInventoryAndProcurement = asyncHandler(async (req, res) => {
  const [items, suppliers, requests, orders, grns] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { branch: { hospitalId: req.user.hospitalId } }, include: { supplier: true }, orderBy: { name: 'asc' } }),
    prisma.supplier.findMany({ where: { hospitalId: req.user.hospitalId } }),
    prisma.purchaseRequest.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.purchaseOrder.findMany({ where: { branch: { hospitalId: req.user.hospitalId } }, include: { supplier: true, grns: true }, orderBy: { createdAt: 'desc' } }),
    prisma.goodsReceipt.findMany({ include: { po: true }, orderBy: { receivedAt: 'desc' } }),
  ]);
  res.json({ success: true, data: { items, suppliers, requests, orders, grns } });
});

export const createInventoryItem = asyncHandler(async (req, res) => {
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  const item = await prisma.inventoryItem.create({
    data: { branchId: branch.id, code: req.body.code.toUpperCase(), name: req.body.name, category: req.body.category, stockQty: Number(req.body.stockQty || 0), reorderLevel: Number(req.body.reorderLevel || 20), unitCost: Number(req.body.unitCost || 100), supplierId: req.body.supplierId || null },
  });
  res.status(201).json({ success: true, data: { item } });
});

export const createPurchaseOrderAndReceive = asyncHandler(async (req, res) => {
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });
  if (req.body.action === 'RECEIVE') {
    const grn = await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.update({ where: { id: req.body.poId }, data: { status: 'RECEIVED' } });
      if (req.body.inventoryItemId) {
        await tx.inventoryItem.update({ where: { id: req.body.inventoryItemId }, data: { stockQty: { increment: Number(req.body.acceptedQty) } } });
      }
      return tx.goodsReceipt.create({ data: { poId: po.id, grnNumber: `GRN-${String(Date.now()).slice(-6)}`, acceptedQty: Number(req.body.acceptedQty), receivedBy: `${req.user.firstName} ${req.user.lastName}` } });
    });
    return res.status(201).json({ success: true, message: `GRN ${grn.grnNumber} recorded & stock increased.`, data: { grn } });
  }
  const po = await prisma.purchaseOrder.create({
    data: { branchId: branch.id, supplierId: req.body.supplierId, poNumber: `PO-${String(Date.now()).slice(-6)}`, itemsSummary: req.body.itemsSummary, totalValue: Number(req.body.totalValue) },
  });
  return res.status(201).json({ success: true, message: `PO ${po.poNumber} issued.`, data: { po } });
});
