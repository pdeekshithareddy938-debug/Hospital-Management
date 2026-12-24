import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { getEnrichedMedicines, resolveBranch } from './pharmacyController.js';

export const adjustPharmacyStock = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const batch = await prisma.pharmacyBatch.findUnique({ where: { id: req.body.batchId }, include: { medicine: { include: { branch: true } } } });
  if (!batch || batch.medicine.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Medicine batch not found.');

  const qty = Number(req.body.quantity);
  const isDeduct = ['STOCK_ISSUED', 'DAMAGED', 'EXPIRED_WRITE_OFF', 'TRANSFER'].includes(req.body.adjustmentType);
  if (isDeduct && batch.quantity < qty) {
    throw new ApiError(409, `Insufficient batch stock (${batch.quantity}) for ${req.body.adjustmentType}.`);
  }

  const refNo = `PADJ-${String(Date.now()).slice(-7)}`;
  const [updatedBatch, logRec] = await prisma.$transaction(async (tx) => {
    const bUpd =
      req.body.adjustmentType === 'QUARANTINE'
        ? batch
        : await tx.pharmacyBatch.update({
            where: { id: batch.id },
            data: { quantity: isDeduct ? { decrement: qty } : { increment: qty } },
          });

    if (req.body.adjustmentType === 'QUARANTINE') {
      const bmRef = `BATCH-${batch.id}`;
      const bmRec = await tx.departmentRecord.findUnique({ where: { referenceNo: bmRef } });
      const det = { ...(bmRec?.detailsJson || {}), status: 'QUARANTINED' };
      if (bmRec) await tx.departmentRecord.update({ where: { id: bmRec.id }, data: { status: 'QUARANTINED', detailsJson: det } });
      else await tx.departmentRecord.create({ data: { branchId, moduleSlug: 'pharmacy-batch-meta', referenceNo: bmRef, title: batch.batchNumber, category: 'BATCH_META', status: 'QUARANTINED', createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: det } });
    }

    const adjRec = await tx.departmentRecord.create({
      data: {
        branchId,
        moduleSlug: 'pharmacy-stock-adjustments',
        referenceNo: refNo,
        title: `${req.body.adjustmentType} — ${batch.medicine.brandName} (${batch.batchNumber})`,
        category: req.body.adjustmentType,
        status: 'COMPLETED',
        createdBy: `${req.user.firstName} ${req.user.lastName}`,
        detailsJson: {
          medicineId: batch.medicineId,
          batchId: batch.id,
          batchNumber: batch.batchNumber,
          medicineName: batch.medicine.brandName,
          adjustmentType: req.body.adjustmentType,
          quantity: qty,
          reason: req.body.reason,
        },
      },
    });
    return [bUpd, adjRec];
  });

  await recordAuditLog({ userId: req.user.id, action: `PHARMACY_${req.body.adjustmentType}`, resource: 'PharmacyBatch', resourceId: batch.id, req, metadata: { qty, reason: req.body.reason } });
  res.status(200).json({ success: true, message: `Stock adjustment (${req.body.adjustmentType}) recorded.`, data: { batch: updatedBatch, adjustment: logRec } });
});

export const listStockAdjustments = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const logs = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: 'pharmacy-stock-adjustments' },
    orderBy: { createdAt: 'desc' },
    take: 80,
  });
  res.status(200).json({ success: true, data: { adjustments: logs.map((l) => ({ id: l.id, referenceNo: l.referenceNo, title: l.title, createdBy: l.createdBy, createdAt: l.createdAt, ...(l.detailsJson || {}) })) } });
});

export const listSuppliers = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const [suppliers, pos, metaRecs] = await Promise.all([
    prisma.supplier.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({ where: { branch: { hospitalId } } }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-supplier-meta' } }),
  ]);
  const metaMap = new Map(metaRecs.map((m) => [m.referenceNo, m.detailsJson || {}]));

  const formatted = suppliers
    .map((s) => {
      const supPos = pos.filter((p) => p.supplierId === s.id || p.vendorName === s.name);
      const totalSpend = supPos.reduce((sum, p) => sum + Number(p.totalValue), 0);
      const meta = metaMap.get(`SUP-${s.id}`) || {};
      return {
        ...s,
        taxRegNo: meta.taxRegNo || '',
        suppliedCategories: meta.suppliedCategories || 'Medicines & Surgical',
        outstandingPayable: Number(meta.outstandingPayable || 0),
        purchaseCount: supPos.length,
        totalPurchaseValue: Number(totalSpend.toFixed(2)),
      };
    })
    .filter((s) => !q || `${s.code} ${s.name} ${s.contactName || ''}`.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { suppliers: formatted } });
});

