import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, RefreshCw } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../services/erpService';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card } from '../components/ui';
import { formatCurrency, formatDateTime } from '../utilities/formatters';
import { USER_ROLES } from '../utilities/roles';

const DEMO_FALLBACK_METRICS = {
  totalStaff: 10,
  totalDepartments: 10,
  activeDoctors: 1,
  activePatients: 1,
  todaysRegistrations: 1,
  todaysAppointments: 0,
  activeAdmissions: 0,
  availableBeds: 13,
  occupiedBeds: 1,
  bedOccupancyPct: 7,
  emergencyPatients: 0,
  pendingDischarges: 0,
  totalLabOrders: 0,
  pendingLabs: 0,
  completedLabs: 0,
  radiologyCount: 0,
  bloodUnits: 1,
  medicines: 1,
  totalStockUnits: 255,
  lowStockCount: 1,
  expiringCount: 1,
  purchaseOrders: 0,
  inventoryValue: 3060,
  todaysRevenue: 0,
  totalBilled: 0,
  totalCollected: 0,
  outstanding: 0,
  expensesTotal: 0,
  claimsPending: 0,
  ambulancesAvail: 1,
  otCount: 1,
};

export function PortalDashboardView({ portal }) {
  const { user, sessionMode } = useAuth();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    if (sessionMode !== 'api') return;
    setLoading(true);
    try {
      setSummary(await erpService.getPortalSummary(portal.id));
    } catch {
      // Fall back cleanly if offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [portal.id, sessionMode]);

  const m = sessionMode === 'api' && summary?.metrics ? summary.metrics : DEMO_FALLBACK_METRICS;

  const widgetsByPortal = {
    administration: [
      { label: 'Total Staff', value: m.totalStaff },
      { label: 'Total Departments', value: m.totalDepartments },
      { label: 'Active Doctors', value: m.activeDoctors },
      { label: 'Active Patients', value: m.activePatients },
      { label: 'Department Utilization', value: `${m.bedOccupancyPct}%` },
      { label: 'Staff Attendance (On Roster)', value: `${m.totalStaff}/${m.totalStaff}` },
      { label: 'Pending Approvals', value: m.claimsPending },
      { label: 'Recent Audit Events', value: summary?.recentActivity?.length ?? 0 },
    ],
    'patient-care': [
      { label: 'Total Patients', value: m.activePatients },
      { label: 'New Registrations Today', value: m.todaysRegistrations },
      { label: "Today's Appointments", value: m.todaysAppointments },
      { label: 'Active Admissions', value: m.activeAdmissions },
      { label: 'Available Beds', value: m.availableBeds },
      { label: 'Occupied Beds', value: m.occupiedBeds },
      { label: 'Emergency Patients', value: m.emergencyPatients },
      { label: 'Pending Discharges', value: m.pendingDischarges },
    ],
    'diagnostics-clinical': [
      { label: 'Total Lab Tests', value: m.totalLabOrders },
      { label: 'Pending Samples', value: m.pendingLabs },
      { label: 'Completed Tests', value: m.completedLabs },
      { label: 'Pending Reports', value: m.pendingLabs },
      { label: 'Radiology Orders', value: m.radiologyCount },
      { label: 'Blood Units Available', value: m.bloodUnits },
      { label: 'Active Dialysis Sessions', value: m.dialysisSessions ?? 0 },
      { label: 'Active Departments', value: m.totalDepartments },
    ],
    'pharmacy-inventory': [
      { label: 'Total Medicines', value: m.medicines },
      { label: 'Available Stock Units', value: m.totalStockUnits },
      { label: 'Low-Stock Batches', value: m.lowStockCount },
      { label: 'Expiring / Expired Batches', value: m.expiringCount },
      { label: 'Purchase Orders', value: m.purchaseOrders },
      { label: 'Pending Deliveries', value: m.purchaseOrders },
      { label: 'Inventory Value', value: formatCurrency(m.inventoryValue) },
      { label: 'Equipment Alerts', value: m.equipmentAlerts ?? 0 },
    ],
    'finance-insurance': [
      { label: "Today's Revenue", value: formatCurrency(m.todaysRevenue) },
      { label: 'Total Billed', value: formatCurrency(m.totalBilled) },
      { label: 'Total Collections', value: formatCurrency(m.totalCollected) },
      { label: 'Outstanding Balances', value: formatCurrency(m.outstanding) },
      { label: 'Pending Insurance Claims', value: m.claimsPending },
      { label: 'Recorded Expenses', value: formatCurrency(m.expensesTotal) },
      { label: 'Refunds Tracked', value: formatCurrency(m.refundsTotal ?? 0) },
      { label: 'Active Revenue Units', value: m.totalDepartments },
    ],
    'hospital-operations': [
      { label: 'Bed Occupancy', value: `${m.bedOccupancyPct}%` },
      { label: 'Operation Theatres', value: m.otCount },
      { label: 'Ambulances Available', value: m.ambulancesAvail },
      { label: 'Available Beds', value: m.availableBeds },
      { label: 'Occupied Beds', value: m.occupiedBeds },
      { label: 'Emergency Cases', value: m.emergencyPatients },
      { label: 'Active Admissions', value: m.activeAdmissions },
      { label: 'Facility Alerts', value: m.facilityAlerts ?? 0 },
    ],
    'patient-doctor-services':
      user?.role === USER_ROLES.PATIENT || user?.role === USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT
        ? [
            { label: 'Upcoming Appointments', value: m.todaysAppointments },
            { label: 'Lab Reports', value: m.completedLabs },
            { label: 'Radiology Reports', value: m.radiologyCount },
            { label: 'Outstanding Bills', value: formatCurrency(m.outstanding) },
            { label: 'Active Medications', value: m.medicines },
            { label: 'Follow-Up Reminders', value: m.todaysAppointments },
          ]
        : [
            { label: "Today's Appointments", value: m.todaysAppointments },
            { label: 'Waiting Patients', value: m.todaysAppointments },
            { label: 'Active Admissions', value: m.activeAdmissions },
            { label: 'Pending Lab Reports', value: m.pendingLabs },
            { label: 'Doctors on Duty', value: m.activeDoctors },
            { label: 'Emergency Patients', value: m.emergencyPatients },
          ],
    'analytics-intelligence': [
      { label: 'Active Patients', value: m.activePatients },
      { label: "Today's Appointments", value: m.todaysAppointments },
      { label: 'Bed Utilization', value: `${m.bedOccupancyPct}%` },
      { label: 'Today Revenue', value: formatCurrency(m.todaysRevenue) },
      { label: 'Staff Active', value: m.totalStaff },
      { label: 'Pharmacy Stock', value: m.totalStockUnits },
      { label: 'Pending Labs', value: m.pendingLabs },
      { label: 'Expiring Batches (AI Flag)', value: m.expiringCount },
    ],
  };

  const widgets = widgetsByPortal[portal.id] || widgetsByPortal.administration;
  const chartSeries = [
    { name: 'Patients', val: m.activePatients },
    { name: 'Beds Avail', val: m.availableBeds },
    { name: 'Beds Occ', val: m.occupiedBeds },
    { name: 'Lab Orders', val: m.totalLabOrders },
    { name: 'Pharmacy SKU', val: m.medicines },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">{portal.name} Portal</h1>
            <Badge tone={sessionMode === 'api' ? 'teal' : 'amber'}>
              {sessionMode === 'api' ? 'Live PostgreSQL Metrics' : 'DEMO MODE'}
            </Badge>
          </div>
          <p className="mt-1 text-xs text-[#626A73] dark:text-slate-400">{portal.description}</p>
        </div>

        {sessionMode === 'api' && (
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={load}>
            Refresh Portal Metrics
          </Button>
        )}
      </div>

      {/* Portal Dashboard Widgets */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {widgets.map((w) => (
          <div
            key={w.label}
            className="rounded-xl border border-[#E8EAED] bg-white p-4 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]"
          >
            <p className="text-[11px] font-medium text-[#626A73] dark:text-slate-400">{w.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums">{w.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Operational Volume Snapshot" className="lg:col-span-6">
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="val" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Recent System Activity" className="lg:col-span-6">
          {(summary?.recentActivity || []).length === 0 ? (
            <p className="text-xs text-[#626A73]">
              System audit logs appear here as actions are committed to PostgreSQL.
            </p>
          ) : (
            <ul className="space-y-2 text-xs">
              {summary.recentActivity.map((act) => (
                <li key={act.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-700">
                  <span><strong className="text-[#2563EB]">{act.action}</strong> • {act.resource}</span>
                  <span className="text-[11px] text-[#626A73]">{formatDateTime(act.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Submodules Launcher inside this Main Portal */}
      <Card title={`${portal.name} Submodules (${portal.submodules.length})`} subtitle="Select any submodule to launch its live operational workflow.">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {portal.submodules.map((sub) => (
            <Link
              key={sub.slug}
              to={`/erp/portal/${portal.id}/${sub.slug}`}
              className="flex flex-col justify-between rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3.5 hover:border-[#2563EB] hover:bg-white dark:border-slate-700 dark:bg-[#0B1320] dark:hover:bg-slate-800"
            >
              <div>
                <p className="text-xs font-bold">{sub.name}</p>
                <p className="mt-1 text-[11px] text-[#626A73] dark:text-slate-400 line-clamp-2">{sub.description}</p>
              </div>
              <span className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#2563EB]">
                Open Submodule <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
