import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';

export const getCommandCenterOverview = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const branchFilter = req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {};
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    totalPatients,
    todaysRegistrations,
    todaysAppointments,
    activeAdmissions,
    availableBeds,
    occupiedBeds,
    icuTotal,
    icuOccupied,
    emergencyCases,
    doctorsOnDuty,
    nursesOnDuty,
    pendingLabs,
    pendingDischarges,
    scheduledOts,
    availableAmbulances,
    todaysPayments,
    pharmacyBatches,
  ] = await Promise.all([
    prisma.patient.count({ where: { hospitalId, ...branchFilter } }),
    prisma.patient.count({ where: { hospitalId, ...branchFilter, createdAt: { gte: todayStart } } }),
    prisma.appointment.count({ where: { branch: { hospitalId }, ...branchFilter, scheduledAt: { gte: todayStart } } }),
    prisma.ipdAdmission.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED'] } } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'AVAILABLE' } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'OCCUPIED' } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, bedType: 'ICU' } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, bedType: 'ICU', status: 'OCCUPIED' } }),
    prisma.emergencyCase.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'ACTIVE' } }),
    prisma.staffProfile.count({ where: { isAvailable: true, user: { hospitalId, role: 'DOCTOR', isActive: true } } }),
    prisma.staffProfile.count({ where: { isAvailable: true, user: { hospitalId, role: 'NURSE', isActive: true } } }),
    prisma.labOrder.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING'] } } }),
    prisma.ipdAdmission.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'DISCHARGE_PLANNED' } }),
    prisma.surgerySchedule.count({ where: { ot: { branch: { hospitalId }, ...branchFilter }, status: 'SCHEDULED' } }),
    prisma.ambulanceUnit.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'AVAILABLE' } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter }, paidAt: { gte: todayStart }, isRefund: false } }),
    prisma.pharmacyBatch.findMany({ where: { medicine: { branch: { hospitalId }, ...branchFilter } }, include: { medicine: true } }),
  ]);

  const now = new Date();
  const expiryOrLowStockAlerts = pharmacyBatches.filter(
    (b) => new Date(b.expiryDate) <= new Date(now.getTime() + 30 * 86400000) || b.quantity <= b.medicine.reorderLevel
  ).length;

  res.status(200).json({
    success: true,
    data: {
      dataSource: 'postgresql',
      scope: req.user.role === 'BRANCH_ADMIN' ? `Branch ${branchId}` : 'Enterprise Hospital',
      kpis: {
        totalPatients,
        todaysRegistrations,
        todaysAppointments,
        activeAdmissions,
        availableBeds,
        occupiedBeds,
        icuOccupancyPct: icuTotal > 0 ? Math.round((icuOccupied / icuTotal) * 100) : 0,
        emergencyCases,
        doctorsOnDuty,
        nursesOnDuty,
        pendingLabs,
        pharmacyStockAlerts: expiryOrLowStockAlerts,
        pendingDischarges,
        scheduledOts,
        availableAmbulances,
        dailyRevenue: Number(todaysPayments._sum.amount || 0),
      },
    },
  });
});

// Advisory-only operational intelligence
export const getAiAdvisoryInsights = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const branchFilter = req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {};

  const [totalBeds, occupiedBeds, scheduledAppointments, batches] = await Promise.all([
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter } } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'OCCUPIED' } }),
    prisma.appointment.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['SCHEDULED', 'CHECKED_IN'] } } }),
    prisma.pharmacyBatch.findMany({
      where: { medicine: { branch: { hospitalId }, ...branchFilter } },
      include: { medicine: { select: { brandName: true, genericName: true } } },
    }),
  ]);

  const occupancyPct = totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 100) : 0;
  const expiredBatches = batches.filter((b) => new Date(b.expiryDate) <= new Date());

  res.status(200).json({
    success: true,
    data: {
      advisoryDisclaimer:
        'ADVISORY ONLY: Predictions and operational recommendations are generated from historical/live counts and must never be used to diagnose patients, prescribe medications, or make autonomous emergency clinical decisions.',
      forecasts: {
        currentBedOccupancyPct: occupancyPct,
        projected24hOccupancyPct: Math.min(98, occupancyPct + 8),
        estimatedOpdWaitMinutes: Math.max(10, scheduledAppointments * 6),
        expiredMedicineBatchesDetected: expiredBatches.length,
      },
      recommendations: [
        occupancyPct >= 80
          ? 'Bed utilization above 80%: prioritize housekeeping turnaround on CLEANING beds and review planned discharges.'
          : 'Bed capacity is healthy for elective and emergency admissions.',
        expiredBatches.length > 0
          ? `Quarantine ${expiredBatches.length} expired pharmacy batch(es) detected in inventory (dispensing already blocked by transaction lock).`
          : 'No expired pharmacy batches detected.',
      ],
    },
  });
});

