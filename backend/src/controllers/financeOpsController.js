import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { moneyRound } from './financeController.js';

async function resolveBranchId(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  if (branchId) return { hospitalId, branchId };
  const main = await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } });
  const anyBranch = main || (await prisma.branch.findFirst({ where: { hospitalId } }));
  return { hospitalId, branchId: anyBranch?.id };
}

export const listProviders = asyncHandler(async (req, res) => {
  const providers = await prisma.insuranceProvider.findMany({ orderBy: { name: 'asc' } });
  res.status(200).json({ success: true, data: { providers } });
});

export const createProvider = asyncHandler(async (req, res) => {
  const provider = await prisma.insuranceProvider.create({
    data: { name: req.body.name, tpaCode: req.body.tpaCode.toUpperCase(), phone: req.body.phone || null, isActive: true },
  });
  await recordAuditLog({ userId: req.user.id, action: 'INSURANCE_PROVIDER_REGISTERED', resource: 'InsuranceProvider', resourceId: provider.id, req });
  res.status(201).json({ success: true, message: 'Insurance provider registered.', data: { provider } });
});

export const listPatientPolicies = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const policies = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: 'insurance-policies' },
    orderBy: { createdAt: 'desc' },
  });
  const mapped = policies
    .map((p) => ({ id: p.id, policyNumber: p.referenceNo, title: p.title, status: p.status, createdAt: p.createdAt, ...(p.detailsJson || {}) }))
    .filter((p) => (req.user.role === 'PATIENT' ? p.userId === req.user.id : true));

  res.status(200).json({ success: true, data: { policies: mapped } });
});

export const upsertPatientPolicy = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const patient = await prisma.patient.findUnique({ where: { id: req.body.patientId } });
  const provider = await prisma.insuranceProvider.findUnique({ where: { id: req.body.providerId } });
  if (!patient || patient.hospitalId !== hospitalId) throw new ApiError(404, 'Patient not found.');
  if (!provider) throw new ApiError(404, 'Insurance provider not found.');

  const refNo = req.body.policyNumber.toUpperCase();
  const existing = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo } });
  const details = {
    patientId: patient.id,
    userId: patient.userId || null,
    mrn: patient.mrn,
    patientName: `${patient.firstName} ${patient.lastName}`,
    providerId: provider.id,
    providerName: provider.name,
    tpaCode: provider.tpaCode,
    coverageLimit: moneyRound(req.body.coverageLimit),
    coPayPct: Number(req.body.coPayPct || 0),
    validUntil: req.body.validUntil,
    verified: Boolean(req.body.verified),
  };

  const record = existing
    ? await prisma.departmentRecord.update({ where: { id: existing.id }, data: { status: details.verified ? 'ACTIVE' : 'PENDING', detailsJson: details } })
    : await prisma.departmentRecord.create({
        data: {
          branchId,
          moduleSlug: 'insurance-policies',
          referenceNo: refNo,
          title: `${provider.name} — ${patient.firstName} ${patient.lastName}`,
          category: 'PATIENT_POLICY',
          status: details.verified ? 'ACTIVE' : 'PENDING',
          createdBy: `${req.user.firstName} ${req.user.lastName}`,
          detailsJson: details,
        },
      });

  await recordAuditLog({ userId: req.user.id, action: 'PATIENT_POLICY_UPDATED', resource: 'DepartmentRecord', resourceId: record.id, req });
  res.status(200).json({ success: true, message: 'Patient insurance policy saved.', data: { policy: { id: record.id, policyNumber: record.referenceNo, ...details } } });
});

export const listClaims = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [claims, providers, claimMeta] = await Promise.all([
    prisma.insuranceClaim.findMany({
      where: {
        patient: { hospitalId },
        ...(req.user.role === 'PATIENT' || req.user.role === 'AUTHORIZED_PATIENT_ATTENDANT'
          ? { patient: { userId: req.user.id } }
          : {}),
      },
      include: {
        patient: { select: { id: true, mrn: true, firstName: true, lastName: true } },
        provider: { select: { id: true, name: true, tpaCode: true } },
        invoice: { select: { id: true, invoiceNo: true, totalAmount: true, paidAmount: true, status: true } },
      },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.insuranceProvider.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'billing-claim-details' },
    }),
  ]);

  const metaMap = new Map(claimMeta.map((m) => [m.referenceNo, m.detailsJson || {}]));
  const enrichedClaims = claims.map((c) => {
    const meta = metaMap.get(`CLM-${c.id}`) || {};
    return {
      ...c,
      claimedAmount: Number(c.claimedAmount),
      settledAmount: Number(c.settledAmount),
      approvedAmount: meta.approvedAmount ?? Number(c.settledAmount),
      rejectedAmount: meta.rejectedAmount ?? 0,
      rejectionReason: meta.rejectionReason || '',
      displayStatus: meta.displayStatus || c.status,
      history: meta.history || [],
    };
  });

  res.status(200).json({ success: true, data: { claims: enrichedClaims, providers } });
});

