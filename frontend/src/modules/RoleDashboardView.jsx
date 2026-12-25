import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Bell, RefreshCw, Search } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../services/erpService';
import { useAuth } from '../hooks/useAuth';
import { useSocket } from '../context/SocketContext';
import { Badge, Button, Card } from '../components/ui';
import { ROLE_PORTALS } from '../utilities/rolePortals';
import { formatCurrency, formatDateTime } from '../utilities/formatters';

const DEMO_ROLE_DATA = {
  SUPER_ADMIN: {
    metrics: { totalPatients: 148, totalDoctors: 24, totalNurses: 42, totalEmployees: 112, totalDepartments: 10, todaysAppointments: 18, admissions: 19, availableBeds: 13, occupiedBeds: 27, todaysRevenue: 84200, monthlyRevenue: 485000, pendingPayments: 42000, expenses: 192000 },
    revenueTrend: [],
    patientRegistrationTrend: [],
    appointmentStats: [],
    wardOccupancy: [],
    departmentPerformance: [
      { id: 'd1', code: 'CARD', name: 'Cardiology', category: 'CLINICAL', staffCount: 14, appointmentCount: 12, wardCount: 2 },
      { id: 'd2', code: 'EMER', name: 'Emergency & Trauma', category: 'CRITICAL', staffCount: 18, appointmentCount: 9, wardCount: 1 },
    ],
    hospitalActivity: [],
    notifications: [],
  },
  DOCTOR: {
    metrics: { todaysAppointments: 8, assignedPatients: 14, pendingConsultations: 5, completedConsultations: 3, pendingLabReports: 4, followUpAppointments: 2, patientAlerts: 1 },
    appointments: [],
    followUps: [],
    alerts: [],
    notifications: [],
  },
  NURSE: {
    metrics: {
      totalAssignedPatients: 6,
      assignedPatients: 6,
      currentWard: 'ICU & Critical Care',
      occupiedBeds: 12,
      availableBeds: 6,
      pendingNursingTasks: 4,
      medicationTasksDue: 5,
      completedNursingTasks: 9,
      patientsRequiringAttention: 2,
      pendingVitalRecordings: 2,
      doctorInstructionsCount: 3,
      shiftInfo: 'DAY',
    },
    shiftDetails: { employeeCode: 'NUR-2001', designation: 'Critical Care Nursing Lead', department: 'ICU & Trauma', shiftPattern: 'DAY' },
    admissions: [],
    wards: [{ name: 'ICU Ward', occupiedBeds: 8, availableBeds: 2 }, { name: 'General Ward A', occupiedBeds: 4, availableBeds: 4 }],
    medSchedule: [],
    recentMedications: [],
    nursingSchedule: [],
    alerts: [],
    recentActivity: [],
    notifications: [],
  },
  RECEPTION: {
    metrics: { totalRegisteredPatients: 148, todaysRegistrations: 11, todaysAppointments: 24, waitingPatients: 7, checkedInPatients: 4, completedAppointments: 9, cancelledAppointments: 1, walkInPatients: 6, availableDoctors: 12, activeTokens: 9, availableBeds: 13 },
    todaysAppointmentsList: [],
    tokenQueue: [],
    doctors: [],
    admissions: [],
    recentRegistrations: [],
    recentActivity: [],
    notifications: [],
  },
  BILLING: {
    metrics: {
      totalRevenue: 485000,
      todaysRevenue: 84200,
      monthlyRevenue: 312000,
      totalInvoices: 46,
      paidInvoices: 34,
      pendingInvoices: 8,
      partiallyPaidInvoices: 3,
      overdueInvoices: 1,
      insuranceClaims: 3,
      pendingRefunds: 1,
      totalExpenses: 142000,
      outstandingBalances: 64500,
    },
    dailyRevenueChart: [{ date: '12-20', revenue: 42000 }, { date: '12-21', revenue: 61500 }, { date: '12-22', revenue: 84200 }],
    monthlyRevenueChart: [{ month: '2026-11', revenue: 410000 }, { month: '2026-12', revenue: 485000 }],
    paymentMethodBreakdown: [{ method: 'UPI', amount: 185000 }, { method: 'CARD', amount: 162000 }, { method: 'CASH', amount: 98000 }],
    recentInvoices: [],
    pendingPayments: [],
    recentTransactions: [],
    claims: [],
    refunds: [],
    notifications: [],
  },
  PATIENT: {
    metrics: { upcomingAppointments: 1, appointmentHistory: 4, currentTokenStatus: '#14 (CHECKED_IN)', prescriptions: 2, laboratoryReports: 3, pendingBills: 1200, followUpReminders: 1 },
    appointments: [],
    prescriptions: [],
    labReports: [],
    invoices: [],
    followUps: [],
    notifications: [],
  },
};