export const listModuleRecords = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const { slug } = req.params;
  const q = (req.query.q || '').trim();
  const status = (req.query.status || '').trim();
  const fromDate = req.query.fromDate ? new Date(req.query.fromDate) : null;
  const toDate = req.query.toDate ? new Date(req.query.toDate) : null;
  const page = Math.max(1, Number(req.query.page || 1));
  const limit = Math.min(100, Math.max(1, Number(req.query.limit || 20)));

  const where = {
    branch: { hospitalId },
    ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    moduleSlug: slug,
    ...(status ? { status } : {}),
    ...(fromDate || toDate
      ? {
          createdAt: {
            ...(fromDate ? { gte: fromDate } : {}),
            ...(toDate ? { lte: toDate } : {}),
          },
        }
      : {}),
    ...(q
      ? {
          OR: [
            { referenceNo: { contains: q, mode: 'insensitive' } },
            { title: { contains: q, mode: 'insensitive' } },
            { category: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [records, total] = await Promise.all([
    prisma.departmentRecord.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.departmentRecord.count({ where }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      records,
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
    },
  });
});

export const createModuleRecord = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const { slug } = req.params;

  const record = await prisma.departmentRecord.create({
    data: {
      branchId: targetBranch,
      moduleSlug: slug,
      referenceNo: `${slug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5)}-${String(Date.now()).slice(-6)}`,
      title: req.body.title.trim(),
      category: req.body.category || 'OPERATIONAL',
      status: req.body.status || 'ACTIVE',
      priority: req.body.priority || 'ROUTINE',
      detailsJson: req.body.detailsJson || null,
      createdBy: `${req.user.firstName} ${req.user.lastName}`,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user.id,
      action: 'MODULE_RECORD_CREATED',
      resource: `DepartmentRecord:${slug}`,
      resourceId: record.id,
      metadata: { title: record.title },
    },
  });

  res.status(201).json({ success: true, message: 'Department record saved.', data: { record } });
});

export const updateModuleRecord = asyncHandler(async (req, res) => {
  const existing = await prisma.departmentRecord.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ success: false, message: 'Record not found.' });

  const record = await prisma.departmentRecord.update({
    where: { id: existing.id },
    data: {
      title: req.body.title?.trim() ?? existing.title,
      category: req.body.category ?? existing.category,
      status: req.body.status ?? existing.status,
      priority: req.body.priority ?? existing.priority,
      detailsJson: req.body.detailsJson !== undefined ? req.body.detailsJson : existing.detailsJson,
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user.id,
      action: 'MODULE_RECORD_UPDATED',
      resource: `DepartmentRecord:${existing.moduleSlug}`,
      resourceId: record.id,
    },
  });

  res.status(200).json({ success: true, message: 'Record updated.', data: { record } });
});

export const deleteModuleRecord = asyncHandler(async (req, res) => {
  if (!['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'QUALITY_MANAGER', 'HR_MANAGER', 'INVENTORY_MANAGER', 'MAINTENANCE_MANAGER'].includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permission to archive or delete records.' });
  }
  const existing = await prisma.departmentRecord.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ success: false, message: 'Record not found.' });

  await prisma.departmentRecord.delete({ where: { id: existing.id } });
  await prisma.auditLog.create({
    data: {
      userId: req.user.id,
      action: 'MODULE_RECORD_DELETED',
      resource: `DepartmentRecord:${existing.moduleSlug}`,
      resourceId: existing.id,
      metadata: { referenceNo: existing.referenceNo },
    },
  });

  res.status(200).json({ success: true, message: 'Record deleted.' });
});

