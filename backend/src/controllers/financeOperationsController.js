import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { recordAudit } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';
import { sendTransactionalEmail } from '../services/brevoService.js';
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../services/razorpayService.js';

// === BILLING & PAYMENTS ===
export const listInvoices = asyncHandler(async (req, res) => {
  const invoices = await prisma.invoice.findMany({
    where: { branch: { hospitalId: req.user.hospitalId }, ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}) },
    include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true } }, items: true, payments: true, refunds: true },
    orderBy: { issuedAt: 'desc' },
  });
  res.json({
    success: true,
    data: {
      invoices,
      paymentGatewayMode: isRazorpayConfigured() ? 'RAZORPAY' : env.paymentGatewayMode,
      razorpayEnabled: isRazorpayConfigured(),
    },
  });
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
    const updatedInv = await tx.invoice.update({
      where: { id: inv.id },
      data: { paidAmount: newPaid, status: newStatus },
      include: { patient: { select: { email: true, firstName: true, lastName: true, userId: true } } },
    });
    return { payment, invoice: updatedInv };
  });

  await recordAudit({ userId: req.user.id, action: 'PAYMENT_RECORDED', resource: 'Payment', resourceId: result.payment.id });
  if (result.invoice.patient?.email) {
    await sendTransactionalEmail({
      userId: result.invoice.patient.userId || req.user.id,
      toEmail: result.invoice.patient.email,
      toName: `${result.invoice.patient.firstName} ${result.invoice.patient.lastName}`,
      templateKey: 'PAYMENT_RECEIPT',
      params: {
        receiptNo: result.payment.receiptNo,
        amount: payAmt,
        method,
        invoiceNo: result.invoice.invoiceNo,
      },
      resourceType: 'Payment',
      resourceId: result.payment.id,
    });
  }
  emitSyncEvent({ hospitalId: req.user.hospitalId, roles: ['BILLING_OFFICER', 'PATIENT', 'RECEPTIONIST', 'HOSPITAL_ADMIN'], event: 'billing:payment_recorded', payload: { receiptNo: result.payment.receiptNo } });
  res.status(201).json({ success: true, message: `Sandbox receipt ${result.payment.receiptNo} recorded.`, data: result });
});

export const createRazorpayOrderForInvoice = asyncHandler(async (req, res) => {
  const { invoiceId, amount } = req.body;
  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId }, include: { patient: true } });
  if (!inv) throw new ApiError(404, 'Invoice not found.');
  if (req.user.role === 'PATIENT' && req.user.patient?.id !== inv.patientId) {
    throw new ApiError(403, 'Unauthorized invoice access.');
  }
  const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
  const payAmt = amount ? Number(amount) : balance;
  if (payAmt <= 0 || payAmt > balance + 0.01) {
    throw new ApiError(400, `Payment amount must be positive and within balance ₹${balance.toFixed(2)}.`);
  }

  const order = await createRazorpayOrder({
    amountInr: payAmt,
    receiptNo: inv.invoiceNo,
    notes: {
      invoiceId: inv.id,
      invoiceNo: inv.invoiceNo,
      patientId: inv.patientId,
      hospitalId: req.user.hospitalId,
    },
  });

  res.status(201).json({
    success: true,
    message: `Razorpay order ${order.orderId} created.`,
    data: { order, invoiceId: inv.id, invoiceNo: inv.invoiceNo, amountInr: payAmt },
  });
});

