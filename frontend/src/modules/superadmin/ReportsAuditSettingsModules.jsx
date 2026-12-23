import { useCallback, useEffect, useState } from 'react';
import { Bell, Download, FileBarChart2, Plus, Printer, RefreshCw, Save, Settings, Shield } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { USER_ROLES } from '../../utilities/roles';
import { downloadCsv, formatDateTime } from '../../utilities/formatters';

const REPORT_TYPES = [
  { id: 'patient-registrations', label: 'Patient Registrations' },
  { id: 'doctor-performance', label: 'Doctor Performance' },
  { id: 'department-performance', label: 'Department Performance' },
  { id: 'appointments', label: 'Appointments' },
  { id: 'admissions-discharges', label: 'Admissions & Discharges' },
  { id: 'bed-occupancy', label: 'Bed Occupancy' },
  { id: 'revenue-expenses', label: 'Revenue & Expenses' },
  { id: 'pharmacy-inventory', label: 'Pharmacy Inventory' },
  { id: 'laboratory-activity', label: 'Laboratory Activity' },
];

export function AdminReportsModule() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('patient-registrations');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportData, setReportData] = useState({ count: 0, rows: [] });
  const [loading, setLoading] = useState(false);

  const runReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpService.generateAdminReport(reportType, { from: fromDate, to: toDate });
      setReportData(res);
    } catch (err) {
      addToast({ title: 'Report Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [reportType, fromDate, toDate, addToast]);

  useEffect(() => {
    runReport();
  }, [runReport]);

  const handleExport = () => {
    if (!reportData.rows?.length) {
      addToast({ title: 'No Rows', message: 'No data to export for active filters.', tone: 'warning' });
      return;
    }
    downloadCsv(`micro360_${reportType}.csv`, reportData.rows);
    addToast({ title: 'CSV Exported', message: `Downloaded ${reportData.rows.length} rows.`, tone: 'success' });
  };

  const cols = reportData.rows?.[0] ? Object.keys(reportData.rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileBarChart2 className="h-6 w-6 text-[#2563EB]" />
            Executive Reports & Analytics
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Generate database-verified reports with date range filtering, CSV export, and printable views.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={Download} onClick={handleExport}>Export CSV</Button>
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print / PDF</Button>
        </div>
      </div>

      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Report Category</label>
            <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {REPORT_TYPES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
          <Input type="date" label="From Date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input type="date" label="To Date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <div className="flex items-end">
            <Button className="w-full" icon={RefreshCw} loading={loading} onClick={runReport}>Generate Report</Button>
          </div>
        </div>

        <p className="mb-2 text-xs text-[#626A73]">Showing {reportData.count || 0} PostgreSQL records for <strong>{reportType}</strong></p>
        {cols.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#626A73]">No records matched for this report range.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                  {cols.map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {reportData.rows.map((row, idx) => (
                  <tr key={idx}>
                    {cols.map((c) => <td key={c} className="py-2 pr-3">{String(row[c])}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export function NotificationsAuditModule({ defaultTab = 'notifications' }) {
  const { addToast } = useToast();
  const [tab, setTab] = useState(defaultTab);
  const [notifications, setNotifications] = useState([]);
  const [logs, setLogs] = useState([]);
  const [q, setQ] = useState('');
  const [openModal, setOpenModal] = useState(false);
  const [form, setForm] = useState({ title: '', message: '', category: 'ANNOUNCEMENT', role: 'ALL' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [n, a] = await Promise.all([erpService.listAllNotifications(), erpService.listAuditLogs()]);
      setNotifications(n);
      setLogs(a);
    } catch (err) {
      addToast({ title: 'Load Failed', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    load();
  }, [load]);

  const handleBroadcast = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createNotificationBroadcast(form);
      addToast({ title: 'Announcement Sent', message: 'Notification stored in PostgreSQL.', tone: 'success' });
      setOpenModal(false);
      setForm({ title: '', message: '', category: 'ANNOUNCEMENT', role: 'ALL' });
      await load();
    } catch (err) {
      addToast({ title: 'Send Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const term = q.trim().toLowerCase();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {tab === 'notifications' ? <Bell className="h-6 w-6 text-[#2563EB]" /> : <Shield className="h-6 w-6 text-[#0F766E]" />}
            Hospital Notifications & Immutable Audit Logs
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Broadcast system announcements and inspect security, clinical, and financial audit events.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'notifications' ? 'primary' : 'outline'} onClick={() => setTab('notifications')}>Notifications</Button>
          <Button size="sm" variant={tab === 'audit' ? 'primary' : 'outline'} onClick={() => setTab('audit')}>Audit Logs</Button>
          <Button size="sm" icon={Plus} onClick={() => setOpenModal(true)}>New Announcement</Button>
        </div>
      </div>

      <Input label="Filter entries..." value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search action, user, title, or resource..." />

      {tab === 'notifications' ? (
        <Card title={`Hospital Notifications (${notifications.length})`}>
          <div className="space-y-2 text-xs">
            {notifications
              .filter((n) => !term || n.title.toLowerCase().includes(term) || n.message.toLowerCase().includes(term))
              .map((n) => (
                <div key={n.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2.5 dark:border-slate-800">
                  <div>
                    <p className="font-semibold">{n.title} <Badge tone="brand">{n.severity}</Badge></p>
                    <p className="text-[#626A73]">{n.message}</p>
                  </div>
                  <span className="text-[11px] text-[#626A73]">{n.role || 'ALL'} • {formatDateTime(n.createdAt)}</span>
                </div>
              ))}
          </div>
        </Card>
      ) : (
        <Card title={`Security & Operational Audit Logs (${logs.length})`}>
          <div className="space-y-1.5 text-xs">
            {logs
              .filter((l) => !term || l.action.toLowerCase().includes(term) || l.resource.toLowerCase().includes(term) || (l.user?.email || '').toLowerCase().includes(term))
              .map((l) => (
                <div key={l.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                  <span><strong className="text-[#2563EB]">{l.action}</strong> on {l.resource} • {l.user?.email || 'system'} ({l.user?.role || '-'})</span>
                  <span className="text-[11px] text-[#626A73]">{formatDateTime(l.createdAt)}</span>
                </div>
              ))}
          </div>
        </Card>
      )}

      <Modal isOpen={openModal} onClose={() => setOpenModal(false)} title="Broadcast Hospital Announcement">
        <form onSubmit={handleBroadcast} className="space-y-3">
          <Input label="Title" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} required />
          <Input label="Message" value={form.message} onChange={(e) => setForm((p) => ({ ...p, message: e.target.value }))} required />
          <div>
            <label className="mb-1 block text-xs font-semibold">Target Audience</label>
            <select value={form.role} onChange={(e) => setForm((p) => ({ ...p, role: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="ALL">All Hospital Users</option>
              {Object.values(USER_ROLES).map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Dispatch</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function HospitalSettingsModule() {
  const { addToast } = useToast();
  const [hospital, setHospital] = useState(null);
  const [settings, setSettings] = useState({
    defaultAppointmentSlotMin: '15',
    notificationsEnabled: 'true',
    autoTokenPrefix: 'OPD',
    emergencyHotlineBanner: 'true',
  });
  const [workingHours, setWorkingHours] = useState([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    erpService
      .getHospitalSettings()
      .then((res) => {
        setHospital(res.hospital);
        setSettings((prev) => ({ ...prev, ...(res.settings || {}) }));
        setWorkingHours(res.workingHours || []);
      })
      .catch((err) => addToast({ title: 'Settings Load Failed', message: err.message, tone: 'error' }));
  }, [addToast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!hospital) return;
    setSaving(true);
    try {
      await erpService.updateHospitalSettings({
        hospital: {
          name: hospital.name,
          tagline: hospital.tagline || '',
          registrationNo: hospital.registrationNo || '',
          abdmFacilityId: hospital.abdmFacilityId || '',
          phone: hospital.phone,
          emergencyPhone: hospital.emergencyPhone,
          email: hospital.email,
          website: hospital.website || '',
          address: hospital.address,
          primaryColor: hospital.primaryColor || '#183B56',
          accentColor: hospital.accentColor || '#2563EB',
        },
        settings,
      });
      addToast({ title: 'Settings Saved', message: 'Hospital profile and configuration saved to PostgreSQL.', tone: 'success' });
    } catch (err) {
      addToast({ title: 'Save Failed', message: err.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (!hospital) return <p className="text-xs text-[#626A73]">Loading hospital configuration...</p>;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Settings className="h-6 w-6 text-[#2563EB]" />
          Hospital Profile & System Settings
        </h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          Manage legal profile, contact details, appointment rules, notification preferences, and operating hours.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-6">
        <Card title="Hospital Identity & Contact">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Input label="Hospital Name" value={hospital.name} onChange={(e) => setHospital((p) => ({ ...p, name: e.target.value }))} required />
            <Input label="Tagline" value={hospital.tagline || ''} onChange={(e) => setHospital((p) => ({ ...p, tagline: e.target.value }))} />
            <Input label="Registration Number" value={hospital.registrationNo || ''} onChange={(e) => setHospital((p) => ({ ...p, registrationNo: e.target.value }))} />
            <Input label="ABDM Facility ID" value={hospital.abdmFacilityId || ''} onChange={(e) => setHospital((p) => ({ ...p, abdmFacilityId: e.target.value }))} />
            <Input label="Primary Phone" value={hospital.phone} onChange={(e) => setHospital((p) => ({ ...p, phone: e.target.value }))} required />
            <Input label="Emergency Phone" value={hospital.emergencyPhone} onChange={(e) => setHospital((p) => ({ ...p, emergencyPhone: e.target.value }))} required />
            <Input type="email" label="Hospital Email" value={hospital.email} onChange={(e) => setHospital((p) => ({ ...p, email: e.target.value }))} required />
            <Input label="Website" value={hospital.website || ''} onChange={(e) => setHospital((p) => ({ ...p, website: e.target.value }))} />
            <Input label="Address" className="md:col-span-2" value={hospital.address} onChange={(e) => setHospital((p) => ({ ...p, address: e.target.value }))} required />
          </div>
        </Card>

        <Card title="Appointment, Notification & System Configuration">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            <Input label="Default Slot Duration (min)" value={settings.defaultAppointmentSlotMin} onChange={(e) => setSettings((p) => ({ ...p, defaultAppointmentSlotMin: e.target.value }))} />
            <Input label="OPD Token Prefix" value={settings.autoTokenPrefix} onChange={(e) => setSettings((p) => ({ ...p, autoTokenPrefix: e.target.value }))} />
            <div>
              <label className="mb-1 block text-xs font-semibold">Real-Time Notifications</label>
              <select value={settings.notificationsEnabled} onChange={(e) => setSettings((p) => ({ ...p, notificationsEnabled: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="true">Enabled</option>
                <option value="false">Muted</option>
              </select>
            </div>
          </div>
          <Button type="submit" size="sm" icon={Save} loading={saving} className="mt-4">Save Hospital Configuration</Button>
        </Card>
      </form>

      {workingHours.length > 0 && (
        <Card title="Branch Operating Hours">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs">
            {workingHours.map((wh) => (
              <div key={wh.id} className="rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-800">
                <p className="font-semibold">{wh.dayOfWeek}</p>
                <p className="text-[#626A73]">{wh.isClosed ? 'Emergency Only' : `${wh.openTime} – ${wh.closeTime}`}</p>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