export const upsertSupplier = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const isUpdate = Boolean(req.params.id);
  const supplier = isUpdate
    ? await prisma.supplier.update({
        where: { id: req.params.id },
        data: {
          name: req.body.name?.trim(),
          contactName: req.body.contactName ?? undefined,
          phone: req.body.phone ?? undefined,
          email: req.body.email ?? undefined,
          address: req.body.address ?? undefined,
          isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : undefined,
        },
      })
    : await prisma.supplier.create({
        data: {
          hospitalId,
          code: req.body.code.trim().toUpperCase(),
          name: req.body.name.trim(),
          contactName: req.body.contactName || null,
          phone: req.body.phone || null,
          email: req.body.email || null,
          address: req.body.address || null,
          isActive: true,
        },
      });

  const metaRef = `SUP-${supplier.id}`;
  const existingMeta = await prisma.departmentRecord.findUnique({ where: { referenceNo: metaRef } });
  const details = {
    taxRegNo: req.body.taxRegNo ?? existingMeta?.detailsJson?.taxRegNo ?? '',
    suppliedCategories: req.body.suppliedCategories ?? existingMeta?.detailsJson?.suppliedCategories ?? 'General Pharmaceuticals',
    outstandingPayable: Number(req.body.outstandingPayable ?? existingMeta?.detailsJson?.outstandingPayable ?? 0),
  };
  if (existingMeta) await prisma.departmentRecord.update({ where: { id: existingMeta.id }, data: { detailsJson: details } });
  else await prisma.departmentRecord.create({ data: { branchId, moduleSlug: 'pharmacy-supplier-meta', referenceNo: metaRef, title: supplier.name, category: 'SUPPLIER_META', status: 'ACTIVE', createdBy: `${req.user.firstName} ${req.user.lastName}`, detailsJson: details } });

  await recordAuditLog({ userId: req.user.id, action: isUpdate ? 'PHARMACY_SUPPLIER_UPDATED' : 'PHARMACY_SUPPLIER_CREATED', resource: 'Supplier', resourceId: supplier.id, req });
  res.status(isUpdate ? 200 : 201).json({ success: true, message: isUpdate ? 'Supplier profile updated.' : 'Supplier registered.', data: { supplier } });
});

export const listPharmacyPOs = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [orders, metaRecs] = await Promise.all([
    prisma.purchaseOrder.findMany({
      where: { branch: { hospitalId } },
      include: { supplier: { select: { id: true, name: true, code: true } } },
      orderBy: { createdAt: 'desc' },
      take: 80,
    }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-po-meta' } }),
  ]);
  const metaMap = new Map(metaRecs.map((m) => [m.referenceNo, m.detailsJson || {}]));
  res.status(200).json({
    success: true,
    data: {
      purchaseOrders: orders.map((po) => ({ ...po, totalValue: Number(po.totalValue), meta: metaMap.get(`PO-${po.id}`) || {} })),
    },
  });
});

export const createPharmacyPO = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const supplier = req.body.supplierId ? await prisma.supplier.findUnique({ where: { id: req.body.supplierId } }) : null;
  const vendorName = req.body.vendorName?.trim() || supplier?.name || 'Approved Pharma Vendor';

  const po = await prisma.purchaseOrder.create({
    data: {
      branchId,
      supplierId: supplier?.id || null,
      poNumber: `PO-PHR-${String(Date.now()).slice(-6)}`,
      vendorName,
      itemsSummary: req.body.itemsSummary.trim(),
      totalValue: Number(req.body.totalValue),
      status: req.body.status || 'PENDING_APPROVAL',
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_PO_CREATED', resource: 'PurchaseOrder', resourceId: po.id, req });
  res.status(201).json({ success: true, message: `Purchase Order ${po.poNumber} created.`, data: { purchaseOrder: po } });
});

export const updatePharmacyPOStatus = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!po || po.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Purchase order not found.');

  if (req.body.status === 'APPROVED' && !['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'INVENTORY_MANAGER', 'PHARMACIST'].includes(req.user.role)) {
    throw new ApiError(403, 'Purchase order approval is restricted to authorized Pharmacy/Inventory Administrators.');
  }

  const updated = await prisma.purchaseOrder.update({ where: { id: po.id }, data: { status: req.body.status } });
  await recordAuditLog({ userId: req.user.id, action: `PHARMACY_PO_${req.body.status}`, resource: 'PurchaseOrder', resourceId: po.id, req });
  res.status(200).json({ success: true, message: `PO ${po.poNumber} updated to ${req.body.status}.`, data: { purchaseOrder: updated } });
});