export const createClaim = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const [invoice, patient, provider] = await Promise.all([
    prisma.invoice.findUnique({ where: { id: req.body.invoiceId } }),
    prisma.patient.findUnique({ where: { id: req.body.patientId } }),
    prisma.insuranceProvider.findUnique({ where: { id: req.body.providerId } }),
  ]);
  if (!invoice || !patient || patient.hospitalId !== hospitalId || invoice.patientId !== patient.id) {
    throw new ApiError(404, 'Matching invoice and patient not found.');
  }
  if (!provider) throw new ApiError(404, 'Insurance provider not found.');

  // Verify coverage policy if registered
  const policyRec = await prisma.departmentRecord.findUnique({ where: { referenceNo: req.body.policyNumber.toUpperCase() } });
  if (!req.body.coverageVerified && !policyRec) {
    throw new ApiError(400, 'Insurance coverage must be verified via a registered patient policy or explicit verification check.');
  }

  const claim = await prisma.insuranceClaim.create({
    data: {
      invoiceId: invoice.id,
      patientId: patient.id,
      providerId: provider.id,
      policyNumber: req.body.policyNumber.toUpperCase(),
      claimedAmount: moneyRound(req.body.claimedAmount),
      status: 'SUBMITTED',
    },
    include: {
      patient: { select: { mrn: true, firstName: true, lastName: true } },
      provider: { select: { name: true } },
      invoice: { select: { invoiceNo: true } },
    },
  });

  await prisma.departmentRecord.create({
    data: {
      branchId,
      moduleSlug: 'billing-claim-details',
      referenceNo: `CLM-${claim.id}`,
      title: `Claim ${claim.policyNumber}`,
      category: 'INSURANCE_CLAIM',
      status: 'SUBMITTED',
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
      detailsJson: {
        displayStatus: 'SUBMITTED',
        approvedAmount: 0,
        rejectedAmount: 0,
        rejectionReason: '',
        history: [{ status: 'SUBMITTED', by: `${req.user.firstName} ${req.user.lastName}`, at: new Date().toISOString() }],
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'INSURANCE_CLAIM_SUBMITTED', resource: 'InsuranceClaim', resourceId: claim.id, req });
  res.status(201).json({ success: true, message: 'Insurance claim submitted with verified policy.', data: { claim } });
});