export function RoleDashboardView({ portalKey }) {
  const { sessionMode } = useAuth();
  const { events } = useSocket();
  const portal = ROLE_PORTALS[portalKey] || ROLE_PORTALS.SUPER_ADMIN;
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tableFilter, setTableFilter] = useState('');

  const loadDashboard = useCallback(async (silent = false) => {
    if (sessionMode !== 'api') {
      setData(DEMO_ROLE_DATA[portalKey] || DEMO_ROLE_DATA.SUPER_ADMIN);
      setLoading(false);
      return;
    }
    if (!silent) setLoading(true);
    setError('');
    try {
      const res = await erpService.getRoleDashboard(portalKey);
      setData(res);
    } catch (err) {
      if (!silent) setError(err.message || 'Unable to load portal metrics.');
    } finally {
      if (!silent) setLoading(false);
    }
  }, [portalKey, sessionMode]);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  // Automatic real-time dashboard refresh when Socket.IO receives hospital events
  useEffect(() => {
    if (sessionMode !== 'api' || events.length === 0) return undefined;
    const t = setTimeout(() => {
      loadDashboard(true);
    }, 500);
    return () => clearTimeout(t);
  }, [events.length, events[0]?.id, loadDashboard, sessionMode]);

  const m = data?.metrics || {};
  const q = tableFilter.trim().toLowerCase();

  const kpiCards = {
    SUPER_ADMIN: [
      { label: 'Total Patients', value: m.totalPatients ?? 0 },
      { label: 'Total Doctors', value: m.totalDoctors ?? 0 },
      { label: 'Total Nurses', value: m.totalNurses ?? 0 },
      { label: 'Total Employees', value: m.totalEmployees ?? m.totalStaff ?? 0 },
      { label: 'Total Departments', value: m.totalDepartments ?? 0 },
      { label: "Today's Appointments", value: m.todaysAppointments ?? 0 },
      { label: 'Active Admissions', value: m.admissions ?? 0 },
      { label: 'Available Beds', value: m.availableBeds ?? 0 },
      { label: 'Occupied Beds', value: m.occupiedBeds ?? 0 },
      { label: "Today's Revenue", value: formatCurrency(m.todaysRevenue || 0) },
      { label: 'Monthly Revenue', value: formatCurrency(m.monthlyRevenue || m.revenue || 0) },
      { label: 'Pending Payments', value: formatCurrency(m.pendingPayments || 0) },
      { label: 'Hospital Expenses', value: formatCurrency(m.expenses || 0) },
      { label: 'Emergency Cases', value: m.emergencyCases ?? 0 },
      { label: 'Scheduled Surgeries', value: m.scheduledSurgeries ?? 0 },
      { label: 'Pending Investigations', value: m.pendingInvestigations ?? 0 },
      { label: 'Pharmacy & Store Alerts', value: (m.pharmacyStockAlerts ?? 0) + (m.inventoryAlerts ?? 0) },
      { label: 'Total Invoices', value: m.totalInvoices ?? 0 },
    ],
    DOCTOR: [
      { label: "Today's Appointments", value: m.todaysAppointments ?? 0 },
      { label: 'Assigned Patients', value: m.assignedPatients ?? 0 },
      { label: 'Pending Consultations', value: m.pendingConsultations ?? 0 },
      { label: 'Completed Consultations', value: m.completedConsultations ?? 0 },
      { label: 'Pending Lab Reports', value: m.pendingLabReports ?? 0 },
      { label: 'Follow-up Appointments', value: m.followUpAppointments ?? 0 },
      { label: 'Patient Alerts', value: m.patientAlerts ?? 0 },
    ],
    NURSE: [
      { label: 'Assigned Patients', value: m.totalAssignedPatients ?? m.assignedPatients ?? 0 },
      { label: 'Current Ward', value: m.currentWard || 'General Ward' },
      { label: 'Occupied Beds', value: m.occupiedBeds ?? 0 },
      { label: 'Available Beds', value: m.availableBeds ?? 0 },
      { label: 'Pending Tasks', value: m.pendingNursingTasks ?? m.nursingTasks ?? 0 },
      { label: 'Medication Tasks Due', value: m.medicationTasksDue ?? m.pendingMedicationTasks ?? 0 },
      { label: 'Completed Tasks', value: m.completedNursingTasks ?? 0 },
      { label: 'Attention Required', value: m.patientsRequiringAttention ?? m.patientVitalAlerts ?? 0 },
      { label: 'Pending Vitals', value: m.pendingVitalRecordings ?? 0 },
      { label: 'Doctor Instructions', value: m.doctorInstructionsCount ?? 0 },
      { label: 'Active Shift', value: m.shiftInfo || 'DAY' },
    ],
    RECEPTION: [
      { label: 'Total Registered Patients', value: m.totalRegisteredPatients ?? 0 },
      { label: "Today's Appointments", value: m.todaysAppointments ?? 0 },
      { label: 'Waiting Patients', value: m.waitingPatients ?? 0 },
      { label: 'Checked-in Patients', value: m.checkedInPatients ?? 0 },
      { label: 'Completed Appointments', value: m.completedAppointments ?? 0 },
      { label: 'Cancelled Appointments', value: m.cancelledAppointments ?? 0 },
      { label: 'Walk-in Patients', value: m.walkInPatients ?? 0 },
      { label: 'Available Doctors', value: m.availableDoctors ?? 0 },
      { label: 'Current Patient Queue', value: m.activeTokens ?? 0 },
      { label: 'Available Hospital Beds', value: m.availableBeds ?? 0 },
    ],
    BILLING: [
      { label: 'Total Hospital Revenue', value: formatCurrency(m.totalRevenue ?? m.completedPaymentsAmount ?? 0) },
      { label: "Today's Revenue", value: formatCurrency(m.todaysRevenue || 0) },
      { label: 'Monthly Revenue', value: formatCurrency(m.monthlyRevenue || 0) },
      { label: 'Total Invoices', value: m.totalInvoices ?? 0 },
      { label: 'Paid Invoices', value: m.paidInvoices ?? 0 },
      { label: 'Pending Invoices', value: m.pendingInvoices ?? m.pendingBills ?? 0 },
      { label: 'Partially Paid', value: m.partiallyPaidInvoices ?? 0 },
      { label: 'Overdue Invoices', value: m.overdueInvoices ?? 0 },
      { label: 'Insurance Claims', value: m.insuranceClaims ?? 0 },
      { label: 'Pending Refunds', value: m.pendingRefunds ?? m.refundRequests ?? 0 },
      { label: 'Total Expenses', value: formatCurrency(m.totalExpenses || 0) },
      { label: 'Outstanding Balances', value: formatCurrency(m.outstandingBalances ?? m.outstandingPayments ?? 0) },
    ],
    PATIENT: [
      { label: 'Upcoming Appointments', value: m.upcomingAppointments ?? 0 },
      { label: 'Appointment History', value: m.appointmentHistory ?? 0 },
      { label: 'Current Token Status', value: m.currentTokenStatus || 'No Active Token' },
      { label: 'Prescriptions', value: m.prescriptions ?? 0 },
      { label: 'Laboratory Reports', value: m.laboratoryReports ?? 0 },
      { label: 'Pending Bills', value: formatCurrency(m.pendingBills || 0) },
      { label: 'Follow-up Reminders', value: m.followUpReminders ?? 0 },
    ],
  }[portalKey] || [];

  const chartData = (() => {
    if (portalKey === 'SUPER_ADMIN') {
      return (data?.departmentPerformance || []).map((d) => ({
        name: d.code,
        Primary: d.staffCount,
        Secondary: d.appointmentCount,
      }));
    }
    if (portalKey === 'BILLING') {
      return (data?.dailyRevenueChart || []).length > 0
        ? data.dailyRevenueChart.map((d) => ({ name: d.date, Primary: d.revenue }))
        : [
            { name: 'Today Rev', Primary: Math.round(m.todaysRevenue || 0) },
            { name: 'Monthly', Primary: Math.round(m.monthlyRevenue || 0) },
            { name: 'Outstanding', Primary: Math.round(m.outstandingBalances ?? m.outstandingPayments ?? 0) },
          ];
    }
    if (portalKey === 'NURSE') {
      return (data?.wards || []).map((w) => ({
        name: w.name.slice(0, 12),
        Primary: w.occupiedBeds,
        Secondary: w.availableBeds,
      }));
    }
    return kpiCards
      .filter((c) => typeof c.value === 'number')
      .slice(0, 5)
      .map((c) => ({ name: c.label.split(' ').slice(0, 2).join(' '), Primary: c.value }));
  })();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{portal.name} Dashboard</h1>
            <Badge tone={sessionMode === 'api' ? 'teal' : 'amber'}>
              {sessionMode === 'api' ? 'Live PostgreSQL Data' : 'DEMO MODE (Sample Data)'}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#626A73] dark:text-slate-400">{portal.description}</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              type="text"
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder="Filter dashboard rows..."
              className="h-8 rounded-lg border border-[#E8EAED] bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0F1E33]"
            />
          </div>
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={loadDashboard}>
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Role KPI Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="h-24 animate-pulse rounded-xl border border-[#E8EAED] bg-white p-4 dark:border-slate-800 dark:bg-[#0F1E33]" />
            ))
          : kpiCards.map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-[#E8EAED] bg-white p-4 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]"
              >
                <p className="text-[11px] font-medium text-[#626A73] dark:text-slate-400">{item.label}</p>
                <p className="mt-2 text-2xl font-bold tabular-nums text-[#171717] dark:text-white">{item.value}</p>
              </div>
            ))}
      </section>

      {/* Role-Specific Visuals & Operational Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Operational Metrics Chart" className="lg:col-span-6">
          {chartData.length === 0 ? (
            <p className="py-12 text-center text-xs text-[#626A73]">No chart series available yet.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="Primary" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  {chartData.some((d) => d.Secondary !== undefined) && (
                    <Bar dataKey="Secondary" fill="#0F766E" radius={[6, 6, 0, 0]} />
                  )}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Portal Notifications & Alerts" className="lg:col-span-6">
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {(data?.notifications || []).length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-[#626A73]">
                <Bell className="mb-2 h-5 w-5 text-slate-400" />
                No unread notifications for this portal.
              </div>
            ) : (
              data.notifications.map((n) => (
                <div key={n.id} className="rounded-lg border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{n.title}</span>
                    <Badge tone={n.isRead ? 'neutral' : 'brand'}>{n.category || 'ALERT'}</Badge>
                  </div>
                  <p className="mt-1 text-[#626A73] dark:text-slate-400">{n.message}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      {/* Role-Tailored Data Panels */}
      {portalKey === 'SUPER_ADMIN' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="6-Month Revenue vs Expenses" className="lg:col-span-6">
              {(data?.revenueTrend || []).length === 0 ? (
                <p className="py-10 text-center text-xs text-[#626A73]">No revenue trend data yet.</p>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.revenueTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" vertical={false} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Bar dataKey="revenue" name="Revenue" fill="#0F766E" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="expenses" name="Expenses" fill="#D97706" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>

            <Card title="Patient Registrations & Bed Occupancy" className="lg:col-span-6">
              <div className="space-y-4">
                {(data?.patientRegistrationTrend || []).length > 0 && (
                  <div className="h-36 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.patientRegistrationTrend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                        <Tooltip />
                        <Bar dataKey="registrations" name="New Patients" fill="#2563EB" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <div className="flex flex-wrap gap-2 text-xs">
                  {(data?.appointmentStats || []).map((st) => (
                    <Badge key={st.status} tone="brand">{st.status}: {st.count}</Badge>
                  ))}
                  {(data?.wardOccupancy || []).map((w) => (
                    <Badge key={w.name} tone="teal">{w.name}: {w.occupied} occ / {w.available} avail</Badge>
                  ))}
                </div>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card title="Department Performance" className="lg:col-span-6">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                    <th className="py-2 pr-3">Department</th>
                    <th className="py-2 pr-3">Category</th>
                    <th className="py-2 pr-3">Staff</th>
                    <th className="py-2 pr-3">Appointments</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                  {(data?.departmentPerformance || [])
                    .filter((d) => !q || d.name.toLowerCase().includes(q) || d.code.toLowerCase().includes(q))
                    .map((d) => (
                      <tr key={d.id}>
                        <td className="py-2 pr-3 font-semibold">{d.name} ({d.code})</td>
                        <td className="py-2 pr-3">{d.category}</td>
                        <td className="py-2 pr-3">{d.staffCount}</td>
                        <td className="py-2 pr-3">{d.appointmentCount}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card title="Recent Hospital Activity" className="lg:col-span-6">
            <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
              {(data?.hospitalActivity || []).length === 0 ? (
                <p className="text-[#626A73]">Audit entries appear here as actions run.</p>
              ) : (
                data.hospitalActivity.map((log) => (
                  <div key={log.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span><strong className="text-[#2563EB]">{log.action}</strong> • {log.user?.email || 'system'}</span>
                    <span className="text-[11px] text-[#626A73]">{formatDateTime(log.createdAt)}</span>
                  </div>
                ))
              )}
            </div>
          </Card>
          </div>
        </div>
      )}

      {portalKey === 'DOCTOR' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="Today's Consultation Queue" className="lg:col-span-7">
              {(data?.appointments || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No appointments scheduled for today yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.appointments
                    .filter((a) => !q || `${a.patient?.firstName} ${a.patient?.lastName}`.toLowerCase().includes(q))
                    .map((a) => (
                      <div key={a.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                        <div>
                          <p className="font-semibold">Token #{a.tokenNumber} • {a.patient?.firstName} {a.patient?.lastName} ({a.patient?.mrn})</p>
                          <p className="text-[11px] text-[#626A73]">{a.department?.name} • {a.reason || 'OPD Consultation'}</p>
                        </div>
                        <Badge tone="teal">{a.status}</Badge>
                      </div>
                    ))}
                </div>
              )}
            </Card>

            <Card title="Clinical Patient Alerts & Follow-ups" className="lg:col-span-5">
              {(data?.alerts || []).length === 0 && (data?.followUps || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No active emergency or critical laboratory alerts.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {(data?.alerts || []).map((al) => (
                    <div key={al.id} className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900 dark:bg-rose-950/30">
                      <p className="font-semibold text-rose-700 dark:text-rose-300">{al.title}</p>
                      <p className="text-[11px] text-[#626A73]">Patient: {al.patient}</p>
                    </div>
                  ))}
                  {(data?.followUps || []).map((fu) => (
                    <div key={fu.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <span>Follow-up: {fu.patient?.firstName} {fu.patient?.lastName}</span>
                      <Badge tone="brand">{formatDateTime(fu.followUpDate)}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title={`Recent Prescriptions & Lab Reports (${(data?.prescriptions || []).length + (data?.labReports || []).length})`}>
              <div className="space-y-2 text-xs">
                {(data?.prescriptions || []).map((rx) => (
                  <div key={rx.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>Rx {rx.rxNumber} • {rx.patient?.firstName} {rx.patient?.lastName}</span>
                    <Badge tone="teal">{rx.status}</Badge>
                  </div>
                ))}
                {(data?.labReports || []).map((lab) => (
                  <div key={lab.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>Lab: {lab.testName} • {lab.patient?.firstName} {lab.patient?.lastName}</span>
                    <Badge tone={lab.isCritical ? 'rose' : 'brand'}>{lab.status}</Badge>
                  </div>
                ))}
                {(data?.prescriptions || []).length === 0 && (data?.labReports || []).length === 0 && (
                  <p className="text-[#626A73]">No prescriptions or lab orders recorded yet.</p>
                )}
              </div>
            </Card>

            <Card title="Patient Medical History Records">
              {(data?.medicalHistory || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">Recent medical summaries appear here as consultations complete.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.medicalHistory.map((mr) => (
                    <div key={mr.id} className="rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <p className="font-semibold">{mr.title} • {mr.patient?.firstName} {mr.patient?.lastName}</p>
                      <p className="text-[11px] text-[#626A73]">{mr.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {portalKey === 'NURSE' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Link to="/nurse/patients"><Button size="sm">Assigned Patients</Button></Link>
            <Link to="/nurse/vitals"><Button size="sm" variant="outline">Record Vitals</Button></Link>
            <Link to="/nurse/medications"><Button size="sm" variant="outline">Medication MAR</Button></Link>
            <Link to="/nurse/instructions"><Button size="sm" variant="outline">Doctor Instructions</Button></Link>
            <Link to="/nurse/tasks"><Button size="sm" variant="outline">Nursing Schedule</Button></Link>
            <Link to="/nurse/handovers"><Button size="sm" variant="outline">Shift Handover</Button></Link>
            <Link to="/nurse/emergencies"><Button size="sm" variant="danger">Emergency Alerts</Button></Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="Assigned Inpatients & Bedside Status" className="lg:col-span-7">
              {(data?.admissions || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No active inpatients currently admitted.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.admissions.map((adm) => (
                    <div key={adm.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">{adm.patient?.firstName} {adm.patient?.lastName} ({adm.patient?.mrn})</p>
                        <p className="text-[11px] text-[#626A73]">
                          {adm.bed?.ward?.name || 'Ward'} • Bed {adm.bed?.bedNumber || 'Pending'} • {adm.admissionDiagnosis || 'Inpatient Care'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {adm.patient?.allergies && <Badge tone="rose">Allergy</Badge>}
                        <Badge tone="teal">{adm.status}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Shift Assignment & Ward Occupancy" className="lg:col-span-5">
              <div className="mb-4 space-y-1.5 text-xs">
                <p><span className="font-semibold">Designation:</span> {data?.shiftDetails?.designation || 'Registered Nurse'}</p>
                <p><span className="font-semibold">Department:</span> {data?.shiftDetails?.department || 'Nursing Care'}</p>
                <p><span className="font-semibold">Shift Pattern:</span> <Badge tone="brand">{data?.shiftDetails?.shiftPattern || 'DAY'}</Badge></p>
                <p><span className="font-semibold">Employee Code:</span> {data?.shiftDetails?.employeeCode || '-'}</p>
              </div>
              {(data?.wards || []).length > 0 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.wards}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="occupiedBeds" fill="#0F766E" name="Occupied" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="availableBeds" fill="#38BDF8" name="Available" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Today's Nursing Schedule & Patient Alerts">
              <div className="space-y-2 text-xs">
                {(data?.alerts || []).map((al) => (
                  <div key={al.id} className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/40 px-3 py-2 dark:border-rose-900/40 dark:bg-rose-950/20">
                    <span>{al.title} — {al.patient}</span>
                    <Badge tone="rose">{al.type}</Badge>
                  </div>
                ))}
                {(data?.nursingSchedule || data?.nursingRecords || []).map((nr) => (
                  <div key={nr.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{nr.title}</span>
                    <Badge tone="brand">{nr.status}</Badge>
                  </div>
                ))}
                {(data?.vitalSigns || []).slice(0, 4).map((v) => (
                  <div key={v.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{v.patient?.firstName} {v.patient?.lastName}: BP {v.bpSystolic || '-'}/{v.bpDiastolic || '-'} • SpO2 {v.spo2 || '-'}%</span>
                    <Badge tone="teal">{v.heartRate || '-'} bpm</Badge>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Medication Administration Schedule & Doctor Orders">
              <div className="space-y-2 text-xs">
                {(data?.medSchedule || []).slice(0, 4).map((ms) => (
                  <div key={ms.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{ms.medicineName} ({ms.dosage} · {ms.frequency}) — {ms.patientName}</span>
                    <Badge tone="amber">Due</Badge>
                  </div>
                ))}
                {(data?.recentMedications || []).slice(0, 4).map((mItem) => (
                  <div key={mItem.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{mItem.medicineName} ({mItem.doseGiven}) • {mItem.patient?.firstName} {mItem.patient?.lastName}</span>
                    <Badge tone="teal">{mItem.status}</Badge>
                  </div>
                ))}
                {(data?.doctorInstructions || []).slice(0, 4).map((tp) => (
                  <div key={tp.id} className="rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <p className="font-semibold">Dr. {tp.doctor?.user?.firstName} {tp.doctor?.user?.lastName} → {tp.patient?.firstName} {tp.patient?.lastName}</p>
                    <p className="text-[11px] text-[#626A73]">{tp.title}: {tp.instructions}</p>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {portalKey === 'RECEPTION' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Link to="/reception/registration"><Button size="sm">Register Patient</Button></Link>
            <Link to="/reception/walk-in"><Button size="sm" variant="outline">Walk-in Token</Button></Link>
            <Link to="/reception/check-in"><Button size="sm" variant="outline">Patient Check-in</Button></Link>
            <Link to="/reception/token-queue"><Button size="sm" variant="outline">Live Queue Board</Button></Link>
            <Link to="/reception/emergency"><Button size="sm" variant="danger">Emergency Intake</Button></Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="Live Patient Queue" className="lg:col-span-7">
              {(data?.tokenQueue || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No active OPD tokens in queue right now.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.tokenQueue
                    .filter((t) => !q || `${t.patient?.firstName} ${t.patient?.lastName} ${t.patient?.mrn}`.toLowerCase().includes(q))
                    .map((t) => (
                      <div key={t.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                        <div>
                          <p className="font-semibold">Token #{t.tokenNumber} • {t.patient?.firstName} {t.patient?.lastName} ({t.patient?.mrn})</p>
                          <p className="text-[11px] text-[#626A73]">Dr. {t.doctor?.user?.firstName} {t.doctor?.user?.lastName} • {t.department?.name || 'OPD'}</p>
                        </div>
                        <Badge tone={t.status === 'CHECKED_IN' ? 'teal' : 'brand'}>{t.status}</Badge>
                      </div>
                    ))}
                </div>
              )}
            </Card>

            <Card title="Available Doctors on Duty" className="lg:col-span-5">
              {(data?.doctors || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No doctors marked available currently.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.doctors.map((d) => (
                    <div key={d.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">Dr. {d.user?.firstName} {d.user?.lastName}</p>
                        <p className="text-[11px] text-[#626A73]">{d.department?.name || d.specialization || 'Consultant'}</p>
                      </div>
                      <Badge tone="success">Available</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title={`Recent Patient Registrations (${(data?.recentRegistrations || []).length})`}>
              {(data?.recentRegistrations || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No recent registrations found.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.recentRegistrations.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <span><strong>{p.mrn}</strong> • {p.firstName} {p.lastName} ({p.phone})</span>
                      <span className="text-[11px] text-[#626A73]">{formatDateTime(p.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Today's Appointment Overview & Recent Activity">
              <div className="space-y-2 text-xs">
                {(data?.todaysAppointmentsList || []).slice(0, 5).map((a) => (
                  <div key={a.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>#{a.tokenNumber} • {a.patient?.firstName} {a.patient?.lastName}</span>
                    <Badge tone="brand">{a.status}</Badge>
                  </div>
                ))}
                {(data?.recentActivity || []).slice(0, 4).map((act) => (
                  <div key={act.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span className="text-[#2563EB] font-semibold">{act.action}</span>
                    <span className="text-[11px] text-[#626A73]">{formatDateTime(act.createdAt)}</span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {portalKey === 'BILLING' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Link to="/billing/patient-billing"><Button size="sm">Patient Billing Lookup</Button></Link>
            <Link to="/billing/invoices"><Button size="sm" variant="outline">Create Invoice / PDF</Button></Link>
            <Link to="/billing/payments"><Button size="sm" variant="outline">Collect Payment</Button></Link>
            <Link to="/billing/receipts"><Button size="sm" variant="outline">Official Receipts</Button></Link>
            <Link to="/billing/insurance"><Button size="sm" variant="outline">Insurance & Claims</Button></Link>
            <Link to="/billing/refunds"><Button size="sm" variant="outline">Refund Approvals</Button></Link>
            <Link to="/billing/expenses"><Button size="sm" variant="outline">Hospital Expenses</Button></Link>
            <Link to="/billing/reports"><Button size="sm" variant="outline">Financial Reports</Button></Link>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="Monthly Revenue & Payment Method Mix" className="lg:col-span-6">
              {(data?.monthlyRevenueChart || []).length > 0 && (
                <div className="h-44 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.monthlyRevenueChart}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="month" tick={{ fontSize: 10 }} />
                      <YAxis tick={{ fontSize: 10 }} />
                      <Tooltip />
                      <Bar dataKey="revenue" fill="#B45309" name="Monthly Revenue" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                {(data?.paymentMethodBreakdown || []).map((pm) => (
                  <Badge key={pm.method} tone="brand">{pm.method}: {formatCurrency(pm.amount)}</Badge>
                ))}
              </div>
            </Card>

            <Card title="Recent Transactions & Pending Payments" className="lg:col-span-6">
              <div className="space-y-2 text-xs">
                {(data?.recentTransactions || data?.recentPayments || []).slice(0, 5).map((tx) => (
                  <div key={tx.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span><strong className="font-mono">{tx.receiptNo}</strong> • {tx.method}</span>
                    <Badge tone="teal">{formatCurrency(tx.amount)}</Badge>
                  </div>
                ))}
                {(data?.pendingPayments || []).slice(0, 4).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
                    <span>Pending {inv.invoiceNo} • {inv.patient?.firstName} {inv.patient?.lastName}</span>
                    <Badge tone="amber">{formatCurrency(Number(inv.totalAmount) - Number(inv.paidAmount))}</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="Recent Invoices & Outstanding Balances" className="lg:col-span-7">
              {(data?.recentInvoices || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No invoices recorded yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.recentInvoices.map((inv) => (
                    <div key={inv.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">{inv.invoiceNo} • {inv.patient?.firstName} {inv.patient?.lastName}</p>
                        <p className="text-[11px] text-[#626A73]">Total {formatCurrency(inv.totalAmount)} • Paid {formatCurrency(inv.paidAmount)}</p>
                      </div>
                      <Badge tone={inv.status === 'PAID' ? 'teal' : 'amber'}>{inv.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Insurance Claims & Refunds" className="lg:col-span-5">
              <div className="space-y-2 text-xs">
                {(data?.claims || []).length === 0 && (data?.refunds || []).length === 0 ? (
                  <p className="text-[#626A73]">No pending insurance claims or refunds.</p>
                ) : (
                  <>
                    {(data?.claims || []).map((c) => (
                      <div key={c.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                        <span>{c.provider?.name} • {c.policyNumber}</span>
                        <Badge tone="brand">{c.status}</Badge>
                      </div>
                    ))}
                    {(data?.refunds || []).map((rf) => (
                      <div key={rf.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                        <span>Refund {rf.refundNo}</span>
                        <Badge tone="amber">{formatCurrency(rf.amount)}</Badge>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {portalKey === 'PATIENT' && (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Link to="/patient/appointments"><Button size="sm">Book Appointment</Button></Link>
            <Link to="/patient/queue"><Button size="sm" variant="outline">Track Live Token</Button></Link>
            <Link to="/patient/medical-records"><Button size="sm" variant="outline">Medical Records</Button></Link>
            <Link to="/patient/prescriptions"><Button size="sm" variant="outline">E-Prescriptions</Button></Link>
            <Link to="/patient/reports"><Button size="sm" variant="outline">Lab & Imaging Reports</Button></Link>
            <Link to="/patient/bills"><Button size="sm" variant="outline">Pay Bills & Receipts</Button></Link>
          </div>
          {data?.patient && (
            <Card title="My Personal Health Profile">
              <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                <div><span className="text-[#626A73]">Patient Name:</span> <p className="font-semibold">{data.patient.firstName} {data.patient.lastName}</p></div>
                <div><span className="text-[#626A73]">MRN ID:</span> <p className="font-mono font-semibold text-[#2563EB]">{data.patient.mrn}</p></div>
                <div><span className="text-[#626A73]">Blood Group:</span> <p className="font-semibold">{data.patient.bloodGroup || '-'}</p></div>
                <div><span className="text-[#626A73]">Phone:</span> <p className="font-semibold">{data.patient.phone}</p></div>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title="My Appointments & Token History" className="lg:col-span-7">
              {(data?.appointments || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No appointments booked yet. Use the Appointments tab to book a visit.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.appointments.map((a) => (
                    <div key={a.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <div>
                        <p className="font-semibold">
                          <span className="font-mono text-[#2563EB]">{a.appointmentNo}</span> • Token #{a.tokenNumber} • Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName}
                        </p>
                        <p className="text-[11px] text-[#626A73]">{a.department?.name} • {formatDateTime(a.scheduledAt)}</p>
                      </div>
                      <Badge tone={a.status === 'COMPLETED' ? 'teal' : a.status === 'CANCELLED' ? 'rose' : 'brand'}>{a.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Prescriptions, Medical Records, Lab Reports & Bills" className="lg:col-span-5">
              <div className="space-y-2 text-xs">
                {(data?.prescriptions || []).map((rx) => (
                  <div key={rx.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>Rx {rx.rxNumber}</span>
                    <Badge tone="teal">{rx.status}</Badge>
                  </div>
                ))}
                {(data?.medicalRecords || []).map((mr) => (
                  <div key={mr.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{mr.title}</span>
                    <Badge tone="neutral">{mr.recordType}</Badge>
                  </div>
                ))}
                {(data?.labReports || []).map((lab) => (
                  <div key={lab.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>{lab.testName} ({lab.orderNo})</span>
                    <Badge tone="brand">{lab.status}</Badge>
                  </div>
                ))}
                {(data?.invoices || []).map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                    <span>Bill {inv.invoiceNo} ({formatCurrency(inv.totalAmount)})</span>
                    <Badge tone={inv.status === 'PAID' ? 'success' : 'amber'}>{inv.status}</Badge>
                  </div>
                ))}
                {(data?.prescriptions || []).length === 0 && (data?.medicalRecords || []).length === 0 && (data?.labReports || []).length === 0 && (data?.invoices || []).length === 0 && (
                  <p className="text-[#626A73]">No recent prescriptions, medical records, lab orders, or bills on file.</p>
                )}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* Quick Portal Module Links */}
      <Card title={`${portal.shortName} Portal Modules`}>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
          {portal.navItems.map((item) => (
            <Link
              key={item.slug}
              to={item.path}
              className="rounded-xl border border-[#E8EAED] px-3 py-2.5 text-xs font-medium hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-800"
            >
              {item.label}
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
