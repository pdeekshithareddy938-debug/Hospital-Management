import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';

// ============================================================================
// PHARMACY & INVENTORY OVERVIEW + STOCK CRUD
// ============================================================================

export const getInventoryOverview = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const branchFilter = req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {};

  const [medicines, categories, inventoryItems, suppliers, purchaseOrders, stockMovements] = await Promise.all([
    prisma.pharmacyMedicine.findMany({
      where: { branch: { hospitalId }, ...branchFilter },
      include: { batches: { orderBy: { expiryDate: 'asc' } } },
    }),
    prisma.inventoryCategory.findMany({ orderBy: { name: 'asc' } }),
    prisma.inventoryItem.findMany({
      where: { branch: { hospitalId }, ...branchFilter },
      orderBy: { name: 'asc' },
    }),
    prisma.supplier.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } }),
    prisma.purchaseOrder.findMany({
      where: { branch: { hospitalId }, ...branchFilter },
      orderBy: { createdAt: 'desc' },
      take: 30,
    }),
    prisma.stockMovement.findMany({
      where: { inventoryItem: { branch: { hospitalId } } },
      include: { inventoryItem: { select: { itemCode: true, name: true } } },
      orderBy: { movedAt: 'desc' },
      take: 30,
    }),
  ]);

  const now = new Date();
  const soon = new Date(now.getTime() + 60 * 86400000);
  const allBatches = medicines.flatMap((m) => m.batches.map((b) => ({ ...b, medicineName: m.brandName, reorderLevel: m.reorderLevel })));
  const lowStockMedicines = allBatches.filter((b) => b.quantity <= b.reorderLevel);
  const expiringBatches = allBatches.filter((b) => new Date(b.expiryDate) <= soon);
  const lowStockInventory = inventoryItems.filter((i) => i.stockQty <= i.reorderLevel);

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalMedicines: medicines.length,
        totalMedicineStock: allBatches.reduce((s, b) => s + b.quantity, 0),
        lowStockAlerts: lowStockMedicines.length + lowStockInventory.length,
        expiringBatchesCount: expiringBatches.length,
        inventoryCategoriesCount: categories.length,
        suppliersCount: suppliers.length,
        purchaseOrdersCount: purchaseOrders.length,
      },
      medicines,
      expiringBatches,
      categories,
      inventoryItems,
      suppliers,
      purchaseOrders,
      stockMovements,
    },
  });
});

export const createInventoryItem = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranchId = branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const item = await prisma.inventoryItem.create({
    data: {
      branchId: targetBranchId,
      itemCode: req.body.itemCode.trim().toUpperCase(),
      name: req.body.name.trim(),
      category: req.body.category.trim(),
      stockQty: req.body.stockQty,
      reorderLevel: req.body.reorderLevel ?? 20,
      unitCost: req.body.unitCost,
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'INVENTORY_ITEM_CREATED', resource: 'InventoryItem', resourceId: item.id, req });
  res.status(201).json({ success: true, message: 'Inventory item added.', data: { item } });
});

export const recordStockMovement = asyncHandler(async (req, res) => {
  const item = await prisma.inventoryItem.findUnique({
    where: { id: req.body.inventoryItemId },
    include: { branch: true },
  });
  if (!item || item.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Inventory item not found.');
  }
  const delta = req.body.movementType === 'OUT' ? -req.body.quantity : req.body.quantity;
  if (item.stockQty + delta < 0) {
    throw new ApiError(400, `Insufficient stock (${item.stockQty} available) for outbound movement.`);
  }

  const [updatedItem, movement] = await prisma.$transaction([
    prisma.inventoryItem.update({
      where: { id: item.id },
      data: { stockQty: { increment: delta } },
    }),
    prisma.stockMovement.create({
      data: {
        inventoryItemId: item.id,
        movementType: req.body.movementType,
        quantity: req.body.quantity,
        referenceNo: `STK-${String(Date.now()).slice(-6)}`,
        performedBy: `${req.user.firstName} ${req.user.lastName}`,
        notes: req.body.notes || null,
      },
    }),
  ]);

  res.status(201).json({ success: true, message: 'Stock movement recorded.', data: { item: updatedItem, movement } });
});

export const createSupplier = asyncHandler(async (req, res) => {
  const supplier = await prisma.supplier.create({
    data: {
      hospitalId: req.user.hospitalId,
      code: req.body.code.trim().toUpperCase(),
      name: req.body.name.trim(),
      contactName: req.body.contactName || null,
      phone: req.body.phone || null,
      email: req.body.email || null,
      address: req.body.address || null,
    },
  });
  res.status(201).json({ success: true, message: 'Supplier created.', data: { supplier } });
});

export const createPurchaseOrder = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranchId = branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const order = await prisma.purchaseOrder.create({
    data: {
      branchId: targetBranchId,
      supplierId: req.body.supplierId || null,
      poNumber: `PO-${String(Date.now()).slice(-6)}`,
      vendorName: req.body.vendorName.trim(),
      itemsSummary: req.body.itemsSummary.trim(),
      totalValue: req.body.totalValue,
      status: 'REQUESTED',
    },
  });
  res.status(201).json({ success: true, message: 'Purchase order raised.', data: { order } });
});