export const updateClaimStatus = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const existing = await prisma.insuranceClaim.findUnique({
    where: { id: req.params.id },
    include: { patient: true, invoice: true },
  });
  if (!existing || existing.patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Insurance claim not found.');
  }

  const displayStatus = req.body.status;
  const prismaStatusMap = {
    DRAFT: 'PRE_AUTH_REQUESTED',
    PRE_AUTH_REQUESTED: 'PRE_AUTH_REQUESTED',
    PRE_AUTH_APPROVED: 'PRE_AUTH_APPROVED',
    SUBMITTED: 'SUBMITTED',
    UNDER_REVIEW: 'UNDER_REVIEW',
    APPROVED: 'PRE_AUTH_APPROVED',
    PARTIALLY_APPROVED: 'PRE_AUTH_APPROVED',
    REJECTED: 'REJECTED',
    SETTLED: 'SETTLED',
  };
  const nextPrismaStatus = prismaStatusMap[displayStatus] || 'UNDER_REVIEW';
  const approvedAmount = req.body.approvedAmount !== undefined ? moneyRound(req.body.approvedAmount) : Number(existing.claimedAmount);
  const rejectedAmount = req.body.rejectedAmount !== undefined ? moneyRound(req.body.rejectedAmount) : Math.max(0, Number(existing.claimedAmount) - approvedAmount);

  if (displayStatus === 'REJECTED' && !req.body.rejectionReason?.trim()) {
    throw new ApiError(400, 'Rejection reason is required when rejecting an insurance claim.');
  }

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const updated = await prisma.$transaction(async (tx) => {
    const updClaim = await tx.insuranceClaim.update({
      where: { id: existing.id },
      data: {
        status: nextPrismaStatus,
        settledAmount: displayStatus === 'SETTLED' ? approvedAmount : existing.settledAmount,
      },
    });

    const refNo = `CLM-${existing.id}`;
    const metaRec = await tx.departmentRecord.findUnique({ where: { referenceNo: refNo } });
    const prevMeta = metaRec?.detailsJson && typeof metaRec.detailsJson === 'object' ? metaRec.detailsJson : {};
    const nextMeta = {
      displayStatus,
      approvedAmount: displayStatus === 'REJECTED' ? 0 : approvedAmount,
      rejectedAmount: displayStatus === 'REJECTED' ? Number(existing.claimedAmount) : rejectedAmount,
      rejectionReason: req.body.rejectionReason || prevMeta.rejectionReason || '',
      history: [...(Array.isArray(prevMeta.history) ? prevMeta.history : []), { status: displayStatus, approvedAmount, by: actor, at: new Date().toISOString() }],
    };

    if (metaRec) {
      await tx.departmentRecord.update({ where: { id: metaRec.id }, data: { status: displayStatus, detailsJson: nextMeta } });
    } else {
      await tx.departmentRecord.create({
        data: { branchId, moduleSlug: 'billing-claim-details', referenceNo: refNo, title: `Claim ${existing.policyNumber}`, category: 'INSURANCE_CLAIM', status: displayStatus, createdBy: actor, detailsJson: nextMeta },
      });
    }

    // If SETTLED and settlement not already applied to invoice, record INSURANCE payment cleanly
    if (displayStatus === 'SETTLED' && existing.status !== 'SETTLED' && approvedAmount > 0 && existing.invoice) {
      const remaining = moneyRound(Math.max(0, Number(existing.invoice.totalAmount) - Number(existing.invoice.paidAmount)));
      const applyAmt = moneyRound(Math.min(approvedAmount, remaining));
      if (applyAmt > 0) {
        const nextPaid = moneyRound(Number(existing.invoice.paidAmount) + applyAmt);
        const nextInvStatus = nextPaid >= Number(existing.invoice.totalAmount) ? 'PAID' : 'PARTIALLY_PAID';
        await tx.payment.create({
          data: {
            invoiceId: existing.invoiceId,
            receiptNo: `RCP-INS-${String(Date.now()).slice(-7)}`,
            amount: applyAmt,
            method: 'INSURANCE',
            isAdvance: false,
            isRefund: false,
            recordedBy: `${actor} | Ref:TPA-${existing.policyNumber}`,
          },
        });
        await tx.invoice.update({ where: { id: existing.invoiceId }, data: { paidAmount: nextPaid, status: nextInvStatus } });
      }
    }

    return updClaim;
  });

  await recordAuditLog({ userId: req.user.id, action: `INSURANCE_CLAIM_${displayStatus}`, resource: 'InsuranceClaim', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: `Claim status updated to ${displayStatus}.`, data: { claim: updated } });
});

export const listRefunds = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [refundRecords, approvedRefunds] = await Promise.all([
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'billing-refund-requests' },
      orderBy: { createdAt: 'desc' },
      take: 80,
    }),
    prisma.refund.findMany({
      where: { invoice: { branch: { hospitalId } } },
      include: { invoice: { include: { patient: { select: { mrn: true, firstName: true, lastName: true, userId: true } } } }, payment: true },
      orderBy: { refundedAt: 'desc' },
      take: 80,
    }),
  ]);

  const requests = refundRecords
    .map((r) => ({ id: r.id, refundNo: r.referenceNo, title: r.title, status: r.status, createdBy: r.createdBy, createdAt: r.createdAt, ...(r.detailsJson || {}) }))
    .filter((r) => (req.user.role === 'PATIENT' ? r.userId === req.user.id : true));

  const processed = approvedRefunds.filter((rf) => (req.user.role === 'PATIENT' ? rf.invoice?.patient?.userId === req.user.id : true));

  res.status(200).json({ success: true, data: { requests, processed } });
});

