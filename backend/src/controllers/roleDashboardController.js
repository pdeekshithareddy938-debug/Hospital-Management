import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { PORTAL_LOGIN_CONFIG, USER_ROLES } from '../config/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { resolveOrLinkPatientForUser } from '../utils/patientAccount.js';

export const getRoleDashboard = asyncHandler(async (req, res) => {
  const portalKey = String(req.params.portalKey || '').toUpperCase();
  const portalSpec = PORTAL_LOGIN_CONFIG[portalKey];
  if (!portalSpec) {
    throw new ApiError(404, 'Unknown portal dashboard key.');
  }

  const isSuperAdmin = req.user.role === USER_ROLES.SUPER_ADMIN;
  if (!isSuperAdmin && !portalSpec.allowedRoles.includes(req.user.role)) {
    throw new ApiError(403, `Role ${req.user.role} is not authorized to access ${portalSpec.label} metrics.`);
  }

  const { hospitalId, branchId } = resolveTenantScope(req);
  const branchFilter = req.user.role === USER_ROLES.BRANCH_ADMIN && branchId ? { branchId } : {};
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const notifications = await prisma.notification.findMany({
    where: { OR: [{ userId: req.user.id }, { role: req.user.role }, { userId: null, role: null }] },
    orderBy: { createdAt: 'desc' },
    take: 8,
  });

  if (portalKey === 'SUPER_ADMIN') {
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);
    const sixMonthsAgo = new Date(todayStart.getFullYear(), todayStart.getMonth() - 5, 1);

    const [
      totalPatients,
      totalDoctors,
      totalNurses,
      totalStaff,
      totalDepartments,
      appointments,
      todaysAppointments,
      admissions,
      availableBeds,
      occupiedBeds,
      paymentsSum,
      todaysRevenueAgg,
      monthlyRevenueAgg,
      pendingInvoices,
      expensesSum,
      departments,
      hospitalActivity,
      recentPaymentsList,
      recentExpensesList,
      recentPatientsList,
      appointmentStatuses,
      wardsList,
      emergencyCases,
      scheduledSurgeries,
      pendingLabs,
      pendingRad,
      pharmacyBatches,
      invItems,
      totalInvoices,
    ] = await Promise.all([
      prisma.patient.count({ where: { hospitalId, ...branchFilter } }),
      prisma.user.count({ where: { hospitalId, role: 'DOCTOR', isActive: true } }),
      prisma.user.count({ where: { hospitalId, role: 'NURSE', isActive: true } }),
      prisma.user.count({ where: { hospitalId, isActive: true, role: { notIn: ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'] } } }),
      prisma.department.count({ where: { hospitalId, isActive: true } }),
      prisma.appointment.count({ where: { branch: { hospitalId }, ...branchFilter } }),
      prisma.appointment.count({ where: { branch: { hospitalId }, ...branchFilter, scheduledAt: { gte: todayStart } } }),
      prisma.ipdAdmission.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED'] } } }),
      prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'AVAILABLE' } }),
      prisma.bed.count({ where: { ward: { branch: { hospitalId }, ...branchFilter }, status: 'OCCUPIED' } }),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter }, isRefund: false } }),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter }, paidAt: { gte: todayStart }, isRefund: false } }),
      prisma.payment.aggregate({ _sum: { amount: true }, where: { invoice: { branch: { hospitalId }, ...branchFilter }, paidAt: { gte: monthStart }, isRefund: false } }),
      prisma.invoice.findMany({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['PENDING', 'PARTIALLY_PAID'] } }, select: { totalAmount: true, paidAmount: true } }),
      prisma.expense.aggregate({ _sum: { amount: true }, where: { branch: { hospitalId }, ...branchFilter } }),
      prisma.department.findMany({
        where: { hospitalId, isActive: true },
        include: { _count: { select: { staff: true, appointments: true, wards: true } } },
        take: 12,
      }),
      prisma.auditLog.findMany({
        include: { user: { select: { email: true, role: true, firstName: true, lastName: true } } },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      prisma.payment.findMany({
        where: { invoice: { branch: { hospitalId }, ...branchFilter }, paidAt: { gte: sixMonthsAgo }, isRefund: false },
        select: { paidAt: true, amount: true },
      }),
      prisma.expense.findMany({
        where: { branch: { hospitalId }, ...branchFilter, incurredAt: { gte: sixMonthsAgo } },
        select: { incurredAt: true, amount: true },
      }),
      prisma.patient.findMany({
        where: { hospitalId, ...branchFilter, createdAt: { gte: sixMonthsAgo } },
        select: { createdAt: true },
      }),
      prisma.appointment.groupBy({
        by: ['status'],
        where: { branch: { hospitalId }, ...branchFilter },
        _count: { _all: true },
      }),
      prisma.ward.findMany({
        where: { branch: { hospitalId }, ...branchFilter },
        include: { beds: { select: { status: true } } },
      }),
      prisma.emergencyCase.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ACTIVE', 'IN_TREATMENT'] } } }),
      prisma.surgerySchedule.count({ where: { ot: { branch: { hospitalId }, ...branchFilter }, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } }),
      prisma.labOrder.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING'] } } }),
      prisma.radiologyOrder.count({ where: { branch: { hospitalId }, ...branchFilter, status: { in: ['ORDERED', 'PROCESSING'] } } }),
      prisma.pharmacyBatch.findMany({ where: { medicine: { branch: { hospitalId }, ...branchFilter } }, include: { medicine: { select: { reorderLevel: true } } } }),
      prisma.inventoryItem.findMany({ where: { branch: { hospitalId }, ...branchFilter }, select: { stockQty: true, reorderLevel: true } }),
      prisma.invoice.count({ where: { branch: { hospitalId }, ...branchFilter } }),
    ]);

    const expiryThreshold = new Date(todayStart.getTime() + 60 * 86400000);
    const pharmacyStockAlerts = pharmacyBatches.filter(
      (b) => new Date(b.expiryDate) <= expiryThreshold || b.quantity <= (b.medicine?.reorderLevel || 20)
    ).length;
    const inventoryAlerts = invItems.filter((i) => i.stockQty <= i.reorderLevel).length;

    const pendingPayments = pendingInvoices.reduce(
      (s, i) => s + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)),
      0
    );

    const monthBuckets = Array.from({ length: 6 }, (_, idx) => {
      const d = new Date(todayStart.getFullYear(), todayStart.getMonth() - (5 - idx), 1);
      return {
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleString('en-US', { month: 'short' }),
        revenue: 0,
        expenses: 0,
        registrations: 0,
      };
    });
    const bucketMap = Object.fromEntries(monthBuckets.map((b) => [b.key, b]));
    for (const p of recentPaymentsList) {
      const dt = new Date(p.paidAt);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (bucketMap[k]) bucketMap[k].revenue += Number(p.amount);
    }
    for (const ex of recentExpensesList) {
      const dt = new Date(ex.incurredAt);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (bucketMap[k]) bucketMap[k].expenses += Number(ex.amount);
    }
    for (const pat of recentPatientsList) {
      const dt = new Date(pat.createdAt);
      const k = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      if (bucketMap[k]) bucketMap[k].registrations += 1;
    }

    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        metrics: {
          totalPatients,
          totalDoctors,
          totalNurses,
          totalStaff,
          totalEmployees: totalStaff,
          totalDepartments,
          appointments,
          todaysAppointments,
          admissions,
          availableBeds,
          occupiedBeds,
          revenue: Number(paymentsSum._sum.amount || 0),
          todaysRevenue: Number(todaysRevenueAgg._sum.amount || 0),
          monthlyRevenue: Number(monthlyRevenueAgg._sum.amount || 0),
          pendingPayments,
          expenses: Number(expensesSum._sum.amount || 0),
          emergencyCases,
          scheduledSurgeries,
          pendingInvestigations: pendingLabs + pendingRad,
          pharmacyStockAlerts,
          inventoryAlerts,
          totalInvoices,
        },
        revenueTrend: monthBuckets.map(({ label, revenue, expenses }) => ({ label, revenue, expenses })),
        patientRegistrationTrend: monthBuckets.map(({ label, registrations }) => ({ label, registrations })),
        appointmentStats: appointmentStatuses.map((s) => ({ status: s.status, count: s._count._all })),
        wardOccupancy: wardsList.map((w) => ({
          name: w.name,
          occupied: w.beds.filter((b) => b.status === 'OCCUPIED').length,
          available: w.beds.filter((b) => b.status === 'AVAILABLE').length,
          maintenance: w.beds.filter((b) => b.status === 'MAINTENANCE').length,
        })),
        departmentPerformance: departments.map((d) => ({
          id: d.id,
          code: d.code,
          name: d.name,
          category: d.category,
          staffCount: d._count.staff,
          appointmentCount: d._count.appointments,
          wardCount: d._count.wards,
        })),
        hospitalActivity,
        notifications,
      },
    });
  }

  if (portalKey === 'DOCTOR') {
    const staffProfile = await prisma.staffProfile.findUnique({ where: { userId: req.user.id } });
    const doctorFilter = staffProfile ? { doctorId: staffProfile.id } : {};

    const [
      todaysAppointmentsList,
      pendingConsultations,
      completedConsultations,
      pendingLabReports,
      followUps,
      emergencyAlerts,
      criticalLabs,
      recentPrescriptions,
      recentLabReports,
      recentMedicalHistory,
    ] = await Promise.all([
      prisma.appointment.findMany({
        where: { branch: { hospitalId }, ...doctorFilter, scheduledAt: { gte: todayStart } },
        include: { patient: { select: { id: true, mrn: true, firstName: true, lastName: true, phone: true } }, department: { select: { name: true } } },
        orderBy: { tokenNumber: 'asc' },
        take: 15,
      }),
      prisma.appointment.count({
        where: { branch: { hospitalId }, ...doctorFilter, status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] } },
      }),
      prisma.opdVisit.count({ where: { patient: { hospitalId }, ...doctorFilter } }),
      prisma.labOrder.count({ where: { branch: { hospitalId }, status: { in: ['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING'] } } }),
      prisma.opdVisit.findMany({
        where: { patient: { hospitalId }, ...doctorFilter, followUpDate: { gte: todayStart } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { followUpDate: 'asc' },
        take: 10,
      }),
      prisma.emergencyCase.findMany({
        where: { branch: { hospitalId }, status: 'ACTIVE' },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { arrivedAt: 'desc' },
        take: 6,
      }),
      prisma.labOrder.findMany({
        where: { branch: { hospitalId }, isCritical: true },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { orderedAt: 'desc' },
        take: 6,
      }),
      prisma.prescription.findMany({
        where: { patient: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, items: true },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.labOrder.findMany({
        where: { branch: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { orderedAt: 'desc' },
        take: 8,
      }),
      prisma.medicalRecord.findMany({
        where: { patient: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { recordedAt: 'desc' },
        take: 8,
      }),
    ]);

    const assignedPatientIds = new Set(todaysAppointmentsList.map((a) => a.patientId));
    const totalPatients = assignedPatientIds.size || (await prisma.patient.count({ where: { hospitalId } }));

    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        metrics: {
          todaysAppointments: todaysAppointmentsList.length,
          assignedPatients: totalPatients,
          pendingConsultations,
          completedConsultations,
          pendingLabReports,
          followUpAppointments: followUps.length,
          patientAlerts: emergencyAlerts.length + criticalLabs.length,
        },
        appointments: todaysAppointmentsList,
        followUps,
        prescriptions: recentPrescriptions,
        labReports: recentLabReports,
        medicalHistory: recentMedicalHistory,
        alerts: [
          ...emergencyAlerts.map((e) => ({ id: e.id, type: 'EMERGENCY', title: `${e.triageLevel}: ${e.chiefComplaint}`, patient: e.patient ? `${e.patient.firstName} ${e.patient.lastName}` : e.walkInName || 'Walk-in', at: e.arrivedAt })),
          ...criticalLabs.map((l) => ({ id: l.id, type: 'CRITICAL_LAB', title: `Critical ${l.testName} (${l.resultValue || 'Pending'})`, patient: l.patient ? `${l.patient.firstName} ${l.patient.lastName}` : '-', at: l.orderedAt })),
        ],
        notifications,
      },
    });
  }

  if (portalKey === 'NURSE') {
    const [
      nurseProfile,
      activeAdmissions,
      wards,
      pendingPrescriptions,
      recentMeds,
      emergencyAlerts,
      icuAlerts,
      nurseTasksAll,
      recentVitals,
      doctorInstructions,
      nurseAuditActivity,
    ] = await Promise.all([
      prisma.staffProfile.findUnique({ where: { userId: req.user.id }, include: { department: true } }),
      prisma.ipdAdmission.findMany({
        where: { branch: { hospitalId }, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] } },
        include: {
          patient: {
            select: {
              id: true,
              mrn: true,
              firstName: true,
              lastName: true,
              allergies: true,
              vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 1 },
            },
          },
          attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          bed: { include: { ward: { select: { id: true, name: true, code: true } }, room: { select: { roomNumber: true } } } },
        },
        orderBy: { admittedAt: 'desc' },
        take: 25,
      }),
      prisma.ward.findMany({
        where: { branch: { hospitalId } },
        include: { beds: { select: { status: true } } },
      }),
      prisma.prescription.findMany({
        where: { patient: { hospitalId }, status: { in: ['PENDING', 'PARTIAL', 'DISPENSED'] } },
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true } },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
      prisma.medicationAdministration.findMany({
        where: { patient: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { administeredAt: 'desc' },
        take: 10,
      }),
      prisma.emergencyCase.findMany({
        where: { branch: { hospitalId }, status: 'ACTIVE' },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { arrivedAt: 'desc' },
        take: 8,
      }),
      prisma.icuObservation.findMany({
        where: { admission: { branch: { hospitalId } }, alertFlag: true },
        include: { admission: { include: { patient: { select: { mrn: true, firstName: true, lastName: true } } } } },
        orderBy: { recordedAt: 'desc' },
        take: 8,
      }),
      prisma.departmentRecord.findMany({
        where: { branch: { hospitalId }, moduleSlug: { in: ['nurse-tasks', 'nursing-management', 'vital-signs'] } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.vitalSigns.findMany({
        where: { patient: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { recordedAt: 'desc' },
        take: 12,
      }),
      prisma.treatmentPlan.findMany({
        where: { patient: { hospitalId }, status: 'ACTIVE' },
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      prisma.auditLog.findMany({
        where: { action: { in: ['VITALS_RECORDED', 'ABNORMAL_VITAL_ALERT', 'MEDICATION_ADMINISTERED', 'NURSING_TASK_COMPLETED', 'NURSE_HANDOVER'] } },
        include: { user: { select: { firstName: true, lastName: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const totalOccupiedBeds = wards.reduce((sum, w) => sum + w.beds.filter((b) => b.status === 'OCCUPIED').length, 0);
    const totalAvailableBeds = wards.reduce((sum, w) => sum + w.beds.filter((b) => b.status === 'AVAILABLE').length, 0);
    const pendingTasksList = nurseTasksAll.filter((t) => ['ACTIVE', 'PENDING', 'IN_PROGRESS', 'DELAYED'].includes(t.status));
    const completedTasksCount = nurseTasksAll.filter((t) => t.status === 'COMPLETED').length;
    const sixHoursAgo = Date.now() - 6 * 3600 * 1000;
    const pendingVitalRecordings = activeAdmissions.filter((adm) => {
      const latest = adm.patient?.vitalSigns?.[0];
      return !latest || new Date(latest.recordedAt).getTime() < sixHoursAgo;
    }).length;
    const abnormalVitalsCount = recentVitals.filter(
      (v) => (v.spo2 && v.spo2 < 92) || (v.bpSystolic && (v.bpSystolic >= 160 || v.bpSystolic <= 85)) || (v.temperature && Number(v.temperature) >= 38.4),
    ).length;

    const currentWardName = activeAdmissions[0]?.bed?.ward?.name || wards[0]?.name || 'General & Critical Ward';
    const medicationTasksDue = pendingPrescriptions.reduce((sum, rx) => sum + Math.max(rx.items?.length || 1, 1), 0);
    const nurseNotifs = notifications.filter((n) => !n.role || n.role === 'NURSE' || n.severity === 'CRITICAL');

    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        metrics: {
          assignedPatients: activeAdmissions.length,
          totalAssignedPatients: activeAdmissions.length,
          assignedWards: wards.length,
          currentWard: currentWardName,
          occupiedBeds: totalOccupiedBeds,
          availableBeds: totalAvailableBeds,
          pendingMedicationTasks: medicationTasksDue,
          medicationTasksDue,
          pendingNursingTasks: pendingTasksList.length,
          completedNursingTasks: completedTasksCount,
          patientVitalAlerts: emergencyAlerts.length + icuAlerts.length + abnormalVitalsCount,
          patientsRequiringAttention: emergencyAlerts.length + icuAlerts.length + abnormalVitalsCount,
          pendingVitalRecordings,
          doctorInstructionsCount: doctorInstructions.length,
          nursingTasks: pendingTasksList.length,
          shiftInfo: nurseProfile?.shiftPattern || 'DAY',
        },
        shiftDetails: {
          employeeCode: nurseProfile?.employeeCode || 'NUR-SHIFT',
          designation: nurseProfile?.designation || 'Registered Staff Nurse',
          department: nurseProfile?.department?.name || 'General & Critical Nursing',
          shiftPattern: nurseProfile?.shiftPattern || 'DAY',
        },
        admissions: activeAdmissions,
        wards: wards.map((w) => ({
          id: w.id,
          name: w.name,
          wardType: w.wardType,
          floor: w.floor,
          totalBeds: w.beds.length,
          occupiedBeds: w.beds.filter((b) => b.status === 'OCCUPIED').length,
          availableBeds: w.beds.filter((b) => b.status === 'AVAILABLE').length,
        })),
        recentMedications: recentMeds,
        medSchedule: pendingPrescriptions.flatMap((rx) =>
          (rx.items?.length ? rx.items : [{ medicineName: 'Active Order', dosage: 'As ordered', frequency: 'BID' }]).map((item, idx) => ({
            id: `${rx.id}-${idx}`,
            rxNumber: rx.rxNumber,
            patientName: `${rx.patient?.firstName || ''} ${rx.patient?.lastName || ''}`.trim(),
            mrn: rx.patient?.mrn,
            medicineName: item.medicineName,
            dosage: item.dosage,
            frequency: item.frequency,
          })),
        ),
        nursingRecords: pendingTasksList.slice(0, 8),
        nursingSchedule: pendingTasksList.slice(0, 8),
        vitalSigns: recentVitals,
        doctorInstructions,
        alerts: [
          ...emergencyAlerts.map((e) => ({ id: e.id, type: 'EMERGENCY', title: `${e.triageLevel}: ${e.chiefComplaint}`, patient: e.patient ? `${e.patient.firstName} ${e.patient.lastName}` : e.walkInName || 'ER Intake', at: e.arrivedAt })),
          ...icuAlerts.map((i) => ({ id: i.id, type: 'ICU_ALERT', title: i.nursingNotes || `ICU Vital Alert (SpO2 ${i.spo2 ?? '-'}%)`, patient: i.admission?.patient ? `${i.admission.patient.firstName} ${i.admission.patient.lastName}` : '-', at: i.recordedAt })),
        ],
        recentActivity: nurseAuditActivity,
        notifications: nurseNotifs,
      },
    });
  }

  if (portalKey === 'RECEPTION') {
    const [
      totalRegisteredPatients,
      todaysRegistrations,
      todaysAppointmentsList,
      activeTokens,
      availableDoctors,
      admissionRequests,
      availableBeds,
      occupiedBeds,
      recentRegistrations,
      completedToday,
      cancelledToday,
      walkInsToday,
      recentActivity,
    ] = await Promise.all([
      prisma.patient.count({ where: { hospitalId } }),
      prisma.patient.count({ where: { hospitalId, createdAt: { gte: todayStart } } }),
      prisma.appointment.findMany({
        where: { branch: { hospitalId }, scheduledAt: { gte: todayStart } },
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true, phone: true } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          department: { select: { name: true } },
        },
        orderBy: { tokenNumber: 'asc' },
        take: 25,
      }),
      prisma.appointment.findMany({
        where: { branch: { hospitalId }, status: { in: ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'] } },
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true } },
          doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          department: { select: { name: true } },
        },
        orderBy: [{ status: 'asc' }, { tokenNumber: 'asc' }],
        take: 20,
      }),
      prisma.staffProfile.findMany({
        where: { isAvailable: true, user: { hospitalId, role: 'DOCTOR', isActive: true } },
        include: { user: { select: { firstName: true, lastName: true } }, department: { select: { name: true } } },
      }),
      prisma.ipdAdmission.findMany({
        where: { branch: { hospitalId }, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED'] } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, bed: true },
        orderBy: { admittedAt: 'desc' },
        take: 10,
      }),
      prisma.bed.count({ where: { ward: { branch: { hospitalId } }, status: 'AVAILABLE' } }),
      prisma.bed.count({ where: { ward: { branch: { hospitalId } }, status: 'OCCUPIED' } }),
      prisma.patient.findMany({
        where: { hospitalId },
        select: { id: true, mrn: true, firstName: true, lastName: true, phone: true, gender: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      prisma.appointment.count({ where: { branch: { hospitalId }, status: 'COMPLETED', scheduledAt: { gte: todayStart } } }),
      prisma.appointment.count({ where: { branch: { hospitalId }, status: 'CANCELLED', scheduledAt: { gte: todayStart } } }),
      prisma.appointment.count({ where: { branch: { hospitalId }, bookingSource: 'WALK_IN', scheduledAt: { gte: todayStart } } }),
      prisma.auditLog.findMany({
        where: { action: { in: ['PATIENT_REGISTERED', 'PATIENT_CHECKED_IN', 'WALK_IN_REGISTERED', 'APPOINTMENT_RESCHEDULED', 'EMERGENCY_INTAKE_REGISTERED', 'DISCHARGE_COORDINATION_REQUESTED'] } },
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
    ]);

    const waitingCount = activeTokens.filter((t) => ['SCHEDULED', 'CONFIRMED'].includes(t.status)).length;
    const checkedInCount = activeTokens.filter((t) => ['CHECKED_IN', 'IN_CONSULTATION'].includes(t.status)).length;

    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        metrics: {
          totalRegisteredPatients,
          todaysRegistrations,
          todaysAppointments: todaysAppointmentsList.length,
          waitingPatients: waitingCount,
          checkedInPatients: checkedInCount,
          completedAppointments: completedToday,
          cancelledAppointments: cancelledToday,
          walkInPatients: walkInsToday,
          activeTokens: activeTokens.length,
          availableDoctors: availableDoctors.length,
          admissionRequests: admissionRequests.length,
          availableBeds,
          occupiedBeds,
        },
        todaysAppointmentsList,
        tokenQueue: activeTokens,
        doctors: availableDoctors,
        admissions: admissionRequests,
        recentRegistrations,
        recentActivity,
        notifications,
      },
    });
  }

  if (portalKey === 'BILLING') {
    const monthStart = new Date(todayStart.getFullYear(), todayStart.getMonth(), 1);
    const [invoicesAll, paymentsAll, claims, pendingRefundReqs, approvedRefunds, expensesAll] = await Promise.all([
      prisma.invoice.findMany({
        where: { branch: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } } },
        orderBy: { issuedAt: 'desc' },
        take: 200,
      }),
      prisma.payment.findMany({
        where: { invoice: { branch: { hospitalId } }, isRefund: false },
        include: { invoice: { select: { invoiceNo: true, patient: { select: { mrn: true, firstName: true, lastName: true } } } } },
        orderBy: { paidAt: 'desc' },
        take: 200,
      }),
      prisma.insuranceClaim.findMany({
        where: { patient: { hospitalId } },
        include: { patient: { select: { mrn: true, firstName: true, lastName: true } }, provider: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.departmentRecord.findMany({
        where: { branch: { hospitalId }, moduleSlug: 'billing-refund-requests', status: 'PENDING_APPROVAL' },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.refund.findMany({
        where: { invoice: { branch: { hospitalId } } },
        orderBy: { refundedAt: 'desc' },
        take: 15,
      }),
      prisma.expense.findMany({
        where: { branch: { hospitalId } },
        orderBy: { incurredAt: 'desc' },
        take: 150,
      }),
    ]);

    const totalRevenue = paymentsAll.reduce((s, p) => s + Number(p.amount), 0);
    const todaysRevenue = paymentsAll.filter((p) => new Date(p.paidAt) >= todayStart).reduce((s, p) => s + Number(p.amount), 0);
    const monthlyRevenue = paymentsAll.filter((p) => new Date(p.paidAt) >= monthStart).reduce((s, p) => s + Number(p.amount), 0);

    const paidInvoicesList = invoicesAll.filter((i) => i.status === 'PAID');
    const pendingInvoicesList = invoicesAll.filter((i) => i.status === 'PENDING');
    const partialInvoicesList = invoicesAll.filter((i) => i.status === 'PARTIALLY_PAID');
    const overdueInvoicesList = invoicesAll.filter((i) => {
      const due = i.lineItems?.dueDate ? new Date(i.lineItems.dueDate) : null;
      return due && due.getTime() < Date.now() && ['PENDING', 'PARTIALLY_PAID'].includes(i.status) && Number(i.totalAmount) > Number(i.paidAmount);
    });
    const openBalanceInvoices = invoicesAll.filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status));
    const outstandingBalances = openBalanceInvoices.reduce((s, i) => s + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0);
    const totalExpenses = expensesAll.reduce((s, e) => s + Number(e.amount), 0);

    // Charts
    const dailyMap = new Map();
    for (let d = 6; d >= 0; d--) {
      const dt = new Date(Date.now() - d * 86400000).toISOString().slice(0, 10);
      dailyMap.set(dt, 0);
    }
    for (const p of paymentsAll) {
      const key = new Date(p.paidAt).toISOString().slice(0, 10);
      if (dailyMap.has(key)) dailyMap.set(key, Number((dailyMap.get(key) + Number(p.amount)).toFixed(2)));
    }
    const dailyRevenueChart = Array.from(dailyMap.entries()).map(([date, revenue]) => ({ date: date.slice(5), revenue }));

    const monthlyMap = new Map();
    for (const p of paymentsAll) {
      const mKey = new Date(p.paidAt).toISOString().slice(0, 7);
      monthlyMap.set(mKey, Number(((monthlyMap.get(mKey) || 0) + Number(p.amount)).toFixed(2)));
    }
    const monthlyRevenueChart = Array.from(monthlyMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, revenue]) => ({ month, revenue }));

    const methodMap = new Map();
    for (const p of paymentsAll) {
      methodMap.set(p.method, Number(((methodMap.get(p.method) || 0) + Number(p.amount)).toFixed(2)));
    }
    const paymentMethodBreakdown = Array.from(methodMap.entries()).map(([method, amount]) => ({ method, amount }));

    const billingNotifs = notifications.filter((n) => !n.role || ['BILLING_STAFF', 'ACCOUNTANT', 'INSURANCE_MANAGER'].includes(n.role));

    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        metrics: {
          totalRevenue,
          todaysRevenue,
          monthlyRevenue,
          totalInvoices: invoicesAll.length,
          paidInvoices: paidInvoicesList.length,
          pendingBills: openBalanceInvoices.length,
          pendingInvoices: pendingInvoicesList.length,
          partiallyPaidInvoices: partialInvoicesList.length,
          overdueInvoices: overdueInvoicesList.length,
          completedPayments: paymentsAll.length,
          completedPaymentsAmount: totalRevenue,
          outstandingPayments: outstandingBalances,
          outstandingBalances,
          insuranceClaims: claims.filter((c) => ['PRE_AUTH_REQUESTED', 'SUBMITTED', 'UNDER_REVIEW'].includes(c.status)).length,
          pendingRefunds: pendingRefundReqs.length,
          refundRequests: pendingRefundReqs.length + approvedRefunds.length,
          totalExpenses,
        },
        dailyRevenueChart,
        monthlyRevenueChart,
        paymentMethodBreakdown,
        recentInvoices: invoicesAll.slice(0, 12),
        pendingPayments: openBalanceInvoices.slice(0, 12),
        recentTransactions: paymentsAll.slice(0, 12),
        recentPayments: paymentsAll.slice(0, 12),
        claims: claims.slice(0, 10),
        refunds: approvedRefunds.slice(0, 10),
        pendingRefundRequests: pendingRefundReqs.slice(0, 10),
        notifications: billingNotifs,
      },
    });
  }

  // PATIENT
  const patient = await resolveOrLinkPatientForUser(req.user);
  if (!patient) {
    return res.status(200).json({
      success: true,
      data: {
        portalKey,
        patient: null,
        metrics: {
          upcomingAppointments: 0,
          appointmentHistory: 0,
          currentTokenStatus: 'No Active Token',
          prescriptions: 0,
          laboratoryReports: 0,
          pendingBills: 0,
          followUpReminders: 0,
        },
        appointments: [],
        prescriptions: [],
        labReports: [],
        invoices: [],
        followUps: [],
        notifications,
      },
    });
  }

  const [appointments, prescriptions, labReports, invoices, followUps, medicalRecords, patientClaims, patientRefunds] = await Promise.all([
    prisma.appointment.findMany({
      where: { patientId: patient.id },
      include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } }, department: { select: { name: true } } },
      orderBy: { scheduledAt: 'desc' },
      take: 20,
    }),
    prisma.prescription.findMany({
      where: { patientId: patient.id },
      include: { items: true, prescriber: { include: { user: { select: { firstName: true, lastName: true } } } } },
      orderBy: { createdAt: 'desc' },
      take: 15,
    }),
    prisma.labOrder.findMany({
      where: { patientId: patient.id },
      orderBy: { orderedAt: 'desc' },
      take: 15,
    }),
    prisma.invoice.findMany({
      where: { patientId: patient.id },
      include: { payments: true },
      orderBy: { issuedAt: 'desc' },
      take: 15,
    }),
    prisma.opdVisit.findMany({
      where: { patientId: patient.id, followUpDate: { gte: todayStart } },
      orderBy: { followUpDate: 'asc' },
      take: 10,
    }),
    prisma.medicalRecord.findMany({
      where: { patientId: patient.id },
      orderBy: { recordedAt: 'desc' },
      take: 10,
    }),
    prisma.insuranceClaim.findMany({
      where: { patientId: patient.id },
      include: { provider: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 10,
    }),
    prisma.refund.findMany({
      where: { invoice: { patientId: patient.id } },
      orderBy: { refundedAt: 'desc' },
      take: 10,
    }),
  ]);

  const upcoming = appointments.filter((a) => ['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION'].includes(a.status));
  const completedCount = appointments.filter((a) => a.status === 'COMPLETED').length;
  const cancelledCount = appointments.filter((a) => a.status === 'CANCELLED').length;
  const pendingBillsList = invoices.filter((i) => ['PENDING', 'PARTIALLY_PAID'].includes(i.status));
  const pendingBalance = pendingBillsList.reduce((s, i) => s + Math.max(0, Number(i.totalAmount) - Number(i.paidAmount)), 0);
  const currentToken = upcoming[0] ? `#${upcoming[0].tokenNumber} (${upcoming[0].status})` : 'No Active Token';

  return res.status(200).json({
    success: true,
    data: {
      portalKey,
      patient: { id: patient.id, mrn: patient.mrn, firstName: patient.firstName, lastName: patient.lastName, bloodGroup: patient.bloodGroup, phone: patient.phone },
      metrics: {
        upcomingAppointments: upcoming.length,
        completedAppointments: completedCount,
        cancelledAppointments: cancelledCount,
        appointmentHistory: appointments.length,
        currentTokenStatus: currentToken,
        prescriptions: prescriptions.length,
        laboratoryReports: labReports.length,
        pendingBills: pendingBalance,
        followUpReminders: followUps.length,
      },
      appointments,
      prescriptions,
      labReports,
      invoices,
      claims: patientClaims,
      refunds: patientRefunds,
      followUps,
      medicalRecords,
      notifications,
    },
  });
});