// ============================================================================
// LABORATORY OVERVIEW & CATALOG
// ============================================================================

export const getLabOverview = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [catalog, orders, labDepartments] = await Promise.all([
    prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } }),
    prisma.labOrder.findMany({
      where: { branch: { hospitalId } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { orderedAt: 'desc' },
      take: 40,
    }),
    prisma.department.findMany({
      where: { hospitalId, category: { in: ['DIAGNOSTIC', 'CLINICAL'] } },
      include: { _count: { select: { staff: true } } },
    }),
  ]);

  const pendingTests = orders.filter((o) => ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING'].includes(o.status)).length;
  const completedTests = orders.filter((o) => ['VERIFIED', 'APPROVED'].includes(o.status)).length;
  const criticalCount = orders.filter((o) => o.isCritical).length;

  res.status(200).json({
    success: true,
    data: {
      summary: {
        catalogCount: catalog.length,
        totalOrders: orders.length,
        pendingTests,
        completedTests,
        criticalCount,
      },
      catalog,
      orders,
      departments: labDepartments,
    },
  });
});

export const createLabCatalogItem = asyncHandler(async (req, res) => {
  const item = await prisma.labTestCatalog.create({
    data: {
      code: req.body.code.trim().toUpperCase(),
      name: req.body.name.trim(),
      category: req.body.category.trim(),
      referenceRange: req.body.referenceRange.trim(),
      unit: req.body.unit.trim(),
      price: req.body.price,
    },
  });
  res.status(201).json({ success: true, message: 'Lab test added to catalogue.', data: { item } });
});

// ============================================================================
// FINANCE OVERVIEW & ADMIN REPORTS
// ============================================================================