async function recordVerifiedRazorpayCapture({
  invoiceId,
  amountInr,
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature = null,
  gatewayPayload = null,
  actorUserId = null,
  hospitalId = null,
}) {
  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(88009)');
    const existingPay = await tx.payment.findUnique({
      where: { razorpayPaymentId },
      include: { invoice: { include: { patient: { select: { email: true, firstName: true, lastName: true, userId: true } } } } },
    });
    if (existingPay) {
      return { duplicate: true, payment: existingPay, invoice: existingPay.invoice };
    }

    const inv = await tx.invoice.findUnique({
      where: { id: invoiceId },
      include: { patient: { select: { email: true, firstName: true, lastName: true, userId: true } } },
    });
    if (!inv) throw new ApiError(404, 'Invoice not found.');

    const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
    const payAmt = Math.min(Number(amountInr), balance || Number(amountInr));
    if (payAmt <= 0) {
      throw new ApiError(409, `Invoice ${inv.invoiceNo} is already settled.`);
    }

    const payment = await tx.payment.create({
      data: {
        invoiceId: inv.id,
        receiptNo: `RZP-${String(Date.now()).slice(-7)}`,
        amount: payAmt,
        method: 'RAZORPAY',
        transactionRef: razorpayPaymentId,
        mode: env.razorpay.keyId.startsWith('rzp_live_') ? 'RAZORPAY_LIVE' : 'RAZORPAY_TEST',
        status: 'CAPTURED',
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        idempotencyKey: `rzp:${razorpayPaymentId}`,
        verifiedAt: new Date(),
        gatewayPayload,
      },
    });

    const newPaid = Number(inv.paidAmount) + payAmt;
    const newStatus = newPaid >= Number(inv.totalAmount) - 0.01 ? 'PAID' : 'PARTIAL';
    const updatedInv = await tx.invoice.update({
      where: { id: inv.id },
      data: { paidAmount: newPaid, status: newStatus },
      include: { patient: { select: { email: true, firstName: true, lastName: true, userId: true } } },
    });

    return { duplicate: false, payment, invoice: updatedInv };
  });

  if (!result.duplicate) {
    await recordAudit({
      userId: actorUserId,
      action: 'RAZORPAY_PAYMENT_VERIFIED',
      resource: 'Payment',
      resourceId: result.payment.id,
      metadata: { razorpayOrderId, razorpayPaymentId },
    });
    if (result.invoice.patient?.email) {
      await sendTransactionalEmail({
        userId: result.invoice.patient.userId || actorUserId,
        toEmail: result.invoice.patient.email,
        toName: `${result.invoice.patient.firstName} ${result.invoice.patient.lastName}`,
        templateKey: 'PAYMENT_RECEIPT',
        params: {
          receiptNo: result.payment.receiptNo,
          amount: Number(result.payment.amount),
          method: 'RAZORPAY',
          invoiceNo: result.invoice.invoiceNo,
        },
        resourceType: 'Payment',
        resourceId: result.payment.id,
      });
    }
    if (hospitalId) {
      emitSyncEvent({
        hospitalId,
        roles: ['BILLING_OFFICER', 'PATIENT', 'RECEPTIONIST', 'HOSPITAL_ADMIN'],
        event: 'billing:payment_recorded',
        payload: { receiptNo: result.payment.receiptNo },
      });
    }
  }
  return result;
}

export const verifyRazorpayPaymentForInvoice = asyncHandler(async (req, res) => {
  const { invoiceId, amountInr, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body;
  const ok = verifyRazorpayPaymentSignature({
    orderId: razorpayOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });
  if (!ok) {
    await recordAudit({
      userId: req.user.id,
      action: 'RAZORPAY_SIGNATURE_REJECTED',
      resource: 'Invoice',
      resourceId: invoiceId,
    });
    throw new ApiError(400, 'Razorpay payment signature verification failed.');
  }

  const inv = await prisma.invoice.findUnique({ where: { id: invoiceId } });
  if (!inv) throw new ApiError(404, 'Invoice not found.');
  if (req.user.role === 'PATIENT' && req.user.patient?.id !== inv.patientId) {
    throw new ApiError(403, 'Unauthorized invoice verification.');
  }

  const result = await recordVerifiedRazorpayCapture({
    invoiceId,
    amountInr: Number(amountInr || Number(inv.totalAmount) - Number(inv.paidAmount)),
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    actorUserId: req.user.id,
    hospitalId: req.user.hospitalId,
  });

  res.status(result.duplicate ? 200 : 201).json({
    success: true,
    message: result.duplicate
      ? `Payment ${result.payment.receiptNo} was already verified.`
      : `Verified Razorpay receipt ${result.payment.receiptNo}.`,
    data: result,
  });
});

export const handleRazorpayWebhook = asyncHandler(async (req, res) => {
  const signatureHeader = req.headers['x-razorpay-signature'];
  const ok = verifyRazorpayWebhookSignature({ rawBody: req.rawBody, signatureHeader });
  if (!ok) {
    await recordAudit({ action: 'RAZORPAY_WEBHOOK_REJECTED', resource: 'Payment' });
    throw new ApiError(401, 'Invalid Razorpay webhook signature.');
  }

  const event = req.body?.event;
  if (event === 'payment.captured') {
    const payEntity = req.body?.payload?.payment?.entity || {};
    const invoiceId = payEntity?.notes?.invoiceId;
    const hospitalId = payEntity?.notes?.hospitalId || null;
    if (invoiceId && payEntity.id && payEntity.order_id) {
      await recordVerifiedRazorpayCapture({
        invoiceId,
        amountInr: Number(payEntity.amount || 0) / 100,
        razorpayOrderId: payEntity.order_id,
        razorpayPaymentId: payEntity.id,
        gatewayPayload: { event, method: payEntity.method || 'razorpay' },
        hospitalId,
      });
    }
  }

  res.json({ success: true, received: true });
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