export const getPortalSummary = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const branchFilter = req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {};
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const [
    totalStaff,
    totalDepartments,
    activeDoctors,
    activePatients,
    todaysRegistrations,
    todaysAppointments,
    activeAdmissions,
    availableBeds,
    occupiedBeds,
    emergencyPatients,
    pendingDischarges,
    totalLabOrders,
    pendingLabs,
    completedLabs,
    radiologyCount,
    bloodUnits,
    medicines,
    batches,
    purchaseOrders,
    invoices,
    paymentsToday,
    expensesSum,
    claimsPending,
    ambulancesAvail,
    otCount,
    dialysisSessions,
    equipmentAlerts,
    refundsAgg,
    facilityAlerts,
    recentAudit,
  ] = await Promise.all([
    prisma.user.count({ where: { hospitalId, isActive: true, role: { notIn: ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'] } } }),
    prisma.department.count({ where: { hospitalId, isActive: true } }),
    prisma.staffProfile.count({ where: { isAvailable: true, user: { hospitalId, role: 'DOCTOR', isActive: true } } }),
    prisma.patient.count({ where: { hospitalId, ...branchFilter } }),
    prisma.patient.count({ where: { hospitalId, ...branchFilter, createdAt: { gte: todayStart } } }),
    prisma.appointment.count({ where: { branch: { hospitalId }, ...branchFilter, scheduledAt: { gte: todayStart } } }),
    prisma.ipdAdmission.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED'] } } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'AVAILABLE' } }),
    prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'OCCUPIED' } }),
    prisma.emergencyCase.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'ACTIVE' } }),
    prisma.ipdAdmission.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'DISCHARGE_PLANNED' } }),
    prisma.labOrder.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.labOrder.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING'] } } }),
    prisma.labOrder.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['VERIFIED', 'APPROVED'] } } }),
    prisma.radiologyOrder.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.bloodUnit.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'AVAILABLE' } }),
    prisma.pharmacyMedicine.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.pharmacyBatch.findMany({ where: { medicine: { branch: { hospitalId }, ...branchFilter } }, include: { medicine: true } }),
    prisma.purchaseOrder.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.invoice.findMany({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.payment.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter }, paidAt: { gte: todayStart }, isRefund: false } }),
    prisma.expense.aggregate({ _sum: { amount: true }, where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.insuranceClaim.count({ where: { patient: { hospitalId }, status: { in: ['PRE_AUTH_REQUESTED', 'SUBMITTED', 'UNDER_REVIEW'] } } }),
    prisma.ambulanceUnit.count({ where: { branch: { hospitalId }, ...branchFilter, status: 'AVAILABLE' } }),
    prisma.operationTheatre.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    prisma.departmentRecord.count({ where: { branch: { hospitalId }, ...branchFilter, moduleSlug: 'dialysis-management', status: 'ACTIVE' } }),
    prisma.assetEquipment.count({ where: { branch: { hospitalId }, ...branchFilter, OR: [{ condition: 'NEEDS_REPAIR' }, { status: { in: ['MAINTENANCE', 'OUT_OF_SERVICE'] } }] } }),
    prisma.refund.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter } } }),
    prisma.departmentRecord.count({ where: { branch: { hospitalId }, ...branchFilter, moduleSlug: { in: ['maintenance-requests', 'fire-safety-management'] }, status: 'ACTIVE' } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
  ]);

  const now = new Date();
  const totalStockUnits = batches.reduce((s, b) => s + b.quantity, 0);
  const lowStockCount = batches.filter((b) => b.quantity <= b.medicine.reorderLevel).length;
  const expiringCount = batches.filter((b) => new Date(b.expiryDate) <= new Date(now.getTime() + 60 * 86400000)).length;
  const inventoryValue = batches.reduce((s, b) => s + b.quantity * Number(b.medicine.unitPrice || 0), 0);

  const totalBilled = invoices.reduce((s, i) => s + Number(i.totalAmount || 0), 0);
  const totalCollected = invoices.reduce((s, i) => s + Number(i.paidAmount || 0), 0);
  const outstanding = Math.max(0, totalBilled - totalCollected);

  res.status(200).json({
    success: true,
    data: {
      portalId: req.params.portalId,
      dataSource: 'postgresql',
      metrics: {
        totalStaff,
        totalDepartments,
        activeDoctors,
        activePatients,
        todaysRegistrations,
        todaysAppointments,
        activeAdmissions,
        availableBeds,
        occupiedBeds,
        bedOccupancyPct: availableBeds + occupiedBeds > 0 ? Math.round((occupiedBeds / (availableBeds + occupiedBeds)) * 100) : 0,
        emergencyPatients,
        pendingDischarges,
        totalLabOrders,
        pendingLabs,
        completedLabs,
        radiologyCount,
        bloodUnits,
        medicines,
        totalStockUnits,
        lowStockCount,
        expiringCount,
        purchaseOrders,
        inventoryValue,
        todaysRevenue: Number(paymentsToday._sum.amount || 0),
        totalBilled,
        totalCollected,
        outstanding,
        expensesTotal: Number(expensesSum._sum.amount || 0),
        claimsPending,
        ambulancesAvail,
        otCount,
        dialysisSessions,
        equipmentAlerts,
        refundsTotal: Number(refundsAgg._sum.amount || 0),
        facilityAlerts,
      },
      recentActivity: recentAudit,
    },
  });
});