export const receivePharmacyPOStock = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const po = await prisma.purchaseOrder.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!po || po.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Purchase order not found.');

  const result = await prisma.$transaction(async (tx) => {
    const createdBatches = [];
    let hasShortage = false;

    for (const item of req.body.items) {
      if (item.shortageQty > 0 || item.damagedQty > 0) hasShortage = true;
      const batchNo = item.batchNumber.trim().toUpperCase();
      const existingBatch = await tx.pharmacyBatch.findUnique({
        where: { medicineId_batchNumber: { medicineId: item.medicineId, batchNumber: batchNo } },
      });

      const batchRow = existingBatch
        ? await tx.pharmacyBatch.update({ where: { id: existingBatch.id }, data: { quantity: { increment: item.receivedQty } } })
        : await tx.pharmacyBatch.create({
            data: {
              medicineId: item.medicineId,
              supplierId: po.supplierId,
              batchNumber: batchNo,
              expiryDate: new Date(item.expiryDate),
              quantity: item.receivedQty,
            },
          });
      createdBatches.push(batchRow);
    }

    const nextStatus = hasShortage ? 'PARTIALLY_RECEIVED' : 'RECEIVED';
    const updPo = await tx.purchaseOrder.update({ where: { id: po.id }, data: { status: nextStatus } });

    await tx.departmentRecord.create({
      data: {
        branchId,
        moduleSlug: 'pharmacy-po-meta',
        referenceNo: `PO-${po.id}`,
        title: `GRN for ${po.poNumber}`,
        category: 'GRN',
        status: nextStatus,
        createdBy: `${req.user.firstName} ${req.user.lastName}`,
        detailsJson: { receivedItems: req.body.items, notes: req.body.notes || '', receivedAt: new Date().toISOString() },
      },
    });

    return { purchaseOrder: updPo, batches: createdBatches };
  });

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_PO_GRN_RECEIVED', resource: 'PurchaseOrder', resourceId: po.id, req });
  res.status(200).json({ success: true, message: `Goods received for ${po.poNumber} and batch stock updated.`, data: result });
});

export const listReturns = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const recs = await prisma.departmentRecord.findMany({
    where: { branch: { hospitalId }, moduleSlug: 'pharmacy-returns' },
    orderBy: { createdAt: 'desc' },
    take: 80,
  });
  res.status(200).json({
    success: true,
    data: { returns: recs.map((r) => ({ id: r.id, referenceNo: r.referenceNo, title: r.title, status: r.status, createdBy: r.createdBy, createdAt: r.createdAt, ...(r.detailsJson || {}) })) },
  });
});

export const returnMedicineBatch = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  let batch = null;
  if (req.body.batchId) {
    batch = await prisma.pharmacyBatch.findUnique({ where: { id: req.body.batchId }, include: { medicine: { include: { branch: true } } } });
  } else if (req.body.batchNumber) {
    batch = await prisma.pharmacyBatch.findFirst({ where: { batchNumber: req.body.batchNumber.toUpperCase(), medicine: { branch: { hospitalId } } }, include: { medicine: { include: { branch: true } } } });
  }
  if (!batch || batch.medicine.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Referenced medicine batch not found.');

  // Safety Rule: Returned medicines must NOT automatically return to sellable stock — require inspection first!
  const refNo = `RET-PHR-${String(Date.now()).slice(-6)}`;
  const rec = await prisma.departmentRecord.create({
    data: {
      branchId,
      moduleSlug: 'pharmacy-returns',
      referenceNo: refNo,
      title: `${req.body.returnType} — ${batch.medicine.brandName} (${batch.batchNumber})`,
      category: req.body.returnType,
      status: 'INSPECTION_PENDING',
      priority: 'URGENT',
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
      detailsJson: {
        medicineId: batch.medicineId,
        batchId: batch.id,
        batchNumber: batch.batchNumber,
        medicineName: batch.medicine.brandName,
        quantity: Number(req.body.quantity),
        returnType: req.body.returnType,
        reason: req.body.reason,
        refundAmount: Number(req.body.refundAmount || 0),
        inspectionStatus: 'INSPECTION_PENDING',
      },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'PHARMACY_RETURN_LOGGED_QUARANTINE', resource: 'DepartmentRecord', resourceId: rec.id, req });
  res.status(201).json({
    success: true,
    message: `Return ${refNo} logged in Quarantine (Inspection Pending). Sellable stock unchanged until inspection clearance.`,
    data: { returnRecord: { id: rec.id, referenceNo: refNo, status: rec.status, ...(rec.detailsJson || {}) } },
  });
});

