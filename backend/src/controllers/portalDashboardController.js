import { prisma } from '../config/database.js';
import { PORTAL_BY_KEY } from '../../../shared/portals.js';
import { ApiError, asyncHandler } from '../utils/http.js';

export const getPortalDashboard = asyncHandler(async (req, res) => {
  const key = req.params.portalKey;
  const portalMeta = PORTAL_BY_KEY[key];
  if (portalMeta) {
    const allowed = portalMeta.allowedRoles || [portalMeta.role];
    if (req.user.role !== 'SUPER_ADMIN' && !allowed.includes(req.user.role)) {
      throw new ApiError(403, `Role ${req.user.role} is not authorized for ${portalMeta.name}.`);
    }
  }
  const hId = req.user.hospitalId;

  const [
    branches,
    departments,
    usersCount,
    doctorsCount,
    nursesCount,
    patientsCount,
    appointments,
    admissions,
    beds,
    emergencies,
    labOrders,
    radOrders,
    medicines,
    batches,
    prescriptions,
    invoices,
    payments,
    claims,
    surgeries,
    inventoryItems,
    purchaseOrders,
    attendanceCount,
    leavePendingCount,
    auditLogs,
  ] = await Promise.all([
    prisma.branch.count({ where: { hospitalId: hId, isActive: true } }),
    prisma.department.findMany({ where: { hospitalId: hId, isActive: true }, include: { _count: { select: { staff: true, appointments: true } } } }),
    prisma.user.count({ where: { hospitalId: hId, isActive: true } }),
    prisma.staffProfile.count({ where: { user: { hospitalId: hId, role: 'DOCTOR', isActive: true } } }),
    prisma.staffProfile.count({ where: { user: { hospitalId: hId, role: 'NURSE', isActive: true } } }),
    prisma.patient.count({ where: { hospitalId: hId } }),
    prisma.appointment.findMany({
      where: { branch: { hospitalId: hId }, ...(key === 'PATIENT' && req.user.patient ? { patientId: req.user.patient.id } : {}) },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, doctor: { include: { user: { select: { firstName: true, lastName: true } } } }, department: { select: { name: true } } },
      orderBy: { scheduledAt: 'desc' },
      take: 25,
    }),
    prisma.ipdAdmission.findMany({
      where: { branch: { hospitalId: hId } },
      include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, bed: { include: { ward: true } } },
      orderBy: { admittedAt: 'desc' },
      take: 20,
    }),
    prisma.bed.findMany({ where: { ward: { branch: { hospitalId: hId } } } }),
    prisma.emergencyCase.findMany({ where: { branch: { hospitalId: hId } }, orderBy: { arrivedAt: 'desc' }, take: 15 }),
    prisma.labOrder.findMany({ where: { branch: { hospitalId: hId }, ...(key === 'PATIENT' && req.user.patient ? { patientId: req.user.patient.id } : {}) }, include: { test: true, patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { orderedAt: 'desc' }, take: 20 }),
    prisma.radiologyOrder.findMany({ where: { branch: { hospitalId: hId }, ...(key === 'PATIENT' && req.user.patient ? { patientId: req.user.patient.id } : {}) }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { orderedAt: 'desc' }, take: 20 }),
    prisma.medicine.count({ where: { branch: { hospitalId: hId } } }),
    prisma.pharmacyBatch.findMany({ where: { medicine: { branch: { hospitalId: hId } } }, include: { medicine: true } }),
    prisma.prescription.findMany({ where: { patient: { hospitalId: hId }, ...(key === 'PATIENT' && req.user.patient ? { patientId: req.user.patient.id } : {}) }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, items: { include: { medicine: true } } }, orderBy: { createdAt: 'desc' }, take: 15 }),
    prisma.invoice.findMany({ where: { branch: { hospitalId: hId }, ...(key === 'PATIENT' && req.user.patient ? { patientId: req.user.patient.id } : {}) }, include: { patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { issuedAt: 'desc' }, take: 30 }),
    prisma.payment.findMany({ where: { invoice: { branch: { hospitalId: hId } } }, orderBy: { paidAt: 'desc' }, take: 30 }),
    prisma.insuranceClaim.findMany({ where: { patient: { hospitalId: hId } }, include: { provider: true, patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { createdAt: 'desc' }, take: 15 }),
    prisma.surgery.findMany({ where: { ot: { branch: { hospitalId: hId } } }, include: { ot: true, patient: { select: { mrn: true, firstName: true, lastName: true } } }, orderBy: { scheduledStart: 'asc' }, take: 15 }),
    prisma.inventoryItem.findMany({ where: { branch: { hospitalId: hId } } }),
    prisma.purchaseOrder.count({ where: { branch: { hospitalId: hId } } }),
    prisma.attendance.count(),
    prisma.leaveRequest.count({ where: { status: 'PENDING' } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 10, include: { user: { select: { firstName: true, lastName: true, role: true } } } }),
  ]);

  const totalRevenue = payments.reduce((s, p) => s + Number(p.amount), 0);
  const outstanding = invoices.filter((i) => i.status !== 'PAID' && i.status !== 'REFUNDED').reduce((s, i) => s + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0);
  const availableBeds = beds.filter((b) => b.status === 'AVAILABLE').length;
  const occupiedBeds = beds.filter((b) => b.status === 'OCCUPIED').length;
  const activeAdmissions = admissions.filter((a) => a.status !== 'DISCHARGED').length;
  const lowStockMeds = batches.filter((b) => b.quantity <= b.medicine.reorderLevel).length;
  const lowStockInv = inventoryItems.filter((i) => i.stockQty <= i.reorderLevel).length;

  const cardsByPortal = {
    SUPER_ADMIN: [
      { label: 'Hospital Branches', value: branches },
      { label: 'Total Users', value: usersCount },
      { label: 'Departments', value: departments.length },
      { label: 'Total Patients', value: patientsCount },
      { label: 'Total Revenue', value: `₹${totalRevenue.toLocaleString()}` },
      { label: 'Available Beds', value: availableBeds },
    ],
    HOSPITAL_ADMIN: [
      { label: 'Departments', value: departments.length },
      { label: 'Doctors / Nurses', value: `${doctorsCount} / ${nursesCount}` },
      { label: 'Patients', value: patientsCount },
      { label: 'Active Admissions', value: activeAdmissions },
      { label: 'Pending Bills', value: `₹${outstanding.toLocaleString()}` },
      { label: 'Low Stock Alerts', value: lowStockMeds + lowStockInv },
    ],
    PATIENT: [
      { label: 'My Appointments', value: appointments.length },
      { label: 'Prescriptions', value: prescriptions.length },
      { label: 'Lab Orders', value: labOrders.length },
      { label: 'Radiology Scans', value: radOrders.length },
      { label: 'Pending Balance', value: `₹${outstanding.toLocaleString()}` },
    ],
    RECEPTION: [
      { label: 'Registered Patients', value: patientsCount },
      { label: 'Appointments', value: appointments.length },
      { label: 'Checked-In Queue', value: appointments.filter((a) => a.status === 'CHECKED_IN').length },
      { label: 'Available Beds', value: availableBeds },
    ],
    DOCTOR: [
      { label: 'Scheduled / Waiting', value: appointments.filter((a) => ['SCHEDULED', 'CHECKED_IN'].includes(a.status)).length },
      { label: 'Completed Visits', value: appointments.filter((a) => a.status === 'COMPLETED').length },
      { label: 'Active Admissions', value: activeAdmissions },
      { label: 'Pending Lab Orders', value: labOrders.filter((l) => l.status !== 'RELEASED').length },
    ],
    NURSE: [
      { label: 'Assigned Inpatients', value: activeAdmissions },
      { label: 'Available Beds', value: availableBeds },
      { label: 'Emergency Active', value: emergencies.filter((e) => e.status === 'ACTIVE' || e.status === 'IN_TREATMENT').length },
      { label: 'Pending Prescriptions', value: prescriptions.filter((p) => p.status === 'PENDING').length },
    ],
    EMERGENCY_IPD: [
      { label: 'Total ER Cases', value: emergencies.length },
      { label: 'Active ER Triage', value: emergencies.filter((e) => ['TRIAGED', 'ACTIVE', 'IN_TREATMENT'].includes(e.status)).length },
      { label: 'Active Admissions', value: activeAdmissions },
      { label: 'Occupied Beds', value: occupiedBeds },
      { label: 'Available Beds', value: availableBeds },
    ],
    DIAGNOSTICS: [
      { label: 'Total Lab Orders', value: labOrders.length },
      { label: 'Pending Lab Tests', value: labOrders.filter((l) => l.status !== 'RELEASED').length },
      { label: 'Radiology Orders', value: radOrders.length },
      { label: 'Pending Imaging', value: radOrders.filter((r) => r.status !== 'RELEASED').length },
      { label: 'Released Reports', value: labOrders.filter((l) => l.status === 'RELEASED').length + radOrders.filter((r) => r.status === 'RELEASED').length },
    ],
    FINANCE_ADMIN: [
      { label: 'Total Collections', value: `₹${totalRevenue.toLocaleString()}` },
      { label: 'Outstanding Due', value: `₹${outstanding.toLocaleString()}` },
      { label: 'Insurance Claims', value: claims.length },
      { label: 'Inventory Alerts', value: lowStockInv },
      { label: 'Purchase Orders', value: purchaseOrders },
      { label: 'Pending Leaves', value: leavePendingCount },
    ],
    OPERATIONS_ANALYTICS: [
      { label: 'Scheduled Surgeries', value: surgeries.filter((s) => s.status === 'SCHEDULED').length },
      { label: 'Completed Surgeries', value: surgeries.filter((s) => s.status === 'COMPLETED').length },
      { label: 'Bed Occupancy', value: `${beds.length ? Math.round((occupiedBeds / beds.length) * 100) : 0}%` },
      { label: 'Available Beds', value: availableBeds },
      { label: 'Total Patients', value: patientsCount },
      { label: 'Hospital Revenue', value: `₹${totalRevenue.toLocaleString()}` },
    ],
    OPD: [
      { label: 'Total OPD Queue', value: appointments.length },
      { label: 'Waiting Patients', value: appointments.filter((a) => a.status === 'CHECKED_IN').length },
      { label: 'Doctors Active', value: doctorsCount },
      { label: 'Completed Today', value: appointments.filter((a) => a.status === 'COMPLETED').length },
    ],
    IPD: [
      { label: 'Active Admissions', value: activeAdmissions },
      { label: 'Occupied Beds', value: occupiedBeds },
      { label: 'Available Beds', value: availableBeds },
      { label: 'Discharged Total', value: admissions.filter((a) => a.status === 'DISCHARGED').length },
    ],
    EMERGENCY: [
      { label: 'Total ER Cases', value: emergencies.length },
      { label: 'Active / In Treatment', value: emergencies.filter((e) => ['ACTIVE', 'IN_TREATMENT'].includes(e.status)).length },
      { label: 'ER Doctors', value: doctorsCount },
      { label: 'Available Beds', value: availableBeds },
    ],
    LABORATORY: [
      { label: 'Total Lab Orders', value: labOrders.length },
      { label: 'Pending Collection/Process', value: labOrders.filter((l) => l.status !== 'RELEASED').length },
      { label: 'Released Reports', value: labOrders.filter((l) => l.status === 'RELEASED').length },
    ],
    RADIOLOGY: [
      { label: 'Total Imaging Orders', value: radOrders.length },
      { label: 'Pending Scans', value: radOrders.filter((r) => r.status !== 'RELEASED').length },
      { label: 'Released Impressions', value: radOrders.filter((r) => r.status === 'RELEASED').length },
    ],
    PHARMACY: [
      { label: 'Medicine Catalog', value: medicines },
      { label: 'Pending Rx Orders', value: prescriptions.filter((p) => p.status === 'PENDING').length },
      { label: 'Total Stock Units', value: batches.reduce((s, b) => s + b.quantity, 0) },
      { label: 'Low Stock Alerts', value: lowStockMeds },
    ],
    BILLING: [
      { label: 'Total Invoices', value: invoices.length },
      { label: 'Total Collections', value: `₹${totalRevenue.toLocaleString()}` },
      { label: 'Outstanding Due', value: `₹${outstanding.toLocaleString()}` },
      { label: 'Payments Recorded', value: payments.length },
    ],
    INSURANCE: [
      { label: 'Total Claims', value: claims.length },
      { label: 'Submitted / Review', value: claims.filter((c) => ['SUBMITTED', 'UNDER_REVIEW'].includes(c.status)).length },
      { label: 'Approved / Settled', value: claims.filter((c) => ['APPROVED', 'SETTLED'].includes(c.status)).length },
    ],
    OPERATION_THEATRE: [
      { label: 'Scheduled Surgeries', value: surgeries.filter((s) => s.status === 'SCHEDULED').length },
      { label: 'In Progress / Recovery', value: surgeries.filter((s) => ['IN_PROGRESS', 'RECOVERY'].includes(s.status)).length },
      { label: 'Completed', value: surgeries.filter((s) => s.status === 'COMPLETED').length },
    ],
    WARD_BED: [
      { label: 'Total Beds', value: beds.length },
      { label: 'Available', value: availableBeds },
      { label: 'Occupied', value: occupiedBeds },
      { label: 'Cleaning / Maint', value: beds.filter((b) => ['CLEANING', 'MAINTENANCE'].includes(b.status)).length },
    ],
    INVENTORY: [
      { label: 'Inventory Items', value: inventoryItems.length },
      { label: 'Total Stock Units', value: inventoryItems.reduce((s, i) => s + i.stockQty, 0) },
      { label: 'Low Stock Items', value: lowStockInv },
      { label: 'Purchase Orders', value: purchaseOrders },
    ],
    HR: [
      { label: 'Total Staff Profiles', value: doctorsCount + nursesCount + 13 },
      { label: 'Attendance Logged', value: attendanceCount },
      { label: 'Pending Leave Requests', value: leavePendingCount },
    ],
    ANALYTICS: [
      { label: 'Total Patients', value: patientsCount },
      { label: 'Appointments', value: appointments.length },
      { label: 'Bed Occupancy', value: `${beds.length ? Math.round((occupiedBeds / beds.length) * 100) : 0}%` },
      { label: 'Hospital Revenue', value: `₹${totalRevenue.toLocaleString()}` },
    ],
  };

  res.json({
    success: true,
    data: {
      portalKey: key,
      cards: cardsByPortal[key] || cardsByPortal.SUPER_ADMIN,
      chartData: departments.map((d) => ({ name: d.code, staff: d._count.staff, appointments: d._count.appointments })),
      recentAppointments: appointments.slice(0, 8),
      recentInvoices: invoices.slice(0, 8),
      recentAudit: auditLogs.slice(0, 8),
    },
  });
});
