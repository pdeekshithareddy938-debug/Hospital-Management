import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

export async function resolveBranch(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const resolvedBranchId =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  if (!resolvedBranchId) throw new ApiError(400, 'Hospital branch context could not be resolved.');
  return { hospitalId, branchId: resolvedBranchId };
}

export const DEFAULT_INVENTORY_CATEGORIES = [
  { code: 'INV-MED', name: 'Medicines', description: 'Pharmaceuticals synchronized with Pharmacy batches' },
  { code: 'INV-SURG', name: 'Surgical Instruments', description: 'Reusable and sterile surgical instruments' },
  { code: 'INV-EQUIP', name: 'Medical Equipment', description: 'Clinical diagnostic and bedside medical equipment' },
  { code: 'INV-LAB', name: 'Laboratory Supplies', description: 'Reagents, vacutainers, slides, and test kits' },
  { code: 'INV-RAD', name: 'Radiology Supplies', description: 'Contrast media, films, and imaging consumables' },
  { code: 'INV-PPE', name: 'PPE and Safety Equipment', description: 'Gloves, masks, gowns, face shields, and aprons' },
  { code: 'INV-CLEAN', name: 'Cleaning Supplies', description: 'Hospital-grade disinfectants and CSSD detergents' },
  { code: 'INV-GEN', name: 'General Hospital Supplies', description: 'Linen, stationary, and ward utility supplies' },
  { code: 'INV-EMER', name: 'Emergency Supplies', description: 'Trauma kits, airway sets, and crash-cart consumables' },
  { code: 'INV-OT', name: 'OT Consumables', description: 'Sutures, drapes, meshes, and sterile theatre consumables' },
];

export async function ensureDefaultInventoryCategories() {
  for (const cat of DEFAULT_INVENTORY_CATEGORIES) {
    await prisma.inventoryCategory.upsert({
      where: { code: cat.code },
      update: {},
      create: cat,
    });
  }
}

