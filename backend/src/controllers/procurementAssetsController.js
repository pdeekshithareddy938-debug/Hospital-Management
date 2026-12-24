import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { moneyRound } from './financeController.js';
import { resolveBranch } from './inventoryController.js';

export const listSuppliersFull = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const suppliers = await prisma.supplier.findMany({
    where: { hospitalId },
    include: {
      purchaseOrders: { select: { id: true, poNumber: true, totalValue: true, status: true, createdAt: true } },
      goodsReceipts: { select: { id: true, damagedTotalQty: true, acceptedTotalQty: true } },
      supplierInvoices: { select: { id: true, totalAmount: true, paidAmount: true, status: true } },
    },
    orderBy: { name: 'asc' },
  });

  const formatted = suppliers
    .map((s) => {
      const totalPurchased = s.purchaseOrders.reduce((acc, p) => acc + Number(p.totalValue || 0), 0);
      const outstandingBalance = s.supplierInvoices
        .filter((i) => i.status !== 'CANCELLED')
        .reduce((acc, i) => acc + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0);
      return {
        ...s,
        poCount: s.purchaseOrders.length,
        grnCount: s.goodsReceipts.length,
        totalPurchased: moneyRound(totalPurchased),
        outstandingBalance: moneyRound(outstandingBalance),
      };
    })
    .filter((s) => !q || `${s.code} ${s.name} ${s.category || ''} ${s.contactName || ''}`.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { suppliers: formatted } });
});

export const createOrUpdateSupplierFull = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveBranch(req);
  const isUpdate = Boolean(req.params.id);

  if (req.body.documentRef && !/\.(pdf|png|jpg|jpeg)$/i.test(req.body.documentRef)) {
    throw new ApiError(400, 'Unsupported supplier document format. Allowed: PDF, PNG, JPG.');
  }

  let supplier;
  if (isUpdate) {
    const ex = await prisma.supplier.findUnique({ where: { id: req.params.id } });
    if (!ex || ex.hospitalId !== hospitalId) throw new ApiError(404, 'Supplier not found.');
    supplier = await prisma.supplier.update({
      where: { id: ex.id },
      data: {
        name: req.body.name?.trim() ?? ex.name,
        contactName: req.body.contactName !== undefined ? req.body.contactName : ex.contactName,
        phone: req.body.phone !== undefined ? req.body.phone : ex.phone,
        email: req.body.email !== undefined ? req.body.email : ex.email,
        address: req.body.address !== undefined ? req.body.address : ex.address,
        category: req.body.category !== undefined ? req.body.category : ex.category,
        taxRegNo: req.body.taxRegNo !== undefined ? req.body.taxRegNo : ex.taxRegNo,
        paymentTerms: req.body.paymentTerms !== undefined ? req.body.paymentTerms : ex.paymentTerms,
        bankReference: req.body.bankReference !== undefined ? req.body.bankReference : ex.bankReference,
        notes: req.body.notes !== undefined ? req.body.notes : ex.notes,
        documentRef: req.body.documentRef !== undefined ? req.body.documentRef : ex.documentRef,
        isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : ex.isActive,
      },
    });
  } else {
    const code = (req.body.code || `SUP-${String(Date.now()).slice(-5)}`).trim().toUpperCase();
    const dup = await prisma.supplier.findUnique({ where: { hospitalId_code: { hospitalId, code } } });
    if (dup) throw new ApiError(409, `Supplier code ${code} already exists.`);
    supplier = await prisma.supplier.create({
      data: {
        hospitalId,
        code,
        name: req.body.name.trim(),
        contactName: req.body.contactName || null,
        phone: req.body.phone || null,
        email: req.body.email || null,
        address: req.body.address || null,
        category: req.body.category || 'Medical Supplies',
        taxRegNo: req.body.taxRegNo || null,
        paymentTerms: req.body.paymentTerms || 'Net 30',
        bankReference: req.body.bankReference || null,
        notes: req.body.notes || null,
        documentRef: req.body.documentRef || null,
        isActive: req.body.isActive !== false,
      },
    });
  }

  await recordAuditLog({ userId: req.user.id, action: isUpdate ? 'SUPPLIER_UPDATED' : 'SUPPLIER_CREATED', resource: 'Supplier', resourceId: supplier.id, req });
  res.status(isUpdate ? 200 : 201).json({ success: true, message: isUpdate ? 'Supplier updated.' : `Supplier ${supplier.name} registered.`, data: { supplier } });
});

