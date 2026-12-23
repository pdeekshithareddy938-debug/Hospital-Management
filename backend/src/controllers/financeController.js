import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { emitHospitalEvent } from '../config/socket.js';

export const listInvoices = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const invoices = await prisma.invoice.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
      ...(req.user.role === 'PATIENT' ? { patient: { userId: req.user.id } } : {}),
    },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      payments: { orderBy: { paidAt: 'desc' } },
    },
    orderBy: { issuedAt: 'desc' },
    take: 80,
  });

  res.status(200).json({ success: true, data: { invoices } });
});

export const createInvoice = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const lineItems = req.body.lineItems || [];
  const subtotal = lineItems.reduce(
    (sum, item) => sum + Number(item.amount || 0) * Number(item.qty || 1),
    0
  );
  const discountAmount = Math.max(0, Number(req.body.discountAmount || 0));
  if (discountAmount > 0 && !['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'ACCOUNTANT'].includes(req.user.role)) {
    throw new ApiError(403, 'Discount authorization is restricted to Administrators or Accountants.');
  }

  const taxPct = Math.max(0, Number(req.body.taxPct || 0));
  const taxable = Math.max(0, subtotal - discountAmount);
  const taxAmount = Number(((taxable * taxPct) / 100).toFixed(2));
  const computedTotal = Number((taxable + taxAmount).toFixed(2));

  const invoice = await prisma.$transaction(async (tx) => {
    const created = await tx.invoice.create({
      data: {
        branchId: targetBranch,
        invoiceNo: `INV-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        patientId: req.body.patientId,
        lineItems: {
          category: req.body.category || 'GENERAL',
          items: lineItems,
          subtotal,
          discountAmount,
          taxPct,
          taxAmount,
        },
        totalAmount: computedTotal,
        paidAmount: 0,
        status: 'PENDING',
      },
    });

    if (lineItems.length > 0) {
      await tx.invoiceItem.createMany({
        data: lineItems.map((it) => ({
          invoiceId: created.id,
          category: req.body.category || 'GENERAL',
          description: it.description,
          quantity: Number(it.qty || 1),
          unitPrice: Number(it.amount || 0),
          discount: 0,
          taxRate: taxPct,
          totalPrice: Number(it.amount || 0) * Number(it.qty || 1),
        })),
      });
    }

    return created;
  });

  res.status(201).json({ success: true, message: 'Invoice generated with tax & discount calculation.', data: { invoice } });
});

export const listExpenses = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const expenses = await prisma.expense.findMany({
    where: {
      branch: { hospitalId },
      ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    },
    orderBy: { incurredAt: 'desc' },
    take: 80,
  });
  res.status(200).json({ success: true, data: { expenses } });
});

export const createExpense = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const expense = await prisma.expense.create({
    data: {
      branchId: targetBranch,
      category: req.body.category,
      description: req.body.description,
      amount: Number(req.body.amount),
      recordedBy: `${req.user.firstName} ${req.user.lastName}`,
    },
  });
  res.status(201).json({ success: true, message: 'Expense recorded.', data: { expense } });
});

export const recordPayment = asyncHandler(async (req, res) => {
  const amount = Number(req.body.amount);
  if (amount <= 0) throw new ApiError(400, 'Payment amount must be greater than zero.');

  const result = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: req.body.invoiceId } });
    if (!invoice) throw new ApiError(404, 'Invoice not found.');

    const isRefund = Boolean(req.body.isRefund);
    const nextPaid = isRefund
      ? Math.max(0, Number(invoice.paidAmount) - amount)
      : Number(invoice.paidAmount) + amount;

    const nextStatus = isRefund
      ? 'REFUNDED'
      : nextPaid >= Number(invoice.totalAmount)
      ? 'PAID'
      : 'PARTIALLY_PAID';

    const payment = await tx.payment.create({
      data: {
        invoiceId: invoice.id,
        receiptNo: `RCP-${String(Date.now()).slice(-7)}`,
        amount,
        method: req.body.method || 'CARD',
        isAdvance: Boolean(req.body.isAdvance),
        isRefund,
        recordedBy: `${req.user.firstName} ${req.user.lastName}`,
      },
    });

    const updatedInvoice = await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: nextPaid, status: nextStatus },
    });

    return { payment, invoice: updatedInvoice };
  });

  emitHospitalEvent({
    hospitalId: req.user.hospitalId,
    roles: ['SUPER_ADMIN', 'ACCOUNTANT', 'RECEPTIONIST'],
    event: 'billing:payment_recorded',
    payload: { receiptNo: result.payment.receiptNo, status: result.invoice.status },
  });

  res.status(201).json({ success: true, message: 'Payment recorded.', data: result });
});

export const listClaims = asyncHandler(async (req, res) => {
  const [claims, providers] = await Promise.all([
    prisma.insuranceClaim.findMany({
      where: { patient: { hospitalId: req.user.hospitalId } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        provider: { select: { name: true, tpaCode: true } },
        invoice: { select: { invoiceNo: true, totalAmount: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.insuranceProvider.findMany({ where: { isActive: true } }),
  ]);
  res.status(200).json({ success: true, data: { claims, providers } });
});

export const createClaim = asyncHandler(async (req, res) => {
  const claim = await prisma.insuranceClaim.create({
    data: {
      invoiceId: req.body.invoiceId,
      patientId: req.body.patientId,
      providerId: req.body.providerId,
      policyNumber: req.body.policyNumber,
      claimedAmount: req.body.claimedAmount,
      status: 'PRE_AUTH_REQUESTED',
    },
  });
  res.status(201).json({ success: true, message: 'Insurance claim initiated.', data: { claim } });
});
