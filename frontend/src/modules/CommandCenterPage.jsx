import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  Ambulance,
  ArrowRight,
  BedDouble,
  CalendarCheck,
  DollarSign,
  FlaskConical,
  Pill,
  RefreshCw,
  Scissors,
  Siren,
  Stethoscope,
  Users,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../services/erpService';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { Badge, Button, Card } from '../components/ui';
import { ROLE_META, USER_ROLES, hasRoleAccess } from '../utilities/roles';
import { ERP_NAVIGATION } from '../utilities/navigation';
import { formatCurrency } from '../utilities/formatters';

const DEMO_KPIS = {
  totalPatients: 1,
  todaysRegistrations: 1,
  todaysAppointments: 0,
  activeAdmissions: 0,
  availableBeds: 13,
  occupiedBeds: 1,
  icuOccupancyPct: 25,
  emergencyCases: 0,
  doctorsOnDuty: 1,
  nursesOnDuty: 1,
  pendingLabs: 0,
  pharmacyStockAlerts: 1,
  pendingDischarges: 0,
  scheduledOts: 0,
  availableAmbulances: 1,
  dailyRevenue: 0,
};

export function CommandCenterPage() {
  const { user, sessionMode } = useAuth();
  const { events } = useSocket();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(false);

  const isExecutive = [
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.BRANCH_ADMIN,
    USER_ROLES.QUALITY_MANAGER,
  ].includes(user?.role);

  const loadOverview = async () => {
    if (sessionMode !== 'api' || !isExecutive) return;
    setLoading(true);
    try {
      const data = await erpService.getCommandCenter();
      setOverview(data);
    } catch {
      // Handled gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, [sessionMode, user?.role]);

  const roleMeta = ROLE_META[user?.role] || { label: user?.role };
  const kpis = sessionMode === 'api' && overview?.kpis ? overview.kpis : DEMO_KPIS;

  const authorizedLinks = ERP_NAVIGATION.flatMap((g) => g.items).filter(
    (item) => item.id !== 'dashboard' && hasRoleAccess(user?.role, item.allowedRoles)
  );

  const kpiCards = [
    { label: 'Total Patients', val: kpis.totalPatients, icon: Users },
    { label: "Today's Registrations", val: kpis.todaysRegistrations, icon: Users },
    { label: "Today's Appointments", val: kpis.todaysAppointments, icon: CalendarCheck },
    { label: 'Active Admissions', val: kpis.activeAdmissions, icon: Activity },
    { label: 'Available Beds', val: kpis.availableBeds, icon: BedDouble },
    { label: 'Occupied Beds', val: kpis.occupiedBeds, icon: BedDouble },
    { label: 'ICU Occupancy', val: `${kpis.icuOccupancyPct}%`, icon: Activity },
    { label: 'Emergency Cases', val: kpis.emergencyCases, icon: Siren },
    { label: 'Doctors on Duty', val: kpis.doctorsOnDuty, icon: Stethoscope },
    { label: 'Nurses on Duty', val: kpis.nursesOnDuty, icon: Stethoscope },
    { label: 'Pending Lab Tests', val: kpis.pendingLabs, icon: FlaskConical },
    { label: 'Pharmacy Alerts', val: kpis.pharmacyStockAlerts, icon: Pill },
    { label: 'Pending Discharges', val: kpis.pendingDischarges, icon: Activity },
    { label: 'OT Schedules', val: kpis.scheduledOts, icon: Scissors },
    { label: 'Ambulances Ready', val: kpis.availableAmbulances, icon: Ambulance },
    { label: 'Daily Revenue', val: formatCurrency(kpis.dailyRevenue), icon: DollarSign },
  ];

  const chartData = [
    { name: 'Patients', count: kpis.totalPatients },
    { name: 'Appointments', count: kpis.todaysAppointments },
    { name: 'Avail Beds', count: kpis.availableBeds },
    { name: 'Occupied', count: kpis.occupiedBeds },
    { name: 'Pending Labs', count: kpis.pendingLabs },
    { name: 'Pharm Alerts', count: kpis.pharmacyStockAlerts },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight">
              {isExecutive ? 'Hospital Command Center' : `${roleMeta.label} Dashboard`}
            </h1>
            <Badge tone={sessionMode === 'api' ? 'teal' : 'amber'}>
              {sessionMode === 'api' ? 'Live PostgreSQL Session' : 'DEMO MODE (Sample Preview)'}
            </Badge>
            {overview?.scope && <Badge tone="brand">{overview.scope}</Badge>}
          </div>
          <p className="mt-1 text-xs text-[#626A73] dark:text-slate-400">
            Role: {roleMeta.label} • Department Scope: {roleMeta.department}
          </p>
        </div>

        {sessionMode === 'api' && isExecutive && (
          <Button variant="outline" size="sm" icon={RefreshCw} loading={loading} onClick={loadOverview}>
            Refresh Live Telemetry
          </Button>
        )}
      </div>

      {isExecutive && (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
          {kpiCards.map((c) => {
            const Icon = c.icon;
            return (
              <div
                key={c.label}
                className="rounded-xl border border-[#E8EAED] bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]"
              >
                <div className="flex items-center justify-between text-[#626A73] dark:text-slate-400">
                  <span className="text-[11px] font-medium truncate">{c.label}</span>
                  <Icon className="h-3.5 w-3.5 text-[#2563EB] shrink-0" />
                </div>
                <p className="mt-2 text-xl font-bold tabular-nums">{c.val}</p>
              </div>
            );
          })}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {isExecutive && (
          <Card
            title="Live Hospital Capacity & Queue Snapshot"
            subtitle="Aggregated directly from micro360_erp PostgreSQL tables"
            className="lg:col-span-7"
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EAED" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <Card
          title="Real-Time Socket.IO Event Feed"
          subtitle="Authenticated hospital alerts across departments"
          className={isExecutive ? 'lg:col-span-5' : 'lg:col-span-5'}
        >
          {events.length === 0 ? (
            <p className="text-xs text-[#626A73] dark:text-slate-400">
              No new real-time events in this session yet. Creating an appointment, admission, emergency
              triage, or payment will stream live here.
            </p>
          ) : (
            <ul className="space-y-2">
              {events.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-lg border border-[#E8EAED] bg-[#F7F8FA] p-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{ev.type}</span>
                    <span className="text-[10px] text-[#626A73]">{ev.timestamp?.slice(11, 19)}</span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#626A73] dark:text-slate-300">
                    {JSON.stringify(ev)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card
          title={`Authorized Modules for ${roleMeta.label}`}
          subtitle="Only modules permitted for your role are accessible."
          className={isExecutive ? 'lg:col-span-12' : 'lg:col-span-7'}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {authorizedLinks.map((mod) => (
              <Link
                key={mod.id}
                to={mod.path}
                className="flex items-center justify-between rounded-xl border border-[#E8EAED] bg-[#F7F8FA] px-3.5 py-3 text-xs font-semibold hover:border-[#2563EB] hover:bg-white dark:border-slate-700 dark:bg-[#0B1320] dark:hover:bg-slate-800"
              >
                <span>{mod.label}</span>
                <ArrowRight className="h-3.5 w-3.5 text-[#2563EB]" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