export const getInventoryDashboard = asyncHandler(async (req, res) => {
  await ensureDefaultInventoryCategories();
  const { hospitalId, branchId } = await resolveBranch(req);
  const branchFilter = req.user.role === 'BRANCH_ADMIN' ? { branchId } : { branch: { hospitalId } };

  const q = String(req.query.q || '').trim().toLowerCase();
  const categoryFilter = String(req.query.category || '').trim();
  const deptFilter = String(req.query.department || '').trim().toUpperCase();
  const statusFilter = String(req.query.status || '').trim().toUpperCase();

  const [
    items,
    batches,
    medicines,
    purchaseOrders,
    supplierInvoices,
    movements,
    deptStocks,
    categories,
  ] = await Promise.all([
    prisma.inventoryItem.findMany({
      where: branchFilter,
      include: { supplier: { select: { id: true, name: true, code: true } }, batches: true },
      orderBy: { name: 'asc' },
    }),
    prisma.inventoryBatch.findMany({
      where: { inventoryItem: branchFilter },
      include: { inventoryItem: { select: { itemCode: true, name: true, category: true, departmentCode: true } }, supplier: { select: { name: true } } },
      orderBy: { expiryDate: 'asc' },
    }),
    prisma.pharmacyMedicine.findMany({
      where: branchFilter,
      include: { batches: true },
    }),
    prisma.purchaseOrder.findMany({
      where: branchFilter,
      include: { supplier: { select: { name: true, code: true } } },
      orderBy: { createdAt: 'desc' },
      take: 60,
    }),
    prisma.supplierInvoice.findMany({
      where: branchFilter,
      include: { supplier: { select: { name: true } } },
      orderBy: { invoiceDate: 'desc' },
    }),
    prisma.stockMovement.findMany({
      where: { inventoryItem: branchFilter },
      include: { inventoryItem: { select: { itemCode: true, name: true, category: true } }, batch: { select: { batchNumber: true } } },
      orderBy: { movedAt: 'desc' },
      take: 30,
    }),
    prisma.departmentStock.findMany({
      where: branchFilter,
      include: { inventoryItem: { select: { itemCode: true, name: true, category: true, unitCost: true } } },
    }),
    prisma.inventoryCategory.findMany({ orderBy: { name: 'asc' } }),
  ]);

  const now = new Date();
  const soon = new Date(now.getTime() + 60 * 86400000);

  const enrichedItems = items
    .map((it) => {
      const stockStatus =
        it.stockQty <= 0 ? 'OUT_OF_STOCK' : it.stockQty <= it.reorderLevel ? 'LOW_STOCK' : 'AVAILABLE';
      return {
        ...it,
        unitCost: Number(it.unitCost),
        purchasePrice: it.purchasePrice !== null ? Number(it.purchasePrice) : Number(it.unitCost),
        sellingPrice: it.sellingPrice !== null ? Number(it.sellingPrice) : null,
        stockStatus,
      };
    })
    .filter((it) => {
      if (categoryFilter && it.category.toLowerCase() !== categoryFilter.toLowerCase()) return false;
      if (deptFilter && (it.departmentCode || '').toUpperCase() !== deptFilter) return false;
      if (statusFilter && it.stockStatus !== statusFilter) return false;
      if (q && !`${it.itemCode} ${it.name} ${it.category} ${it.sku || ''} ${it.brand || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

  const pharmacyStockUnits = medicines.reduce(
    (sum, m) => sum + m.batches.filter((b) => new Date(b.expiryDate) > now && b.status === 'ACTIVE').reduce((s, b) => s + b.quantity, 0),
    0
  );
  const pharmacyValue = medicines.reduce(
    (sum, m) => sum + m.batches.reduce((s, b) => s + b.quantity * Number(m.unitPrice || 0), 0),
    0
  );

  const expiringBatches = batches.filter((b) => b.expiryDate && new Date(b.expiryDate) > now && new Date(b.expiryDate) <= soon && b.availableQty > 0);
  const expiredBatches = batches.filter((b) => (b.expiryDate && new Date(b.expiryDate) <= now) || b.status === 'EXPIRED');
  const storeStockQty = items.reduce((s, i) => s + i.stockQty, 0);
  const storeAvailableQty = items.filter((i) => i.isActive).reduce((s, i) => s + i.stockQty, 0);
  const storeValue = items.reduce((s, i) => s + i.stockQty * Number(i.unitCost || 0), 0);

  const deptTotalsMap = new Map();
  for (const ds of deptStocks) {
    deptTotalsMap.set(ds.departmentCode, (deptTotalsMap.get(ds.departmentCode) || 0) + ds.quantity);
  }
  deptTotalsMap.set('PHARMACY', (deptTotalsMap.get('PHARMACY') || 0) + pharmacyStockUnits);

  const catValueMap = new Map();
  for (const it of items) {
    catValueMap.set(it.category, (catValueMap.get(it.category) || 0) + it.stockQty * Number(it.unitCost || 0));
  }
  catValueMap.set('Medicines (Pharmacy Sync)', pharmacyValue);

  res.status(200).json({
    success: true,
    data: {
      metrics: {
        totalItems: items.length + medicines.length,
        storeItemsCount: items.length,
        pharmacyMedicinesCount: medicines.length,
        totalStockQty: storeStockQty + pharmacyStockUnits,
        availableStockQty: storeAvailableQty + pharmacyStockUnits,
        lowStockCount: items.filter((i) => i.stockQty > 0 && i.stockQty <= i.reorderLevel).length,
        outOfStockCount: items.filter((i) => i.stockQty <= 0).length,
        expiringCount: expiringBatches.length + medicines.flatMap((m) => m.batches).filter((b) => new Date(b.expiryDate) > now && new Date(b.expiryDate) <= soon).length,
        expiredCount: expiredBatches.length + medicines.flatMap((m) => m.batches).filter((b) => new Date(b.expiryDate) <= now).length,
        totalInventoryValue: Number((storeValue + pharmacyValue).toFixed(2)),
        pendingPurchaseOrders: purchaseOrders.filter((p) => ['REQUESTED', 'DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_SUPPLIER'].includes(p.status)).length,
        receivedPurchaseOrders: purchaseOrders.filter((p) => ['RECEIVED', 'PARTIALLY_RECEIVED', 'CLOSED'].includes(p.status)).length,
        pendingSupplierPayments: Number(
          supplierInvoices
            .filter((inv) => ['PENDING', 'PARTIALLY_PAID'].includes(inv.status))
            .reduce((s, inv) => s + Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount)), 0)
            .toFixed(2)
        ),
      },
      items: enrichedItems,
      categories,
      recentMovements: movements,
      departmentStockSummary: Array.from(deptTotalsMap.entries()).map(([department, quantity]) => ({ department, quantity })),
      categoryChart: Array.from(catValueMap.entries()).map(([category, value]) => ({ category, value: Math.round(value) })),
    },
  });
});

export const listInventoryCategories = asyncHandler(async (_req, res) => {
  await ensureDefaultInventoryCategories();
  const categories = await prisma.inventoryCategory.findMany({ orderBy: { name: 'asc' } });
  res.status(200).json({ success: true, data: { categories } });
});

export const upsertInventoryCategory = asyncHandler(async (req, res) => {
  const code = req.body.code.trim().toUpperCase();
  const category = await prisma.inventoryCategory.upsert({
    where: { code },
    update: { name: req.body.name.trim(), description: req.body.description || null },
    create: { code, name: req.body.name.trim(), description: req.body.description || null },
  });
  await recordAuditLog({ userId: req.user.id, action: 'INVENTORY_CATEGORY_SAVED', resource: 'InventoryCategory', resourceId: category.id, req });
  res.status(201).json({ success: true, message: `Category ${category.name} saved.`, data: { category } });
});

export const listInventoryItems = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const department = String(req.query.department || '').trim().toUpperCase();

  const items = await prisma.inventoryItem.findMany({
    where: { branch: { hospitalId }, ...(req.user.role === 'BRANCH_ADMIN' ? { branchId } : {}) },
    include: { supplier: { select: { id: true, code: true, name: true } }, batches: { orderBy: { expiryDate: 'asc' } } },
    orderBy: { name: 'asc' },
  });

  const filtered = items
    .map((it) => ({
      ...it,
      unitCost: Number(it.unitCost),
      purchasePrice: it.purchasePrice !== null ? Number(it.purchasePrice) : Number(it.unitCost),
      sellingPrice: it.sellingPrice !== null ? Number(it.sellingPrice) : null,
      stockStatus: it.stockQty <= 0 ? 'OUT_OF_STOCK' : it.stockQty <= it.reorderLevel ? 'LOW_STOCK' : 'AVAILABLE',
    }))
    .filter((it) => {
      if (category && it.category.toLowerCase() !== category.toLowerCase()) return false;
      if (department && (it.departmentCode || '').toUpperCase() !== department) return false;
      if (q && !`${it.itemCode} ${it.name} ${it.sku || ''} ${it.category} ${it.brand || ''}`.toLowerCase().includes(q)) return false;
      return true;
    });

  res.status(200).json({ success: true, data: { items: filtered } });
});

export const createInventoryItemFull = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const code = req.body.itemCode.trim().toUpperCase();
  const existing = await prisma.inventoryItem.findUnique({ where: { branchId_itemCode: { branchId, itemCode: code } } });
  if (existing) throw new ApiError(409, `Duplicate item code ${code} already exists in branch inventory.`);

  const cat = req.body.categoryId
    ? await prisma.inventoryCategory.findUnique({ where: { id: req.body.categoryId } })
    : await prisma.inventoryCategory.findFirst({ where: { name: req.body.category.trim() } });

  const created = await prisma.$transaction(async (tx) => {
    const item = await tx.inventoryItem.create({
      data: {
        branchId,
        categoryId: cat?.id || null,
        supplierId: req.body.supplierId || null,
        itemCode: code,
        name: req.body.name.trim(),
        category: req.body.category.trim(),
        description: req.body.description || null,
        manufacturer: req.body.manufacturer || null,
        brand: req.body.brand || null,
        itemType: req.body.itemType || 'CONSUMABLE',
        unit: req.body.unit || 'Unit',
        sku: req.body.sku || code,
        stockQty: req.body.stockQty || 0,
        minStockLevel: req.body.minStockLevel ?? 10,
        maxStockLevel: req.body.maxStockLevel ?? 500,
        reorderLevel: req.body.reorderLevel ?? 20,
        unitCost: req.body.unitCost,
        purchasePrice: req.body.purchasePrice ?? req.body.unitCost,
        sellingPrice: req.body.sellingPrice ?? null,
        storageLocation: req.body.storageLocation || 'Central Medical Store',
        departmentCode: (req.body.departmentCode || 'CENTRAL_STORE').toUpperCase(),
        isActive: req.body.isActive !== false,
      },
    });

    if (req.body.stockQty > 0) {
      const batch = await tx.inventoryBatch.create({
        data: {
          inventoryItemId: item.id,
          supplierId: req.body.supplierId || null,
          batchNumber: (req.body.batchNumber || `INIT-${String(Date.now()).slice(-5)}`).toUpperCase(),
          mfgDate: req.body.mfgDate ? new Date(req.body.mfgDate) : null,
          expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : null,
          receivedQty: req.body.stockQty,
          availableQty: req.body.stockQty,
          unitCost: req.body.unitCost,
          storageLocation: item.storageLocation,
          status: 'ACTIVE',
        },
      });
      await tx.stockMovement.create({
        data: {
          inventoryItemId: item.id,
          batchId: batch.id,
          movementType: 'IN',
          quantity: req.body.stockQty,
          referenceNo: `INIT-${String(Date.now()).slice(-6)}`,
          toLocation: item.storageLocation,
          departmentCode: item.departmentCode,
          performedBy: `${req.user.firstName} ${req.user.lastName}`,
          reason: 'Opening inventory stock entry',
        },
      });
      await tx.departmentStock.upsert({
        where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: item.departmentCode || 'CENTRAL_STORE', inventoryItemId: item.id } },
        update: { quantity: { increment: req.body.stockQty } },
        create: { branchId, departmentCode: item.departmentCode || 'CENTRAL_STORE', inventoryItemId: item.id, quantity: req.body.stockQty },
      });
    }
    return item;
  });

  await recordAuditLog({ userId: req.user.id, action: 'INVENTORY_ITEM_CREATED', resource: 'InventoryItem', resourceId: created.id, req });
  res.status(201).json({ success: true, message: `Inventory item ${created.name} added.`, data: { item: created } });
});

export const updateInventoryItemFull = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const existing = await prisma.inventoryItem.findUnique({ where: { id: req.params.id }, include: { branch: true } });
  if (!existing || existing.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Inventory item not found.');

  const updated = await prisma.inventoryItem.update({
    where: { id: existing.id },
    data: {
      name: req.body.name ?? existing.name,
      category: req.body.category ?? existing.category,
      description: req.body.description !== undefined ? req.body.description : existing.description,
      manufacturer: req.body.manufacturer !== undefined ? req.body.manufacturer : existing.manufacturer,
      brand: req.body.brand !== undefined ? req.body.brand : existing.brand,
      itemType: req.body.itemType ?? existing.itemType,
      unit: req.body.unit ?? existing.unit,
      sku: req.body.sku !== undefined ? req.body.sku : existing.sku,
      minStockLevel: req.body.minStockLevel ?? existing.minStockLevel,
      maxStockLevel: req.body.maxStockLevel ?? existing.maxStockLevel,
      reorderLevel: req.body.reorderLevel ?? existing.reorderLevel,
      unitCost: req.body.unitCost ?? existing.unitCost,
      purchasePrice: req.body.purchasePrice !== undefined ? req.body.purchasePrice : existing.purchasePrice,
      sellingPrice: req.body.sellingPrice !== undefined ? req.body.sellingPrice : existing.sellingPrice,
      storageLocation: req.body.storageLocation ?? existing.storageLocation,
      departmentCode: req.body.departmentCode ? req.body.departmentCode.toUpperCase() : existing.departmentCode,
      supplierId: req.body.supplierId !== undefined ? req.body.supplierId : existing.supplierId,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
    },
  });

  await recordAuditLog({ userId: req.user.id, action: 'INVENTORY_ITEM_UPDATED', resource: 'InventoryItem', resourceId: updated.id, req });
  res.status(200).json({ success: true, message: 'Inventory item updated.', data: { item: updated } });
});

export const listInventoryBatches = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const batches = await prisma.inventoryBatch.findMany({
    where: { inventoryItem: { branch: { hospitalId } }, ...(req.query.inventoryItemId ? { inventoryItemId: req.query.inventoryItemId } : {}) },
    include: { inventoryItem: { select: { itemCode: true, name: true, category: true } }, supplier: { select: { name: true, code: true } } },
    orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
  });
  res.status(200).json({ success: true, data: { batches: batches.map((b) => ({ ...b, unitCost: Number(b.unitCost) })) } });
});

export const createInventoryBatch = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const item = await prisma.inventoryItem.findUnique({ where: { id: req.body.inventoryItemId }, include: { branch: true } });
  if (!item || item.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Inventory item not found.');

  const batchNo = req.body.batchNumber.trim().toUpperCase();
  const dup = await prisma.inventoryBatch.findUnique({ where: { inventoryItemId_batchNumber: { inventoryItemId: item.id, batchNumber: batchNo } } });
  if (dup) throw new ApiError(409, `Batch ${batchNo} already exists for ${item.name}.`);

  const batch = await prisma.$transaction(async (tx) => {
    const b = await tx.inventoryBatch.create({
      data: {
        inventoryItemId: item.id,
        supplierId: req.body.supplierId || item.supplierId || null,
        batchNumber: batchNo,
        purchaseDate: req.body.purchaseDate ? new Date(req.body.purchaseDate) : new Date(),
        mfgDate: req.body.mfgDate ? new Date(req.body.mfgDate) : null,
        expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : null,
        receivedQty: req.body.receivedQty,
        availableQty: req.body.receivedQty,
        unitCost: req.body.unitCost ?? item.unitCost,
        storageLocation: req.body.storageLocation || item.storageLocation,
        status: 'ACTIVE',
      },
    });
    await tx.inventoryItem.update({ where: { id: item.id }, data: { stockQty: { increment: req.body.receivedQty } } });
    await tx.stockMovement.create({
      data: {
        inventoryItemId: item.id,
        batchId: b.id,
        movementType: 'IN',
        quantity: req.body.receivedQty,
        referenceNo: `BAT-${String(Date.now()).slice(-6)}`,
        toLocation: b.storageLocation,
        departmentCode: item.departmentCode,
        performedBy: `${req.user.firstName} ${req.user.lastName}`,
        reason: `Batch ${batchNo} added to store`,
      },
    });
    return b;
  });

  await recordAuditLog({ userId: req.user.id, action: 'INVENTORY_BATCH_CREATED', resource: 'InventoryBatch', resourceId: batch.id, req });
  res.status(201).json({ success: true, message: `Batch ${batchNo} created (+${req.body.receivedQty}).`, data: { batch } });
});

export const updateInventoryBatch = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const batch = await prisma.inventoryBatch.findUnique({ where: { id: req.params.id }, include: { inventoryItem: { include: { branch: true } } } });
  if (!batch || batch.inventoryItem.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Batch not found.');

  const { action, availableQty, reason } = req.body;
  const nextStatus = action === 'ACTIVATE' ? 'ACTIVE' : action === 'QUARANTINE' ? 'QUARANTINED' : action === 'EXPIRED' ? 'EXPIRED' : action === 'DAMAGED' ? 'DAMAGED' : batch.status;

  const updated = await prisma.$transaction(async (tx) => {
    const targetQty = availableQty !== undefined ? availableQty : batch.availableQty;
    const diff = targetQty - batch.availableQty;
    if (batch.inventoryItem.stockQty + diff < 0) throw new ApiError(400, 'Adjustment would result in negative item stock.');

    const bUpd = await tx.inventoryBatch.update({ where: { id: batch.id }, data: { status: nextStatus, availableQty: targetQty } });
    if (diff !== 0) {
      await tx.inventoryItem.update({ where: { id: batch.inventoryItemId }, data: { stockQty: { increment: diff } } });
    }
    await tx.stockMovement.create({
      data: {
        inventoryItemId: batch.inventoryItemId,
        batchId: batch.id,
        movementType: action === 'DAMAGED' || action === 'EXPIRED' ? action : 'ADJUSTMENT',
        quantity: Math.abs(diff) || batch.availableQty,
        referenceNo: `ADJ-${String(Date.now()).slice(-6)}`,
        performedBy: `${req.user.firstName} ${req.user.lastName}`,
        reason,
      },
    });
    return bUpd;
  });

  await recordAuditLog({ userId: req.user.id, action: `INVENTORY_BATCH_${action}`, resource: 'InventoryBatch', resourceId: batch.id, req, metadata: { reason } });
  res.status(200).json({ success: true, message: `Batch ${batch.batchNumber} updated (${nextStatus}).`, data: { batch: updated } });
});

export const recordStockTransaction = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const { inventoryItemId, batchId, movementType, quantity, fromLocation, toLocation, departmentCode, reason, notes, idempotencyKey } = req.body;

  if (idempotencyKey) {
    const dup = await prisma.stockMovement.findFirst({ where: { referenceNo: idempotencyKey } });
    if (dup) throw new ApiError(409, `Duplicate stock transaction prevented (ref: ${idempotencyKey}).`);
  }

  const item = await prisma.inventoryItem.findUnique({ where: { id: inventoryItemId }, include: { branch: true } });
  if (!item || item.branch.hospitalId !== hospitalId) throw new ApiError(404, 'Inventory item not found.');

  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const isDeductingStore = ['OUT', 'DAMAGED', 'EXPIRED', 'DISPOSAL', 'CONSUMPTION'].includes(movementType);
  const isAddition = movementType === 'IN';
  const targetDept = (departmentCode || toLocation || 'CENTRAL_STORE').toUpperCase();
  const sourceDept = (fromLocation || item.departmentCode || 'CENTRAL_STORE').toUpperCase();
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(75401)');
    const freshItem = await tx.inventoryItem.findUnique({ where: { id: item.id } });

    if (movementType === 'TRANSFER') {
      const srcRow = await tx.departmentStock.findUnique({
        where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: sourceDept, inventoryItemId: item.id } },
      });
      const availableInSrc = srcRow ? srcRow.quantity : freshItem.stockQty;
      if (availableInSrc < quantity) {
        throw new ApiError(400, `Transfer conflict: ${sourceDept} has only ${availableInSrc} units available of ${item.name}.`);
      }
      await tx.departmentStock.upsert({
        where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: sourceDept, inventoryItemId: item.id } },
        update: { quantity: { decrement: quantity } },
        create: { branchId, departmentCode: sourceDept, inventoryItemId: item.id, quantity: Math.max(0, freshItem.stockQty - quantity) },
      });
      await tx.departmentStock.upsert({
        where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: targetDept, inventoryItemId: item.id } },
        update: { quantity: { increment: quantity } },
        create: { branchId, departmentCode: targetDept, inventoryItemId: item.id, quantity },
      });
    }

    if (isDeductingStore) {
      if (movementType === 'CONSUMPTION' && departmentCode) {
        const deptRow = await tx.departmentStock.findUnique({
          where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: targetDept, inventoryItemId: item.id } },
        });
        if (deptRow && deptRow.quantity >= quantity) {
          await tx.departmentStock.update({ where: { id: deptRow.id }, data: { quantity: { decrement: quantity } } });
        } else if (freshItem.stockQty < quantity) {
          throw new ApiError(400, `Negative stock prevented: only ${freshItem.stockQty} units available in ${item.name}.`);
        }
      } else if (freshItem.stockQty < quantity) {
        throw new ApiError(400, `Negative stock prevented: only ${freshItem.stockQty} units available in ${item.name}.`);
      }

      // Batch & FEFO validation
      if (batchId) {
        const b = await tx.inventoryBatch.findUnique({ where: { id: batchId } });
        if (!b || b.inventoryItemId !== item.id) throw new ApiError(404, 'Selected batch not found for this item.');
        if (!['DISPOSAL', 'EXPIRED', 'DAMAGED'].includes(movementType)) {
          if (b.status !== 'ACTIVE') throw new ApiError(400, `Blocked: batch ${b.batchNumber} is ${b.status} and cannot be issued.`);
          if (b.expiryDate && new Date(b.expiryDate) <= now) throw new ApiError(400, `Expired batch lock: batch ${b.batchNumber} expired on ${b.expiryDate.toISOString().slice(0, 10)}.`);
        }
        if (b.availableQty < quantity) throw new ApiError(400, `Insufficient quantity (${b.availableQty}) in batch ${b.batchNumber}.`);
        await tx.inventoryBatch.update({ where: { id: b.id }, data: { availableQty: { decrement: quantity } } });
      } else {
        // Auto-select FEFO across ACTIVE non-expired batches if tracked in batches
        const activeBatches = await tx.inventoryBatch.findMany({
          where: {
            inventoryItemId: item.id,
            status: 'ACTIVE',
            availableQty: { gt: 0 },
            OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
          },
          orderBy: [{ expiryDate: 'asc' }, { purchaseDate: 'asc' }],
        });
        let rem = quantity;
        for (const ab of activeBatches) {
          if (rem <= 0) break;
          const take = Math.min(rem, ab.availableQty);
          await tx.inventoryBatch.update({ where: { id: ab.id }, data: { availableQty: { decrement: take } } });
          rem -= take;
        }
      }

      await tx.inventoryItem.update({ where: { id: item.id }, data: { stockQty: { decrement: quantity } } });
      if (movementType === 'OUT' && departmentCode && departmentCode.toUpperCase() !== 'CENTRAL_STORE') {
        await tx.departmentStock.upsert({
          where: { branchId_departmentCode_inventoryItemId: { branchId, departmentCode: targetDept, inventoryItemId: item.id } },
          update: { quantity: { increment: quantity } },
          create: { branchId, departmentCode: targetDept, inventoryItemId: item.id, quantity },
        });
      }
    } else if (isAddition || movementType === 'ADJUSTMENT') {
      await tx.inventoryItem.update({ where: { id: item.id }, data: { stockQty: { increment: quantity } } });
    }
    // Note: RETURN keeps returned stock segregated/quarantined until verified unless RESTORE is explicit, so usable central stock is not silently incremented.

    const mv = await tx.stockMovement.create({
      data: {
        inventoryItemId: item.id,
        batchId: batchId || null,
        movementType,
        quantity,
        referenceNo: idempotencyKey || `STK-${String(Date.now()).slice(-6)}`,
        fromLocation: fromLocation || item.storageLocation,
        toLocation: toLocation || targetDept,
        departmentCode: departmentCode ? targetDept : item.departmentCode,
        performedBy: actor,
        reason,
        notes: notes || null,
      },
    });

    const latestItem = await tx.inventoryItem.findUnique({ where: { id: item.id } });
    return { item: latestItem, movement: mv };
  });

  if (result.item.stockQty <= result.item.reorderLevel) {
    await prisma.notification.create({
      data: {
        role: 'INVENTORY_MANAGER',
        title: `Low Stock Alert: ${result.item.name}`,
        message: `${result.item.itemCode} is down to ${result.item.stockQty} ${result.item.unit} (reorder level: ${result.item.reorderLevel}).`,
        severity: result.item.stockQty === 0 ? 'CRITICAL' : 'WARNING',
      },
    });
    emitHospitalEvent({ hospitalId, branchId, roles: ['SUPER_ADMIN', 'INVENTORY_MANAGER'], event: 'inventory:alert', payload: { itemCode: result.item.itemCode, stockQty: result.item.stockQty } });
  }

  await recordAuditLog({ userId: req.user.id, action: `INVENTORY_${movementType}`, resource: 'InventoryItem', resourceId: item.id, req, metadata: { quantity, reason } });
  res.status(201).json({ success: true, message: `Stock ${movementType} (${quantity}) recorded cleanly.`, data: result });
});

export const listDepartmentStocks = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveBranch(req);
  const dept = String(req.query.department || '').trim().toUpperCase();
  const [stocks, pharmacyMeds] = await Promise.all([
    prisma.departmentStock.findMany({
      where: { branch: { hospitalId }, ...(req.user.role === 'BRANCH_ADMIN' ? { branchId } : {}), ...(dept ? { departmentCode: dept } : {}) },
      include: { inventoryItem: { select: { id: true, itemCode: true, name: true, category: true, unit: true, unitCost: true, reorderLevel: true } } },
      orderBy: [{ departmentCode: 'asc' }, { updatedAt: 'desc' }],
    }),
    !dept || dept === 'PHARMACY'
      ? prisma.pharmacyMedicine.findMany({ where: { branch: { hospitalId } }, include: { batches: true } })
      : Promise.resolve([]),
  ]);

  res.status(200).json({
    success: true,
    data: {
      departmentStocks: stocks.map((s) => ({ ...s, unitCost: Number(s.inventoryItem?.unitCost || 0) })),
      pharmacySyncedCount: pharmacyMeds.length,
    },
  });
});

export const listStockMovements = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const movements = await prisma.stockMovement.findMany({
    where: { inventoryItem: { branch: { hospitalId } }, ...(req.query.movementType ? { movementType: req.query.movementType } : {}) },
    include: { inventoryItem: { select: { itemCode: true, name: true, category: true } }, batch: { select: { batchNumber: true } } },
    orderBy: { movedAt: 'desc' },
    take: 100,
  });
  res.status(200).json({ success: true, data: { movements } });
});

export const getInventoryAlerts = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const now = new Date();
  const soon = new Date(now.getTime() + 60 * 86400000);

  const [items, batches, ackRecs] = await Promise.all([
    prisma.inventoryItem.findMany({ where: { branch: { hospitalId } } }),
    prisma.inventoryBatch.findMany({
      where: { inventoryItem: { branch: { hospitalId } } },
      include: { inventoryItem: { select: { itemCode: true, name: true } } },
    }),
    prisma.departmentRecord.findMany({ where: { branch: { hospitalId }, moduleSlug: 'inventory-alert-ack' }, orderBy: { createdAt: 'desc' }, take: 50 }),
  ]);

  const lowStock = items.filter((i) => i.stockQty > 0 && i.stockQty <= i.reorderLevel);
  const outOfStock = items.filter((i) => i.stockQty <= 0);
  const expiring = batches.filter((b) => b.expiryDate && new Date(b.expiryDate) > now && new Date(b.expiryDate) <= soon && b.status === 'ACTIVE');
  const expired = batches.filter((b) => (b.expiryDate && new Date(b.expiryDate) <= now) || b.status === 'EXPIRED' || b.status === 'DAMAGED');

  res.status(200).json({
    success: true,
    data: { lowStock, outOfStock, expiring, expired, alertHistory: ackRecs },
  });
});

export const handleInventoryAlert = asyncHandler(async (req, res) => {
  const { branchId } = await resolveBranch(req);
  const actor = `${req.user.firstName} ${req.user.lastName}`;
  const { action, itemId, batchId, itemName, departmentCode, notes } = req.body;

  if (action === 'QUARANTINE' && batchId) {
    await prisma.inventoryBatch.update({ where: { id: batchId }, data: { status: 'QUARANTINED' } });
  } else if (action === 'CREATE_PR' && itemId) {
    const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
    if (item) {
      const qty = Math.max(item.reorderLevel * 2, 20);
      await prisma.purchaseRequest.create({
        data: {
          branchId,
          requestNo: `PR-ALT-${String(Date.now()).slice(-6)}`,
          departmentCode: departmentCode || 'CENTRAL_STORE',
          requestedById: req.user.id,
          requestedByName: actor,
          itemsJson: [{ inventoryItemId: item.id, itemCode: item.itemCode, itemName: item.name, quantity: qty, unitCost: Number(item.unitCost) }],
          totalEstimate: Number((qty * Number(item.unitCost)).toFixed(2)),
          priority: 'URGENT',
          reason: notes || `Auto-generated from low-stock alert for ${item.name}`,
          status: 'SUBMITTED',
        },
      });
    }
  }

  const log = await prisma.departmentRecord.create({
    data: {
      branchId,
      moduleSlug: 'inventory-alert-ack',
      referenceNo: `ALT-${String(Date.now()).slice(-7)}`,
      title: `${action}: ${itemName || itemId || batchId || 'Stock Alert'}`,
      category: action,
      status: 'ACKNOWLEDGED',
      createdBy: actor,
      detailsJson: { action, itemId, batchId, notes },
    },
  });

  await recordAuditLog({ userId: req.user.id, action: `INVENTORY_ALERT_${action}`, resource: 'DepartmentRecord', resourceId: log.id, req });
  res.status(200).json({ success: true, message: `Alert action "${action}" processed.`, data: { log } });
});