export const requestRefund = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const invoice = await prisma.invoice.findUnique({
    where: { id: req.body.invoiceId },
    include: { branch: true, patient: true, refunds: true },
  });
  if (!invoice || invoice.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Invoice not found.');

  const alreadyRefunded = moneyRound(invoice.refunds.reduce((s, r) => s + Number(r.amount), 0));
  const pendingReqRecs = await prisma.departmentRecord.findMany({
    where: { branchId, moduleSlug: 'billing-refund-requests', status: 'PENDING_APPROVAL' },
  });
  const pendingForInv = pendingReqRecs.filter((r) => r.detailsJson?.invoiceId === invoice.id);
  const pendingAmount = moneyRound(pendingForInv.reduce((s, r) => s + Number(r.detailsJson?.amount || 0), 0));

  const reqAmount = moneyRound(req.body.amount);
  const eligible = moneyRound(Number(invoice.paidAmount) - alreadyRefunded - pendingAmount);
  if (reqAmount > eligible + 0.01) {
    throw new ApiError(400, `Refund limit exceeded: requested ${reqAmount}, eligible remaining paid amount is ${Math.max(0, eligible)}.`);
  }

  if (req.body.paymentId) {
    const dupPaymentPending = pendingForInv.find((r) => r.detailsJson?.paymentId === req.body.paymentId);
    if (dupPaymentPending) {
      throw new ApiError(409, 'A pending refund request already exists for this payment transaction.');
    }
  }

  const refNo = `RFD-REQ-${String(Date.now()).slice(-7)}`;
  const rec = await prisma.departmentRecord.create({
    data: {
      branchId,
      moduleSlug: 'billing-refund-requests',
      referenceNo: refNo,
      title: `Refund ${invoice.invoiceNo} — ${invoice.patient.firstName} ${invoice.patient.lastName}`,
      category: 'REFUND_REQUEST',
      status: 'PENDING_APPROVAL',
      priority: 'URGENT',
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
      detailsJson: {
        invoiceId: invoice.id,
        invoiceNo: invoice.invoiceNo,
        paymentId: req.body.paymentId || null,
        patientId: invoice.patientId,
        userId: invoice.patient.userId || null,
        mrn: invoice.patient.mrn,
        patientName: `${invoice.patient.firstName} ${invoice.patient.lastName}`,
        amount: reqAmount,
        reason: req.body.reason,
        method: req.body.method,
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'REFUND_REQUESTED', resource: 'DepartmentRecord', resourceId: rec.id, req });
  res.status(201).json({ success: true, message: `Refund request ${refNo} submitted for approval.`, data: { request: { id: rec.id, refundNo: refNo, status: rec.status, ...(rec.detailsJson || {}) } } });
});

export const decideRefund = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  if (!['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'ACCOUNTANT'].includes(req.user.role)) {
    throw new ApiError(403, 'Refund approval authorization requires Administrator or Accountant privileges.');
  }

  const reqRec = await prisma.departmentRecord.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!reqRec || reqRec.branch.hospitalId !== hospitalId || reqRec.moduleSlug !== 'billing-refund-requests') {
    throw new ApiError(404, 'Refund request not found.');
  }
  if (reqRec.status !== 'PENDING_APPROVAL') {
    throw new ApiError(409, `Refund request is already ${reqRec.status}.`);
  }

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const details = reqRec.detailsJson || {};

  if (req.body.decision === 'REJECT') {
    const rejected = await prisma.departmentRecord.update({
      where: { id: reqRec.id },
      data: {
        status: 'REJECTED',
        detailsJson: { ...details, decisionBy: actor, decisionNotes: req.body.notes || 'Rejected', decidedAt: new Date().toISOString() },
      },
    });
    await recordAuditLog({ userId: req.user.id, action: 'REFUND_REJECTED', resource: 'DepartmentRecord', resourceId: rejected.id, req });
    return res.status(200).json({ success: true, message: 'Refund request rejected.', data: { request: rejected } });
  }

  const outcome = await prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({ where: { id: details.invoiceId }, include: { refunds: true } });
    if (!invoice) throw new ApiError(404, 'Original invoice not found.');
    const alreadyRefunded = moneyRound(invoice.refunds.reduce((s, r) => s + Number(r.amount), 0));
    const eligible = moneyRound(Number(invoice.paidAmount) - alreadyRefunded);
    const amt = moneyRound(details.amount);
    if (amt > eligible + 0.01) {
      throw new ApiError(400, `Refund limit exceeded on approval (${amt} > ${eligible}).`);
    }

    const refundNo = `RFD-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
    const refund = await tx.refund.create({
      data: {
        invoiceId: invoice.id,
        paymentId: details.paymentId || null,
        refundNo,
        amount: amt,
        reason: details.reason || 'Approved Refund',
        approvedBy: actor,
      },
    });

    const netPaid = moneyRound(Math.max(0, Number(invoice.paidAmount) - amt));
    await tx.invoice.update({
      where: { id: invoice.id },
      data: { paidAmount: netPaid, status: netPaid === 0 ? 'REFUNDED' : 'PARTIALLY_PAID' },
    });

    await tx.departmentRecord.update({
      where: { id: reqRec.id },
      data: {
        status: 'APPROVED',
        detailsJson: { ...details, refundReceiptNo: refundNo, decisionBy: actor, decisionNotes: req.body.notes || '', decidedAt: new Date().toISOString() },
      },
    });

    return refund;
  });

  await recordAuditLog({ userId: req.user.id, action: 'REFUND_APPROVED_PROCESSED', resource: 'Refund', resourceId: outcome.id, req });
  res.status(200).json({ success: true, message: `Refund ${outcome.refundNo} approved & receipt generated.`, data: { refund: outcome } });
});

export const listExpenses = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const [expenses, approvals] = await Promise.all([
    prisma.expense.findMany({
      where: { branch: { hospitalId }, ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}) },
      orderBy: { incurredAt: 'desc' },
      take: 100,
    }),
    prisma.departmentRecord.findMany({
      where: { branch: { hospitalId }, moduleSlug: 'billing-expense-meta' },
    }),
  ]);
  const metaMap = new Map(approvals.map((a) => [a.referenceNo, a.detailsJson || {}]));
  const enriched = expenses.map((e) => ({
    ...e,
    amount: Number(e.amount),
    ...(metaMap.get(`EXP-${e.id}`) || { department: 'Administration', method: 'BANK_TRANSFER', approvalStatus: 'PENDING_APPROVAL' }),
  }));
  res.status(200).json({ success: true, data: { expenses: enriched } });
});

export const createExpense = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranchId(req);
  const expense = await prisma.expense.create({
    data: {
      branchId,
      category: req.body.category,
      description: req.body.description,
      amount: moneyRound(req.body.amount),
      recordedBy: `${req.user.firstName} ${req.user.lastName}`,
      ...(req.body.incurredAt ? { incurredAt: new Date(req.body.incurredAt) } : {}),
    },
  });

  await prisma.departmentRecord.create({
    data: {
      branchId,
      moduleSlug: 'billing-expense-meta',
      referenceNo: `EXP-${expense.id}`,
      title: req.body.description,
      category: req.body.category,
      status: 'PENDING_APPROVAL',
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
      detailsJson: {
        department: req.body.department || 'Operations',
        method: req.body.method || 'BANK_TRANSFER',
        supportingDocRef: req.body.supportingDocRef || '',
        approvalStatus: 'PENDING_APPROVAL',
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'EXPENSE_RECORDED', resource: 'Expense', resourceId: expense.id, req });
  res.status(201).json({ success: true, message: 'Hospital expense recorded and queued for approval.', data: { expense } });
});

export const decideExpense = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  if (!['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'ACCOUNTANT'].includes(req.user.role)) {
    throw new ApiError(403, 'Expense approval restricted to Administrators or Accountants.');
  }
  const refNo = `EXP-${req.params.id}`;
  const metaRec = await prisma.departmentRecord.findUnique({ where: { referenceNo: refNo }, include: { branch: true } });
  if (!metaRec || metaRec.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Expense record not found.');

  const updated = await prisma.departmentRecord.update({
    where: { id: metaRec.id },
    data: {
      status: req.body.status,
      detailsJson: {
        ...(metaRec.detailsJson || {}),
        approvalStatus: req.body.status,
        approvedBy: `${req.user.firstName} ${req.user.lastName}`,
        approvalNotes: req.body.notes || '',
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `EXPENSE_${req.body.status}`, resource: 'Expense', resourceId: req.params.id, req });
  res.status(200).json({ success: true, message: `Expense marked ${req.body.status}.`, data: { meta: updated } });
});

export const getTaxDiscountConfig = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const rec = await prisma.departmentRecord.findFirst({ where: { branch: { hospitalId }, moduleSlug: 'billing-tax-config' } });
  const config = rec?.detailsJson || {
    defaultTaxPct: 5,
    gstRegistration: '29AABCM3600F1Z5',
    requireDiscountApproval: true,
    maxStaffDiscountPct: 10,
    exemptCategories: ['Consultation', 'Laboratory', 'Room & Bed'],
  };
  res.status(200).json({ success: true, data: { config } });
});

export const updateTaxDiscountConfig = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranchId(req);
  const existing = await prisma.departmentRecord.findFirst({ where: { branch: { hospitalId }, moduleSlug: 'billing-tax-config' } });
  const rec = existing
    ? await prisma.departmentRecord.update({ where: { id: existing.id }, data: { detailsJson: req.body } })
    : await prisma.departmentRecord.create({
        data: {
          branchId,
          moduleSlug: 'billing-tax-config',
          referenceNo: `TAX-CFG-${hospitalId.slice(0, 8)}`,
          title: 'Hospital Tax & Discount Policy',
          category: 'TAX_POLICY',
          status: 'ACTIVE',
          createdBy: `${req.user.firstName} ${req.user.lastName}`,
          detailsJson: req.body,
        },
      });
  await recordAuditLog({ userId: req.user.id, action: 'TAX_CONFIG_UPDATED', resource: 'DepartmentRecord', resourceId: rec.id, req });
  res.status(200).json({ success: true, message: 'Tax & discount rules saved.', data: { config: req.body } });
});

export const getFinanceReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = String(req.params.reportType || 'daily-revenue');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();
  const dept = String(req.query.department || '').trim().toLowerCase();

  const [invoices, payments, refunds, expenses, claims] = await Promise.all([
    prisma.invoice.findMany({
      where: { branch: { hospitalId }, issuedAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, items: true },
      orderBy: { issuedAt: 'desc' },
    }),
    prisma.payment.findMany({
      where: { invoice: { branch: { hospitalId } }, paidAt: { gte: from, lte: to }, isRefund: false },
      include: { invoice: { include: { patient: { select: { mrn: true, firstName: true, lastName: true } } } } },
      orderBy: { paidAt: 'desc' },
    }),
    prisma.refund.findMany({
      where: { invoice: { branch: { hospitalId } }, refundedAt: { gte: from, lte: to } },
      include: { invoice: { include: { patient: { select: { mrn: true, firstName: true, lastName: true } } } } },
      orderBy: { refundedAt: 'desc' },
    }),
    prisma.expense.findMany({
      where: { branch: { hospitalId }, incurredAt: { gte: from, lte: to } },
      orderBy: { incurredAt: 'desc' },
    }),
    prisma.insuranceClaim.findMany({
      where: { patient: { hospitalId }, createdAt: { gte: from, lte: to } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, provider: { select: { name: true } }, invoice: { select: { invoiceNo: true } } },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  let columns = [];
  let rows = [];
  const filteredInv = dept
    ? invoices.filter((i) => `${i.lineItems?.department || i.lineItems?.category || ''}`.toLowerCase().includes(dept))
    : invoices;

  if (['daily-revenue', 'weekly-revenue', 'monthly-revenue', 'yearly-revenue'].includes(reportType)) {
    columns = ['Period', 'Collections', 'Transactions', 'Avg Ticket'];
    const buckets = new Map();
    for (const p of payments) {
      const d = new Date(p.paidAt);
      const key =
        reportType === 'yearly-revenue'
          ? String(d.getUTCFullYear())
          : reportType === 'monthly-revenue'
            ? d.toISOString().slice(0, 7)
            : d.toISOString().slice(0, 10);
      const cur = buckets.get(key) || { total: 0, count: 0 };
      cur.total = moneyRound(cur.total + Number(p.amount));
      cur.count += 1;
      buckets.set(key, cur);
    }
    rows = Array.from(buckets.entries()).map(([k, v]) => [k, v.total, v.count, moneyRound(v.total / v.count)]);
  } else if (['department-revenue', 'pharmacy-revenue', 'laboratory-revenue', 'radiology-revenue', 'admission-room-revenue', 'doctor-revenue'].includes(reportType)) {
    const catMatch = {
      'pharmacy-revenue': 'PHARMACY',
      'laboratory-revenue': 'LABORATORY',
      'radiology-revenue': 'RADIOLOGY',
      'admission-room-revenue': 'BED|ROOM|ICU|IPD',
      'doctor-revenue': 'OPD|CONSULTATION',
    }[reportType];
    columns = ['Invoice No', 'Date', 'Patient', 'Department / Category', 'Doctor / Provider', 'Billed Total', 'Collected', 'Status'];
    rows = filteredInv
      .filter((i) => {
        if (!catMatch) return true;
        const cat = String(i.lineItems?.category || i.lineItems?.department || '').toUpperCase();
        return new RegExp(catMatch).test(cat);
      })
      .map((i) => [
        i.invoiceNo,
        i.issuedAt.toISOString().slice(0, 10),
        `${i.patient?.mrn} · ${i.patient?.firstName} ${i.patient?.lastName}`,
        i.lineItems?.department || i.lineItems?.category || 'GENERAL',
        i.lineItems?.doctorName || '-',
        Number(i.totalAmount),
        Number(i.paidAmount),
        i.status,
      ]);
  } else if (reportType === 'pending-payments' || reportType === 'outstanding-balances') {
    columns = ['Invoice No', 'Patient', 'Total Amount', 'Paid Amount', 'Outstanding Balance', 'Status'];
    rows = filteredInv
      .filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status))
      .map((i) => [
        i.invoiceNo,
        `${i.patient?.mrn} · ${i.patient?.firstName} ${i.patient?.lastName}`,
        Number(i.totalAmount),
        Number(i.paidAmount),
        moneyRound(Number(i.totalAmount) - Number(i.paidAmount)),
        i.status,
      ]);
  } else if (reportType === 'insurance-claims') {
    columns = ['Invoice', 'Patient', 'Provider', 'Policy No', 'Claimed', 'Settled', 'Status'];
    rows = claims.map((c) => [c.invoice?.invoiceNo, `${c.patient?.mrn} · ${c.patient?.firstName} ${c.patient?.lastName}`, c.provider?.name, c.policyNumber, Number(c.claimedAmount), Number(c.settledAmount), c.status]);
  } else if (reportType === 'refund-reports') {
    columns = ['Refund No', 'Invoice', 'Patient', 'Amount', 'Reason', 'Approved By', 'Date'];
    rows = refunds.map((r) => [r.refundNo, r.invoice?.invoiceNo, `${r.invoice?.patient?.mrn} · ${r.invoice?.patient?.firstName}`, Number(r.amount), r.reason, r.approvedBy, r.refundedAt.toISOString().slice(0, 10)]);
  } else if (reportType === 'expense-reports') {
    columns = ['Category', 'Description', 'Amount', 'Recorded By', 'Date'];
    rows = expenses.map((e) => [e.category, e.description, Number(e.amount), e.recordedBy, e.incurredAt.toISOString().slice(0, 10)]);
  } else if (reportType === 'profit-loss') {
    const grossBilled = moneyRound(invoices.filter((i) => i.status !== 'CANCELLED').reduce((s, i) => s + Number(i.totalAmount), 0));
    const totalCollections = moneyRound(payments.reduce((s, p) => s + Number(p.amount), 0));
    const totalRefunds = moneyRound(refunds.reduce((s, r) => s + Number(r.amount), 0));
    const totalExpenses = moneyRound(expenses.reduce((s, e) => s + Number(e.amount), 0));
    const netCollections = moneyRound(totalCollections - totalRefunds);
    const netSurplus = moneyRound(netCollections - totalExpenses);
    columns = ['Financial Line Item', 'Amount'];
    rows = [
      ['Gross Billed Revenue', grossBilled],
      ['Gross Payment Collections', totalCollections],
      ['Less: Refunds Issued', totalRefunds],
      ['Net Cash Collections', netCollections],
      ['Less: Operational Expenses', totalExpenses],
      ['Net Operating Surplus / (Deficit)', netSurplus],
    ];
  } else {
    throw new ApiError(400, `Unsupported finance report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, columns, rows, generatedAt: new Date().toISOString() } });
});