export const inspectReturnRecord = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const rec = await prisma.departmentRecord.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!rec || rec.branch.hospitalId !== hospitalId || rec.moduleSlug !== 'pharmacy-returns') throw new ApiError(404, 'Return record not found.');
  if (rec.status !== 'INSPECTION_PENDING') throw new ApiError(409, `Return already inspected (${rec.status}).`);

  const det = rec.detailsJson || {};
  await prisma.$transaction(async (tx) => {
    if (req.body.decision === 'RESTOCK') {
      const batch = await tx.pharmacyBatch.findUnique({ where: { id: det.batchId } });
      if (!batch) throw new ApiError(404, 'Original batch not found.');
      if (new Date(batch.expiryDate) <= new Date()) throw new ApiError(400, 'Cannot restock an expired batch.');
      await tx.pharmacyBatch.update({ where: { id: batch.id }, data: { quantity: { increment: Number(det.quantity) } } });
    }
    await tx.departmentRecord.update({
      where: { id: rec.id },
      data: {
        status: req.body.decision === 'RESTOCK' ? 'RESTOCKED' : 'DISCARDED',
        detailsJson: { ...det, inspectionStatus: req.body.decision, inspectedBy: `${req.user.firstName} ${req.user.lastName}`, inspectionNotes: req.body.notes || '' },
      },
    });
  });

  await recordAuditLog({ userId: req.user.id, action: `PHARMACY_RETURN_${req.body.decision}`, resource: 'DepartmentRecord', resourceId: rec.id, req });
  res.status(200).json({ success: true, message: `Return inspection completed (${req.body.decision}).` });
});