export const getSupplierProfile = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const supplier = await prisma.supplier.findUnique({
    where: { id: req.params.id },
    include: {
      purchaseOrders: { orderBy: { createdAt: 'desc' }, take: 25 },
      goodsReceipts: { orderBy: { receivedAt: 'desc' }, take: 25 },
      supplierInvoices: { include: { payments: true }, orderBy: { invoiceDate: 'desc' } },
      assets: true,
    },
  });
  if (!supplier || supplier.hospitalId !== hospitalId) throw new ApiError(404, 'Supplier not found.');
  res.status(200).json({ success: true, data: { supplier } });
});

export const listPurchaseRequests = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const requests = await prisma.purchaseRequest.findMany({
    where: { branch: { hospitalId }, ...(req.user.role === 'BRANCH_ADMIN' ? { branchId } : {}), ...(req.query.status ? { status: req.query.status } : {}) },
    include: { supplier: { select: { id: true, name: true, code: true } }, purchaseOrder: { select: { id: true, poNumber: true, status: true } } },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.status(200).json({
    success: true,
    data: { purchaseRequests: requests.map((r) => ({ ...r, totalEstimate: Number(r.totalEstimate) })) },
  });
});

export const createPurchaseRequest = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranch(req);
  const totalEstimate = moneyRound(req.body.items.reduce((s, it) => s + Number(it.quantity) * Number(it.unitCost || 0), 0));
  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const pr = await prisma.purchaseRequest.create({
    data: {
      branchId,
      requestNo: `PR-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
      departmentCode: req.body.departmentCode.trim().toUpperCase(),
      requestedById: req.user.id,
      requestedByName: actor,
      supplierId: req.body.supplierId || null,
      itemsJson: req.body.items,
      totalEstimate,
      requiredDate: req.body.requiredDate ? new Date(req.body.requiredDate) : null,
      priority: req.body.priority || 'ROUTINE',
      reason: req.body.reason,
      status: req.body.submitImmediately === false ? 'DRAFT' : 'SUBMITTED',
    },
  });

  await prisma.notification.create({
    data: {
      role: 'INVENTORY_MANAGER',
      title: `New Purchase Request ${pr.requestNo} (${pr.departmentCode})`,
      message: `${actor} requested ${req.body.items.length} line item(s) est. ₹${totalEstimate}.`,
      severity: pr.priority === 'STAT' ? 'CRITICAL' : 'INFO',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PURCHASE_REQUEST_CREATED', resource: 'PurchaseRequest', resourceId: pr.id, req });
  res.status(201).json({ success: true, message: `Purchase Request ${pr.requestNo} created.`, data: { purchaseRequest: pr } });
});

export const decidePurchaseRequest = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const pr = await prisma.purchaseRequest.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!pr || pr.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Purchase request not found.');

  const { action, rejectionReason, approvalLimit } = req.body;
  if (action === 'REJECT' && !rejectionReason?.trim()) {
    throw new ApiError(400, 'A rejection reason is required.');
  }

  // Separation of duties: prevent self-approval of purchase requests
  if ((action === 'APPROVE' || action === 'REJECT') && pr.requestedById === req.user.id) {
    throw new ApiError(403, 'Policy requires separation of duties: you cannot approve or reject your own purchase request.');
  }

  if (action === 'APPROVE' && approvalLimit && Number(pr.totalEstimate) > Number(approvalLimit) && req.user.role !== 'SUPER_ADMIN') {
    throw new ApiError(403, `Purchase request exceeds manager limit (₹${approvalLimit}). Super Admin approval required.`);
  }

  const nextStatus = action === 'SUBMIT' ? 'SUBMITTED' : action === 'REVIEW' ? 'UNDER_REVIEW' : action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
  const updated = await prisma.purchaseRequest.update({
    where: { id: pr.id },
    data: {
      status: nextStatus,
      reviewedById: action === 'APPROVE' || action === 'REJECT' ? req.user.id : pr.reviewedById,
      reviewedByName: action === 'APPROVE' || action === 'REJECT' ? `${req.user.firstName} ${req.user.lastName}` : pr.reviewedByName,
      rejectionReason: action === 'REJECT' ? rejectionReason : null,
      approvalLimit: approvalLimit || pr.approvalLimit,
      reviewedAt: action === 'APPROVE' || action === 'REJECT' ? new Date() : pr.reviewedAt,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `PURCHASE_REQUEST_${action}`, resource: 'PurchaseRequest', resourceId: pr.id, req });
  res.status(200).json({ success: true, message: `Purchase Request ${pr.requestNo} updated to ${nextStatus}.`, data: { purchaseRequest: updated } });
});

export const listPurchaseOrdersFull = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const pos = await prisma.purchaseOrder.findMany({
    where: { branch: { hospitalId }, ...(req.user.role === 'BRANCH_ADMIN' ? { branchId } : {}) },
    include: {
      supplier: { select: { id: true, code: true, name: true, paymentTerms: true } },
      purchaseRequest: { select: { id: true, requestNo: true, departmentCode: true } },
      goodsReceipts: { orderBy: { receivedAt: 'desc' } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.status(200).json({
    success: true,
    data: {
      purchaseOrders: pos.map((p) => ({
        ...p,
        totalValue: Number(p.totalValue),
        taxPct: Number(p.taxPct),
        taxAmount: Number(p.taxAmount),
      })),
    },
  });
});

export const createPurchaseOrderFull = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranch(req);
  const { purchaseRequestId, supplierId, vendorName, itemsSummary, items, taxPct = 0, totalValue, deliveryNotes, paymentTerms, expectedDate, status } = req.body;

  if (purchaseRequestId) {
    const pr = await prisma.purchaseRequest.findUnique({ where: { id: purchaseRequestId }, include: { purchaseOrder: true } });
    if (!pr) throw new ApiError(404, 'Referenced purchase request not found.');
    if (pr.purchaseOrder) throw new ApiError(409, `Duplicate PO prevented: Purchase Request ${pr.requestNo} already has PO ${pr.purchaseOrder.poNumber}.`);
    if (pr.status !== 'APPROVED') throw new ApiError(400, `Purchase Request ${pr.requestNo} must be APPROVED before generating a Purchase Order.`);
  }

  const supplier = supplierId ? await prisma.supplier.findUnique({ where: { id: supplierId } }) : null;
  const resolvedVendor = vendorName?.trim() || supplier?.name || 'Approved Medical Supplier';
  const subtotal = items?.length
    ? moneyRound(items.reduce((s, it) => s + Number(it.quantity) * Number(it.unitPrice), 0))
    : moneyRound(Number(totalValue || 0));
  const taxAmount = moneyRound((subtotal * Number(taxPct)) / 100);
  const grandTotal = moneyRound(subtotal + taxAmount);

  const po = await prisma.$transaction(async (tx) => {
    const created = await tx.purchaseOrder.create({
      data: {
        branchId,
        supplierId: supplier?.id || null,
        purchaseRequestId: purchaseRequestId || null,
        poNumber: `PO-INV-${String(Date.now()).slice(-6)}`,
        vendorName: resolvedVendor,
        itemsSummary: itemsSummary.trim(),
        itemsJson: items || [],
        taxPct: Number(taxPct),
        taxAmount,
        totalValue: grandTotal,
        deliveryNotes: deliveryNotes || null,
        paymentTerms: paymentTerms || supplier?.paymentTerms || 'Net 30',
        expectedDate: expectedDate ? new Date(expectedDate) : null,
        status: status || 'PENDING_APPROVAL',
      },
    });
    if (purchaseRequestId) {
      await tx.purchaseRequest.update({ where: { id: purchaseRequestId }, data: { status: 'CONVERTED_TO_PO' } });
    }
    return created;
  });

  await recordAuditLog({ userId: req.user.id, action: 'PURCHASE_ORDER_CREATED', resource: 'PurchaseOrder', resourceId: po.id, req });
  res.status(201).json({ success: true, message: `Purchase Order ${po.poNumber} generated (Total: ₹${grandTotal}).`, data: { purchaseOrder: po } });
});

export const updatePurchaseOrderStatusFull = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!po || po.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Purchase order not found.');

  const isApprove = req.body.status === 'APPROVED';
  const updated = await prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      status: req.body.status,
      approvedBy: isApprove ? `${req.user.firstName} ${req.user.lastName}` : po.approvedBy,
      approvedAt: isApprove ? new Date() : po.approvedAt,
      deliveryNotes: req.body.notes ? `${po.deliveryNotes ? `${po.deliveryNotes} | ` : ''}${req.body.notes}` : po.deliveryNotes,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `PURCHASE_ORDER_${req.body.status}`, resource: 'PurchaseOrder', resourceId: po.id, req });
  res.status(200).json({ success: true, message: `PO ${po.poNumber} updated to ${req.body.status}.`, data: { purchaseOrder: updated } });
});

export const listGoodsReceipts = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const grns = await prisma.goodsReceiptNote.findMany({
    where: { branch: { hospitalId } },
    include: { purchaseOrder: { select: { poNumber: true, vendorName: true } }, supplier: { select: { name: true, code: true } } },
    orderBy: { receivedAt: 'desc' },
    take: 80,
  });
  res.status(200).json({ success: true, data: { grns: grns.map((g) => ({ ...g, totalValue: Number(g.totalValue) })) } });
});

export const createGoodsReceiptNote = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const { purchaseOrderId, idempotencyKey, documentRef, notes, items } = req.body;

  if (idempotencyKey) {
    const dup = await prisma.goodsReceiptNote.findUnique({ where: { idempotencyKey } });
    if (dup) throw new ApiError(409, `Duplicate GRN receipt prevented: ${dup.grnNumber} already processed.`);
  }
  if (documentRef && !/\.(pdf|png|jpg|jpeg)$/i.test(documentRef)) {
    throw new ApiError(400, 'Unsupported delivery document format. Allowed: PDF, PNG, JPG.');
  }

  const po = await prisma.purchaseOrder.findUnique({ where: { id: purchaseOrderId }, include: { branch: true } });
  if (!po || po.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Purchase order not found.');
  if (['CANCELLED', 'CLOSED'].includes(po.status)) throw new ApiError(400, `Cannot receive goods against ${po.status} PO.`);

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(75402)');
    let acceptedTotal = 0;
    let damagedTotal = 0;
    let missingTotal = 0;
    let totalVal = 0;

    for (const line of items) {
      acceptedTotal += line.acceptedQty;
      damagedTotal += line.damagedQty;
      missingTotal += line.missingQty;
      totalVal += line.acceptedQty * Number(line.unitCost || 0);
      const batchNo = line.batchNumber.trim().toUpperCase();

      // Only add ACCEPTED quantities to usable Inventory/Pharmacy stock
      if (line.acceptedQty > 0) {
        if (line.inventoryItemId) {
          const existingBatch = await tx.inventoryBatch.findUnique({
            where: { inventoryItemId_batchNumber: { inventoryItemId: line.inventoryItemId, batchNumber: batchNo } },
          });
          const batchRec = existingBatch
            ? await tx.inventoryBatch.update({
                where: { id: existingBatch.id },
                data: { availableQty: { increment: line.acceptedQty }, receivedQty: { increment: line.acceptedQty } },
              })
            : await tx.inventoryBatch.create({
                data: {
                  inventoryItemId: line.inventoryItemId,
                  supplierId: po.supplierId,
                  batchNumber: batchNo,
                  mfgDate: line.mfgDate ? new Date(line.mfgDate) : null,
                  expiryDate: line.expiryDate ? new Date(line.expiryDate) : null,
                  receivedQty: line.acceptedQty,
                  availableQty: line.acceptedQty,
                  unitCost: line.unitCost || 0,
                  storageLocation: line.storageLocation || 'Central Medical Store',
                  status: 'ACTIVE',
                },
              });
          await tx.inventoryItem.update({
            where: { id: line.inventoryItemId },
            data: { stockQty: { increment: line.acceptedQty } },
          });
          await tx.stockMovement.create({
            data: {
              inventoryItemId: line.inventoryItemId,
              batchId: batchRec.id,
              movementType: 'IN',
              quantity: line.acceptedQty,
              referenceNo: `GRN-${po.poNumber}`,
              toLocation: line.storageLocation || 'Central Medical Store',
              performedBy: actor,
              reason: `GRN accepted stock from ${po.poNumber}`,
            },
          });
        }
        if (line.medicineId) {
          const exMedBatch = await tx.pharmacyBatch.findUnique({
            where: { medicineId_batchNumber: { medicineId: line.medicineId, batchNumber: batchNo } },
          });
          if (exMedBatch) {
            await tx.pharmacyBatch.update({ where: { id: exMedBatch.id }, data: { quantity: { increment: line.acceptedQty } } });
          } else {
            await tx.pharmacyBatch.create({
              data: {
                medicineId: line.medicineId,
                supplierId: po.supplierId,
                batchNumber: batchNo,
                expiryDate: line.expiryDate ? new Date(line.expiryDate) : new Date(Date.now() + 365 * 86400000),
                quantity: line.acceptedQty,
              },
            });
          }
        }
      }
    }

    const grn = await tx.goodsReceiptNote.create({
      data: {
        branchId,
        grnNumber: `GRN-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`,
        purchaseOrderId: po.id,
        supplierId: po.supplierId,
        idempotencyKey: idempotencyKey || null,
        itemsJson: items,
        acceptedTotalQty: acceptedTotal,
        damagedTotalQty: damagedTotal,
        missingTotalQty: missingTotal,
        totalValue: moneyRound(totalVal),
        documentRef: documentRef || null,
        receivedBy: actor,
        notes: notes || null,
      },
    });

    const nextPoStatus = damagedTotal > 0 || missingTotal > 0 ? 'PARTIALLY_RECEIVED' : 'RECEIVED';
    const updPo = await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: nextPoStatus } });
    if (po.purchaseRequestId && nextPoStatus === 'RECEIVED') {
      await tx.purchaseRequest.update({ where: { id: po.purchaseRequestId }, data: { status: 'COMPLETED' } });
    }
    return { grn, purchaseOrder: updPo };
  });

  await recordAuditLog({ userId: req.user.id, action: 'GRN_RECORDED', resource: 'GoodsReceiptNote', resourceId: result.grn.id, req });
  res.status(201).json({ success: true, message: `GRN ${result.grn.grnNumber} posted (${result.grn.acceptedTotalQty} usable units added).`, data: result });
});

export const listSupplierInvoices = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const invoices = await prisma.supplierInvoice.findMany({
    where: { branch: { hospitalId } },
    include: { supplier: { select: { name: true, code: true } }, purchaseOrder: { select: { poNumber: true } }, grn: { select: { grnNumber: true } }, payments: true },
    orderBy: { invoiceDate: 'desc' },
  });
  res.status(200).json({
    success: true,
    data: {
      invoices: invoices.map((i) => ({ ...i, totalAmount: Number(i.totalAmount), paidAmount: Number(i.paidAmount), taxAmount: Number(i.taxAmount) })),
    },
  });
});

export const createSupplierInvoice = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const supplier = await prisma.supplier.findUnique({ where: { id: req.body.supplierId } });
  if (!supplier || supplier.hospitalId !== hospitalId) throw new ApiError(404, 'Supplier not found.');

  const invNo = req.body.invoiceNo.trim().toUpperCase();
  const dup = await prisma.supplierInvoice.findUnique({ where: { branchId_supplierId_invoiceNo: { branchId, supplierId: supplier.id, invoiceNo: invNo } } });
  if (dup) throw new ApiError(409, `Duplicate supplier invoice ${invNo} already logged for ${supplier.name}.`);

  const invoice = await prisma.supplierInvoice.create({
    data: {
      branchId,
      invoiceNo: invNo,
      supplierId: supplier.id,
      purchaseOrderId: req.body.purchaseOrderId || null,
      grnId: req.body.grnId || null,
      invoiceDate: req.body.invoiceDate ? new Date(req.body.invoiceDate) : new Date(),
      dueDate: req.body.dueDate ? new Date(req.body.dueDate) : null,
      taxAmount: moneyRound(req.body.taxAmount),
      totalAmount: moneyRound(req.body.totalAmount),
      paidAmount: 0,
      status: 'PENDING',
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'SUPPLIER_INVOICE_CREATED', resource: 'SupplierInvoice', resourceId: invoice.id, req });
  res.status(201).json({ success: true, message: `Supplier invoice ${invNo} logged.`, data: { invoice } });
});

export const recordSupplierPayment = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const inv = await prisma.supplierInvoice.findUnique({ where: { id: req.params.id }, include: { branch: true, supplier: true } });
  if (!inv || inv.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Supplier invoice not found.');

  const payAmt = moneyRound(req.body.amount);
  const remaining = moneyRound(Number(inv.totalAmount) - Number(inv.paidAmount));
  if (payAmt > remaining) throw new ApiError(400, `Payment (₹${payAmt}) exceeds pending balance (₹${remaining}).`);

  const refDup = await prisma.supplierPayment.findUnique({ where: { referenceNo: req.body.referenceNo.trim() } });
  if (refDup) throw new ApiError(409, `Payment reference ${req.body.referenceNo} was already recorded.`);

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.supplierPayment.create({
      data: {
        supplierInvoiceId: inv.id,
        amount: payAmt,
        paymentMethod: req.body.paymentMethod,
        referenceNo: req.body.referenceNo.trim(),
        verifiedBy: actor,
        notes: req.body.notes || null,
      },
    });
    const newPaid = moneyRound(Number(inv.paidAmount) + payAmt);
    const nextStatus = newPaid >= Number(inv.totalAmount) ? 'PAID' : 'PARTIALLY_PAID';
    const updInv = await tx.supplierInvoice.update({ where: { id: inv.id }, data: { paidAmount: newPaid, status: nextStatus } });

    // Record procurement expense cleanly in hospital Expense ledger
    await tx.expense.create({
      data: {
        branchId,
        category: 'Medical supplies',
        description: `Supplier payment ${inv.invoiceNo} (${inv.supplier.name}) · Ref ${payment.referenceNo}`,
        amount: payAmt,
        recordedBy: actor,
      },
    });

    return { payment, invoice: updInv };
  });

  await recordAuditLog({ userId: req.user.id, action: 'SUPPLIER_PAYMENT_RECORDED', resource: 'SupplierInvoice', resourceId: inv.id, req });
  res.status(201).json({ success: true, message: `Payment ₹${payAmt} recorded & synced with Finance Expenses.`, data: result });
});

export const listAssets = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const assets = await prisma.assetEquipment.findMany({
    where: { branch: { hospitalId }, ...(req.query.department ? { assignedDepartment: req.query.department.toUpperCase() } : {}) },
    include: { supplier: { select: { name: true, code: true } }, maintenanceLogs: { orderBy: { performedAt: 'desc' }, take: 5 } },
    orderBy: { name: 'asc' },
  });
  res.status(200).json({ success: true, data: { assets: assets.map((a) => ({ ...a, purchaseCost: Number(a.purchaseCost) })) } });
});

export const createAsset = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranch(req);
  const code = req.body.assetCode.trim().toUpperCase();
  const serial = req.body.serialNumber.trim().toUpperCase();
  const dup = await prisma.assetEquipment.findFirst({ where: { OR: [{ assetCode: code }, { serialNumber: serial }] } });
  if (dup) throw new ApiError(409, 'Asset code or serial number already registered.');

  const asset = await prisma.assetEquipment.create({
    data: {
      branchId,
      assetCode: code,
      name: req.body.name.trim(),
      category: req.body.category.trim(),
      manufacturer: req.body.manufacturer || null,
      model: req.body.model || null,
      serialNumber: serial,
      purchaseDate: req.body.purchaseDate ? new Date(req.body.purchaseDate) : null,
      purchaseCost: req.body.purchaseCost || 0,
      warrantyUntil: req.body.warrantyUntil ? new Date(req.body.warrantyUntil) : null,
      supplierId: req.body.supplierId || null,
      assignedDepartment: req.body.assignedDepartment.toUpperCase(),
      location: req.body.location,
      condition: req.body.condition || 'GOOD',
      nextMaintenanceAt: req.body.nextMaintenanceAt ? new Date(req.body.nextMaintenanceAt) : null,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'ASSET_CREATED', resource: 'AssetEquipment', resourceId: asset.id, req });
  res.status(201).json({ success: true, message: `Equipment ${asset.name} (${code}) registered.`, data: { asset } });
});

export const performAssetAction = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const asset = await prisma.assetEquipment.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!asset || asset.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Equipment asset not found.');

  const { action, assignedDepartment, location, condition, maintenanceType, cost, notes, nextScheduledAt } = req.body;
  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const nextStatus = action === 'RETIRE' ? 'RETIRED' : action === 'MAINTENANCE' ? 'UNDER_MAINTENANCE' : 'OPERATIONAL';

  const updated = await prisma.$transaction(async (tx) => {
    const upd = await tx.assetEquipment.update({
      where: { id: asset.id },
      data: {
        assignedDepartment: assignedDepartment ? assignedDepartment.toUpperCase() : asset.assignedDepartment,
        location: location || asset.location,
        condition: action === 'RETIRE' ? 'RETIRED' : condition || asset.condition,
        status: nextStatus,
        nextMaintenanceAt: nextScheduledAt ? new Date(nextScheduledAt) : asset.nextMaintenanceAt,
      },
    });
    await tx.assetMaintenanceLog.create({
      data: {
        assetId: asset.id,
        maintenanceType: maintenanceType || (action === 'RETIRE' ? 'RETIREMENT' : action === 'TRANSFER' || action === 'ASSIGN' ? 'TRANSFER' : 'PREVENTIVE'),
        performedBy: actor,
        cost: Number(cost || 0),
        notes,
        nextScheduledAt: nextScheduledAt ? new Date(nextScheduledAt) : null,
      },
    });
    return upd;
  });

  await recordAuditLog({ userId: req.user.id, action: `ASSET_${action}`, resource: 'AssetEquipment', resourceId: asset.id, req });
  res.status(200).json({ success: true, message: `Asset ${asset.assetCode} updated (${action}).`, data: { asset: updated } });
});

export const getInventoryReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = String(req.params.reportType || 'current-stock');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();

  const [items, batches, movements, deptStocks, prs, pos, grns, suppliers, invoices, assets] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { branch: { hospitalId } }, orderBy: { name: 'asc' } }),
    prisma.inventoryBatch.findMany({ where: { inventoryItem: { branch: { hospitalId } } }, include: { inventoryItem: true } }),
    prisma.stockMovement.findMany({ where: { inventoryItem: { branch: { hospitalId } }, movedAt: { gte: from, lte: to } }, include: { inventoryItem: true }, orderBy: { movedAt: 'desc' } }),
    prisma.departmentStock.findMany({ where: { branch: { hospitalId } }, include: { inventoryItem: true } }),
    prisma.purchaseRequest.findMany({ where: { branch: { hospitalId }, createdAt: { gte: from, lte: to } }, orderBy: { createdAt: 'desc' } }),
    prisma.purchaseOrder.findMany({ where: { branch: { hospitalId }, createdAt: { gte: from, lte: to } }, include: { supplier: true }, orderBy: { createdAt: 'desc' } }),
    prisma.goodsReceiptNote.findMany({ where: { branch: { hospitalId }, receivedAt: { gte: from, lte: to } }, include: { purchaseOrder: true }, orderBy: { receivedAt: 'desc' } }),
    prisma.supplier.findMany({ where: { hospitalId }, include: { purchaseOrders: true, supplierInvoices: true, goodsReceipts: true } }),
    prisma.supplierInvoice.findMany({ where: { branch: { hospitalId }, invoiceDate: { gte: from, lte: to } }, include: { supplier: true } }),
    prisma.assetEquipment.findMany({ where: { branch: { hospitalId } }, include: { maintenanceLogs: true } }),
  ]);

  let columns = [];
  let rows = [];
  const now = new Date();

  if (reportType === 'current-stock') {
    columns = ['Item Code', 'Name', 'Category', 'Dept', 'Qty', 'Reorder', 'Unit Cost', 'Value'];
    rows = items.map((i) => [i.itemCode, i.name, i.category, i.departmentCode || '-', i.stockQty, i.reorderLevel, Number(i.unitCost), moneyRound(i.stockQty * Number(i.unitCost))]);
  } else if (reportType === 'low-stock') {
    columns = ['Item Code', 'Name', 'Category', 'Stock Qty', 'Reorder Level', 'Location'];
    rows = items.filter((i) => i.stockQty > 0 && i.stockQty <= i.reorderLevel).map((i) => [i.itemCode, i.name, i.category, i.stockQty, i.reorderLevel, i.storageLocation]);
  } else if (reportType === 'out-of-stock') {
    columns = ['Item Code', 'Name', 'Category', 'Reorder Level', 'Location'];
    rows = items.filter((i) => i.stockQty <= 0).map((i) => [i.itemCode, i.name, i.category, i.reorderLevel, i.storageLocation]);
  } else if (reportType === 'expiry') {
    const soon = new Date(now.getTime() + 60 * 86400000);
    columns = ['Item', 'Batch #', 'Available Qty', 'Expiry Date', 'Status'];
    rows = batches.filter((b) => b.expiryDate && new Date(b.expiryDate) <= soon).map((b) => [b.inventoryItem?.name, b.batchNumber, b.availableQty, b.expiryDate.toISOString().slice(0, 10), b.status]);
  } else if (reportType === 'stock-movements') {
    columns = ['Date', 'Item', 'Type', 'Qty', 'From', 'To', 'By', 'Reason'];
    rows = movements.map((m) => [m.movedAt.toISOString().slice(0, 16), m.inventoryItem?.name, m.movementType, m.quantity, m.fromLocation || '-', m.toLocation || '-', m.performedBy, m.reason || m.notes || '-']);
  } else if (reportType === 'department-stock') {
    columns = ['Department', 'Item Code', 'Item Name', 'Category', 'Qty', 'Estimated Value'];
    rows = deptStocks.map((d) => [d.departmentCode, d.inventoryItem?.itemCode, d.inventoryItem?.name, d.inventoryItem?.category, d.quantity, moneyRound(d.quantity * Number(d.inventoryItem?.unitCost || 0))]);
  } else if (reportType === 'purchase-requests') {
    columns = ['Request #', 'Dept', 'Requested By', 'Priority', 'Estimate', 'Status', 'Reviewer'];
    rows = prs.map((r) => [r.requestNo, r.departmentCode, r.requestedByName, r.priority, Number(r.totalEstimate), r.status, r.reviewedByName || 'Pending']);
  } else if (reportType === 'purchase-orders') {
    columns = ['PO #', 'Vendor', 'Summary', 'Total Value', 'Status', 'Date'];
    rows = pos.map((p) => [p.poNumber, p.vendorName, p.itemsSummary, Number(p.totalValue), p.status, p.createdAt.toISOString().slice(0, 10)]);
  } else if (reportType === 'grn') {
    columns = ['GRN #', 'PO #', 'Accepted Qty', 'Damaged Qty', 'Missing Qty', 'Value', 'Received By'];
    rows = grns.map((g) => [g.grnNumber, g.purchaseOrder?.poNumber || '-', g.acceptedTotalQty, g.damagedTotalQty, g.missingTotalQty, Number(g.totalValue), g.receivedBy]);
  } else if (reportType === 'supplier-performance') {
    columns = ['Code', 'Supplier', 'POs', 'GRNs', 'Damaged Units', 'Pending Payables'];
    rows = suppliers.map((s) => [
      s.code,
      s.name,
      s.purchaseOrders.length,
      s.goodsReceipts.length,
      s.goodsReceipts.reduce((sum, g) => sum + g.damagedTotalQty, 0),
      moneyRound(s.supplierInvoices.reduce((sum, i) => sum + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0)),
    ]);
  } else if (reportType === 'purchase-expenditure') {
    columns = ['Invoice #', 'Supplier', 'Total Amount', 'Paid Amount', 'Balance', 'Status'];
    rows = invoices.map((i) => [i.invoiceNo, i.supplier?.name, Number(i.totalAmount), Number(i.paidAmount), moneyRound(Number(i.totalAmount) - Number(i.paidAmount)), i.status]);
  } else if (reportType === 'inventory-valuation') {
    columns = ['Category', 'Items Count', 'Total Units', 'Total Valuation'];
    const map = new Map();
    for (const it of items) {
      const cur = map.get(it.category) || { c: 0, q: 0, v: 0 };
      cur.c += 1;
      cur.q += it.stockQty;
      cur.v += it.stockQty * Number(it.unitCost);
      map.set(it.category, cur);
    }
    rows = Array.from(map.entries()).map(([cat, st]) => [cat, st.c, st.q, moneyRound(st.v)]);
  } else if (reportType === 'stock-consumption') {
    columns = ['Date', 'Department', 'Item', 'Qty Consumed', 'By', 'Reason'];
    rows = movements.filter((m) => ['CONSUMPTION', 'OUT'].includes(m.movementType)).map((m) => [m.movedAt.toISOString().slice(0, 16), m.departmentCode || m.toLocation || '-', m.inventoryItem?.name, m.quantity, m.performedBy, m.reason || '-']);
  } else if (reportType === 'damaged-disposed') {
    columns = ['Date', 'Item', 'Type', 'Qty', 'By', 'Reason'];
    rows = movements.filter((m) => ['DAMAGED', 'EXPIRED', 'DISPOSAL', 'RETURN'].includes(m.movementType)).map((m) => [m.movedAt.toISOString().slice(0, 16), m.inventoryItem?.name, m.movementType, m.quantity, m.performedBy, m.reason || '-']);
  } else if (reportType === 'equipment-maintenance') {
    columns = ['Asset Code', 'Equipment', 'Dept', 'Condition', 'Status', 'Logs Count', 'Next Maintenance'];
    rows = assets.map((a) => [a.assetCode, a.name, a.assignedDepartment, a.condition, a.status, a.maintenanceLogs.length, a.nextMaintenanceAt ? a.nextMaintenanceAt.toISOString().slice(0, 10) : '-']);
  } else {
    throw new ApiError(400, `Unsupported inventory report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, columns, rows, generatedAt: new Date().toISOString() } });
});