export const getFinanceOverview = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const [invoices, payments, expenses, refunds, claims] = await Promise.all([
    prisma.invoice.findMany({
      where: { branch: { hospitalId } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
      orderBy: { issuedAt: 'desc' },
      take: 40,
    }),
    prisma.payment.findMany({
      where: { invoice: { branch: { hospitalId } }, isRefund: false },
      include: { invoice: { select: { invoiceNo: true } } },
      orderBy: { paidAt: 'desc' },
      take: 30,
    }),
    prisma.expense.findMany({ where: { branch: { hospitalId } }, orderBy: { incurredAt: 'desc' }, take: 30 }),
    prisma.refund.findMany({
      where: { invoice: { branch: { hospitalId } } },
      include: { invoice: { select: { invoiceNo: true } } },
      orderBy: { refundedAt: 'desc' },
      take: 20,
    }),
    prisma.insuranceClaim.findMany({
      where: { patient: { hospitalId } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        provider: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  const totalRevenue = payments.reduce((s, p) => s + Number(p.amount), 0);
  const dailyRevenue = payments.filter((p) => new Date(p.paidAt) >= todayStart).reduce((s, p) => s + Number(p.amount), 0);
  const monthlyRevenue = payments.filter((p) => new Date(p.paidAt) >= monthStart).reduce((s, p) => s + Number(p.amount), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const pendingBills = invoices.filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status));
  const pendingBillsAmount = pendingBills.reduce((s, i) => s + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0);

  res.status(200).json({
    success: true,
    data: {
      summary: {
        totalRevenue,
        dailyRevenue,
        monthlyRevenue,
        totalExpenses,
        pendingBillsCount: pendingBills.length,
        pendingBillsAmount,
        completedPaymentsCount: payments.length,
        refundRequestsCount: refunds.length,
        insuranceClaimsCount: claims.length,
      },
      invoices,
      payments,
      expenses,
      refunds,
      claims,
    },
  });
});

export const generateAdminReport = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const reportType = req.params.reportType;
  const fromDate = req.query.from ? new Date(req.query.from) : null;
  const toDate = req.query.to ? new Date(`${req.query.to}T23:59:59.999Z`) : null;

  const dateRange = (field) =>
    fromDate || toDate
      ? { [field]: { ...(fromDate ? { gte: fromDate } : {}), ...(toDate ? { lte: toDate } : {}) } }
      : {};

  let rows = [];

  if (reportType === 'patient-registrations') {
    const list = await prisma.patient.findMany({
      where: { hospitalId, ...dateRange('createdAt') },
      orderBy: { createdAt: 'desc' },
    });
    rows = list.map((p) => ({
      MRN: p.mrn,
      Name: `${p.firstName} ${p.lastName}`,
      Gender: p.gender,
      BloodGroup: p.bloodGroup || '-',
      Phone: p.phone,
      RegisteredAt: p.createdAt.toISOString(),
    }));
  } else if (reportType === 'doctor-performance') {
    const docs = await prisma.staffProfile.findMany({
      where: { user: { hospitalId, role: 'DOCTOR' } },
      include: {
        user: { select: { firstName: true, lastName: true, email: true } },
        department: { select: { name: true } },
        _count: { select: { appointments: true, opdVisits: true, admissions: true, prescriptions: true } },
      },
    });
    rows = docs.map((d) => ({
      Code: d.employeeCode,
      Doctor: `Dr. ${d.user.firstName} ${d.user.lastName}`,
      Department: d.department?.name || '-',
      Appointments: d._count.appointments,
      OpdConsults: d._count.opdVisits,
      Admissions: d._count.admissions,
      Prescriptions: d._count.prescriptions,
    }));
  } else if (reportType === 'department-performance') {
    const deps = await prisma.department.findMany({
      where: { hospitalId },
      include: { _count: { select: { staff: true, appointments: true, wards: true } } },
    });
    rows = deps.map((d) => ({
      Code: d.code,
      Department: d.name,
      Category: d.category,
      Staff: d._count.staff,
      Appointments: d._count.appointments,
      Wards: d._count.wards,
      Active: d.isActive ? 'Yes' : 'No',
    }));
  } else if (reportType === 'appointments') {
    const list = await prisma.appointment.findMany({
      where: { branch: { hospitalId }, ...dateRange('scheduledAt') },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        department: { select: { name: true } },
      },
      orderBy: { scheduledAt: 'desc' },
    });
    rows = list.map((a) => ({
      AppointmentNo: a.appointmentNo,
      Token: a.tokenNumber,
      Patient: `${a.patient.firstName} ${a.patient.lastName} (${a.patient.mrn})`,
      Department: a.department.name,
      Status: a.status,
      ScheduledAt: a.scheduledAt.toISOString(),
    }));
  } else if (reportType === 'admissions-discharges') {
    const list = await prisma.ipdAdmission.findMany({
      where: { branch: { hospitalId }, ...dateRange('admittedAt') },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        bed: { select: { bedNumber: true } },
      },
      orderBy: { admittedAt: 'desc' },
    });
    rows = list.map((adm) => ({
      AdmissionNo: adm.admissionNo,
      Patient: `${adm.patient.firstName} ${adm.patient.lastName}`,
      Bed: adm.bed?.bedNumber || '-',
      Status: adm.status,
      AdmittedAt: adm.admittedAt.toISOString(),
      DischargedAt: adm.dischargedAt ? adm.dischargedAt.toISOString() : '-',
    }));
  } else if (reportType === 'bed-occupancy') {
    const wards = await prisma.ward.findMany({
      where: { branch: { hospitalId } },
      include: { beds: true },
    });
    rows = wards.map((w) => ({
      WardCode: w.code,
      WardName: w.name,
      Type: w.wardType,
      TotalBeds: w.beds.length,
      Available: w.beds.filter((b) => b.status === 'AVAILABLE').length,
      Occupied: w.beds.filter((b) => b.status === 'OCCUPIED').length,
      Maintenance: w.beds.filter((b) => b.status === 'MAINTENANCE').length,
    }));
  } else if (reportType === 'revenue-expenses') {
    const [invs, exps] = await Promise.all([
      prisma.invoice.findMany({ where: { branch: { hospitalId }, ...dateRange('issuedAt') } }),
      prisma.expense.findMany({ where: { branch: { hospitalId }, ...dateRange('incurredAt') } }),
    ]);
    rows = [
      ...invs.map((i) => ({ Type: 'INVOICE', Reference: i.invoiceNo, Category: 'REVENUE', Amount: Number(i.totalAmount), Paid: Number(i.paidAmount), Status: i.status, Date: i.issuedAt.toISOString() })),
      ...exps.map((e) => ({ Type: 'EXPENSE', Reference: e.id.slice(0, 8), Category: e.category, Amount: Number(e.amount), Paid: Number(e.amount), Status: 'RECORDED', Date: e.incurredAt.toISOString() })),
    ];
  } else if (reportType === 'pharmacy-inventory') {
    const meds = await prisma.pharmacyMedicine.findMany({
      where: { branch: { hospitalId } },
      include: { batches: true },
    });
    rows = meds.map((m) => ({
      SKU: m.sku,
      BrandName: m.brandName,
      GenericName: m.genericName,
      Category: m.category,
      TotalStock: m.batches.reduce((s, b) => s + b.quantity, 0),
      Batches: m.batches.length,
      UnitPrice: Number(m.unitPrice),
    }));
  } else if (reportType === 'laboratory-activity') {
    const orders = await prisma.labOrder.findMany({
      where: { branch: { hospitalId }, ...dateRange('orderedAt') },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
    });
    rows = orders.map((o) => ({
      OrderNo: o.orderNo,
      Test: o.testName,
      Patient: `${o.patient.firstName} ${o.patient.lastName}`,
      Priority: o.priority,
      Status: o.status,
      Critical: o.isCritical ? 'YES' : 'NO',
      OrderedAt: o.orderedAt.toISOString(),
    }));
  } else {
    throw new ApiError(400, `Unsupported report type: ${reportType}`);
  }

  res.status(200).json({ success: true, data: { reportType, count: rows.length, rows } });
});