export const getPharmacyReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = String(req.params.reportType || 'daily-sales');
  const from = req.query.from ? new Date(`${req.query.from}T00:00:00.000Z`) : new Date(Date.now() - 30 * 86400000);
  const to = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : new Date();
  const catFilter = String(req.query.category || '').trim().toLowerCase();

  const [medicines, dispenses, pos, suppliers, returns] = await Promise.all([
    getEnrichedMedicines(hospitalId),
    prisma.medicineDispense.findMany({
      where: { batch: { medicine: { branch: { hospitalId } } }, dispensedAt: { gte: from, lte: to } },
      include: {
        batch: { include: { medicine: true } },
        prescription: { select: { rxNumber: true, patient: { select: { mrn: true, firstName: true, lastName: true } } } },
      },
      orderBy: { dispensedAt: 'desc' },
    }),
    prisma.purchaseOrder.findMany({ where: { branch: { hospitalId }, createdAt: { gte: from, lte: to } }, include: { supplier: true }, orderBy: { createdAt: 'desc' } }),
    prisma.supplier.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'pharmacy-returns', createdAt: { gte: from, lte: to } }, orderBy: { createdAt: 'desc' } }),
  ]);

  const filteredMeds = catFilter ? medicines.filter((m) => m.category.toLowerCase().includes(catFilter)) : medicines;
  const filteredDisp = catFilter ? dispenses.filter((d) => d.batch.medicine.category.toLowerCase().includes(catFilter)) : dispenses;
  let columns = [];
  let rows = [];

  if (['daily-sales', 'monthly-sales', 'pharmacy-revenue'].includes(reportType)) {
    columns = ['Period', 'Dispenses', 'Units Sold', 'Revenue'];
    const buckets = new Map();
    for (const d of filteredDisp) {
      const k = reportType === 'monthly-sales' ? d.dispensedAt.toISOString().slice(0, 7) : d.dispensedAt.toISOString().slice(0, 10);
      const cur = buckets.get(k) || { count: 0, units: 0, rev: 0 };
      cur.count += 1;
      cur.units += d.quantity;
      cur.rev = Number((cur.rev + Number(d.totalCharge)).toFixed(2));
      buckets.set(k, cur);
    }
    rows = Array.from(buckets.entries()).map(([k, v]) => [k, v.count, v.units, v.rev]);
  } else if (reportType === 'medicine-sales' || reportType === 'category-sales') {
    columns = [reportType === 'category-sales' ? 'Category' : 'Medicine', 'Units Sold', 'Revenue'];
    const grp = new Map();
    for (const d of filteredDisp) {
      const k = reportType === 'category-sales' ? d.batch.medicine.category : `${d.batch.medicine.brandName} (${d.batch.medicine.sku})`;
      const cur = grp.get(k) || { units: 0, rev: 0 };
      cur.units += d.quantity;
      cur.rev = Number((cur.rev + Number(d.totalCharge)).toFixed(2));
      grp.set(k, cur);
    }
    rows = Array.from(grp.entries()).map(([k, v]) => [k, v.units, v.rev]);
  } else if (['current-stock', 'low-stock', 'out-of-stock'].includes(reportType)) {
    columns = ['SKU', 'Brand Name', 'Generic Name', 'Category', 'Sellable Stock', 'Reorder Level', 'Status'];
    rows = filteredMeds
      .filter((m) => (reportType === 'low-stock' ? m.stockStatus === 'LOW_STOCK' : reportType === 'out-of-stock' ? m.stockStatus === 'OUT_OF_STOCK' : true))
      .map((m) => [m.sku, m.brandName, m.genericName, m.category, m.sellableQty, m.reorderLevel, m.stockStatus]);
  } else if (['expiring-medicines', 'expired-medicines', 'batch-inventory'].includes(reportType)) {
    const soon = Date.now() + 60 * 86400000;
    columns = ['Batch No', 'Medicine', 'Expiry Date', 'Quantity', 'Status'];
    rows = filteredMeds
      .flatMap((m) => m.batches.map((b) => ({ ...b, brandName: m.brandName })))
      .filter((b) =>
        reportType === 'expired-medicines'
          ? b.isExpired
          : reportType === 'expiring-medicines'
            ? !b.isExpired && new Date(b.expiryDate).getTime() <= soon
            : true,
      )
      .map((b) => [b.batchNumber, b.brandName, new Date(b.expiryDate).toISOString().slice(0, 10), b.quantity, b.status]);
  } else if (reportType === 'purchase-history') {
    columns = ['PO Number', 'Supplier', 'Items Summary', 'Total Value', 'Status', 'Date'];
    rows = pos.map((p) => [p.poNumber, p.vendorName, p.itemsSummary, Number(p.totalValue), p.status, p.createdAt.toISOString().slice(0, 10)]);
  } else if (reportType === 'supplier-reports') {
    columns = ['Code', 'Supplier', 'Contact', 'Phone', 'Email', 'Active'];
    rows = suppliers.map((s) => [s.code, s.name, s.contactName || '-', s.phone || '-', s.email || '-', s.isActive ? 'Yes' : 'No']);
  } else if (reportType === 'prescription-dispensing') {
    columns = ['Time', 'Rx Number', 'Patient', 'Medicine', 'Batch', 'Qty', 'Charge', 'Dispensed By'];
    rows = filteredDisp.map((d) => [
      d.dispensedAt.toISOString().slice(0, 16),
      d.prescription?.rxNumber || 'OTC / Direct',
      d.prescription?.patient ? `${d.prescription.patient.mrn} · ${d.prescription.patient.firstName}` : '-',
      d.batch.medicine.brandName,
      d.batch.batchNumber,
      d.quantity,
      Number(d.totalCharge),
      d.dispensedBy,
    ]);
  } else if (reportType === 'medicine-returns') {
    columns = ['Ref No', 'Type', 'Medicine', 'Batch', 'Qty', 'Reason', 'Inspection Status'];
    rows = returns.map((r) => [r.referenceNo, r.category, r.detailsJson?.medicineName || '-', r.detailsJson?.batchNumber || '-', r.detailsJson?.quantity || 0, r.detailsJson?.reason || '-', r.status]);
  } else {
    throw new ApiError(400, `Unsupported pharmacy report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, columns, rows, generatedAt: new Date().toISOString() } });
});