export const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: {
      OR: [{ userId: req.user.id }, { role: req.user.role }, { userId: null, role: null }],
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  res.status(200).json({ success: true, data: { notifications } });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notif = await prisma.notification.update({
    where: { id: req.params.id },
    data: { isRead: true },
  });
  res.status(200).json({ success: true, data: { notification: notif } });
});

export const listBloodBankUnits = asyncHandler(async (req, res) => {
  const units = await prisma.bloodUnit.findMany({
    where: { branch: { hospitalId: req.user.hospitalId } },
    orderBy: { expiresAt: 'asc' },
  });
  res.status(200).json({ success: true, data: { units } });
});

export const createBloodBankUnit = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;

  const existing = await prisma.bloodUnit.findUnique({ where: { bagNumber: req.body.bagNumber.trim().toUpperCase() } });
  if (existing) {
    return res.status(409).json({ success: false, message: `Blood bag ${req.body.bagNumber} already exists.` });
  }

  const unit = await prisma.bloodUnit.create({
    data: {
      branchId: targetBranch,
      bagNumber: req.body.bagNumber.trim().toUpperCase(),
      bloodGroup: req.body.bloodGroup,
      component: req.body.component,
      expiresAt: new Date(req.body.expiresAt),
      status: 'AVAILABLE',
    },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user.id,
      action: 'BLOOD_UNIT_ADDED',
      resource: 'BloodUnit',
      resourceId: unit.id,
      metadata: { bagNumber: unit.bagNumber, bloodGroup: unit.bloodGroup, component: unit.component },
    },
  });

  res.status(201).json({ success: true, message: 'Blood unit registered in bank.', data: { unit } });
});

export const updateBloodBankUnit = asyncHandler(async (req, res) => {
  const existing = await prisma.bloodUnit.findUnique({
    where: { id: req.params.id },
    include: { branch: { select: { hospitalId: true } } },
  });
  if (!existing || existing.branch.hospitalId !== req.user.hospitalId) {
    return res.status(404).json({ success: false, message: 'Blood unit not found.' });
  }

  const unit = await prisma.bloodUnit.update({
    where: { id: existing.id },
    data: { status: req.body.status },
  });

  await prisma.auditLog.create({
    data: {
      userId: req.user.id,
      action: `BLOOD_UNIT_${unit.status}`,
      resource: 'BloodUnit',
      resourceId: unit.id,
      metadata: { bagNumber: unit.bagNumber, status: unit.status },
    },
  });

  res.status(200).json({ success: true, message: `Blood unit status updated to ${unit.status}.`, data: { unit } });
});

export const listAmbulanceFleet = asyncHandler(async (req, res) => {
  const [ambulances, dispatches] = await Promise.all([
    prisma.ambulanceUnit.findMany({ where: { branch: { hospitalId: req.user.hospitalId } } }),
    prisma.ambulanceDispatch.findMany({ orderBy: { dispatchedAt: 'desc' }, take: 25 }),
  ]);
  res.status(200).json({ success: true, data: { ambulances, dispatches } });
});

export const listOperationTheatres = asyncHandler(async (req, res) => {
  const [theatres, surgeries] = await Promise.all([
    prisma.operationTheatre.findMany({ where: { branch: { hospitalId: req.user.hospitalId } } }),
    prisma.surgerySchedule.findMany({
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, ot: true },
      orderBy: { scheduledStart: 'asc' },
    }),
  ]);
  res.status(200).json({ success: true, data: { theatres, surgeries } });
});
