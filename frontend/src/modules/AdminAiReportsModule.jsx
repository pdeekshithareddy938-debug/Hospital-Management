import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AlertTriangle, BrainCircuit, Building2, Download, Plus, ShieldCheck } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { downloadCsv, formatDateTime } from '../utilities/formatters';
import { SPECIALTY_MODULES } from '../utilities/navigation';
import { DepartmentStockPanel } from './inventory/DeptStockInvoicesAssetsModule';
import { OperationsOtAmbulanceModule } from './OperationsOtAmbulanceModule';

export function AdminConsoleModule() {
  const { addToast } = useToast();
  const [branches, setBranches] = useState([]);
  const [users, setUsers] = useState([]);
  const [logs, setLogs] = useState([]);
  const [rolesMatrix, setRolesMatrix] = useState([]);
  const [selectedRole, setSelectedRole] = useState('');
  const [permText, setPermText] = useState('');

  const load = () => {
    Promise.all([
      erpService.listBranches(),
      erpService.listUsers(),
      erpService.listAuditLogs(),
      erpService.listRolesMatrix().catch(() => []),
    ])
      .then(([b, u, l, rm]) => {
        setBranches(b);
        setUsers(u);
        setLogs(l);
        setRolesMatrix(rm);
        if (rm.length > 0 && !selectedRole) {
          setSelectedRole(rm[0].role);
          setPermText(rm[0].permissions.join(', '));
        }
      })
      .catch((e) => addToast({ title: 'Admin Load Notice', message: e.message, tone: 'warning' }));
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveRolePerms = async () => {
    try {
      const permissions = permText.split(',').map((s) => s.trim()).filter(Boolean);
      await erpService.updateRolePermissions({ role: selectedRole, permissions });
      addToast({ title: 'Permissions Saved', message: `Updated ${selectedRole} permissions in PostgreSQL.`, tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Save Denied', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Hospital, Multi-Branch, Roles & Audit Administration</h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          Tenant isolation, branch hierarchy, 22-role permission configuration, and immutable audit records.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card title="Hospital Branches">
          <div className="space-y-2">
            {branches.map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div>
                  <p className="font-bold flex items-center gap-1.5"><Building2 className="h-3.5 w-3.5 text-[#2563EB]" /> {b.name} ({b.code})</p>
                  <p className="text-[#626A73]">{b.city}, {b.state} • {b.phone}</p>
                </div>
                <Badge tone={b.isMainBranch ? 'brand' : 'neutral'}>{b.isMainBranch ? 'Main Campus' : 'Branch'}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card title="Registered ERP Accounts">
          <div className="max-h-64 space-y-2 overflow-y-auto">
            {users.map((u) => (
              <div key={u.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{u.firstName} {u.lastName}</p>
                  <p className="text-[11px] text-[#626A73]">{u.email}</p>
                </div>
                <Badge tone="teal">{u.role}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {rolesMatrix.length > 0 && (
        <Card title="Role & Permission Matrix (22 Hospital Roles)" subtitle="Super Admin can customize role permissions in PostgreSQL.">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={selectedRole}
              onChange={(e) => {
                const r = rolesMatrix.find((x) => x.role === e.target.value);
                setSelectedRole(e.target.value);
                setPermText((r?.permissions || []).join(', '));
              }}
              className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              {rolesMatrix.map((r) => (
                <option key={r.role} value={r.role}>{r.role}</option>
              ))}
            </select>
            <input
              type="text"
              value={permText}
              onChange={(e) => setPermText(e.target.value)}
              className="h-10 sm:col-span-2 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              placeholder="Comma-separated permissions..."
            />
          </div>
          <Button size="sm" className="mt-3" onClick={handleSaveRolePerms}>Save Role Permissions</Button>
        </Card>
      )}

      <Card title="Security Audit Trail">
        <div className="max-h-72 space-y-1.5 overflow-y-auto text-xs">
          {logs.map((l) => (
            <div key={l.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
              <span><span className="font-semibold text-[#2563EB]">{l.action}</span> on {l.resource} ({l.user?.email || 'system'})</span>
              <span className="text-[11px] text-[#626A73]">{formatDateTime(l.createdAt)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function AiIntelligenceModule() {
  const [insights, setInsights] = useState(null);
  useEffect(() => {
    erpService.getAiInsights().then(setInsights).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <BrainCircuit className="h-6 w-6 text-[#2563EB]" />
        <h1 className="text-2xl font-bold">MICRO360 AI Intelligence (Advisory)</h1>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
        <p>{insights?.advisoryDisclaimer || 'ADVISORY ONLY: AI predictions never independently diagnose patients or make autonomous clinical decisions.'}</p>
      </div>

      {insights && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <Card title="Current Bed Occupancy"><p className="text-2xl font-bold">{insights.forecasts.currentBedOccupancyPct}%</p></Card>
          <Card title="24h Projected Occupancy"><p className="text-2xl font-bold">{insights.forecasts.projected24hOccupancyPct}%</p></Card>
          <Card title="Est. OPD Wait Time"><p className="text-2xl font-bold">{insights.forecasts.estimatedOpdWaitMinutes} mins</p></Card>
          <Card title="Expired Batches Flagged"><p className="text-2xl font-bold">{insights.forecasts.expiredMedicineBatchesDetected}</p></Card>
        </div>
      )}

      <Card title="Operational Recommendations">
        <ul className="space-y-2 text-xs">
          {(insights?.recommendations || []).map((rec) => (
            <li key={rec} className="rounded-xl border border-[#E8EAED] p-3 dark:border-slate-800">{rec}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

export function ReportsExportsModule() {
  const { addToast } = useToast();
  const exportPatientsCsv = async () => {
    try {
      const patients = await erpService.listPatients();
      downloadCsv('micro360_patients_report.csv', patients.map((p) => ({
        MRN: p.mrn,
        Name: `${p.firstName} ${p.lastName}`,
        Gender: p.gender,
        BloodGroup: p.bloodGroup || '',
        Phone: p.phone,
      })));
      addToast({ title: 'Exported CSV', message: 'Patient registry CSV downloaded.', tone: 'success' });
    } catch (err) {
      addToast({ title: 'Export Failed', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Hospital Reports & Exports</h1>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card title="Patient Registration Report">
          <p className="text-xs text-[#626A73]">Export unified MRN patient registry in Excel-compatible CSV.</p>
          <Button size="sm" icon={Download} className="mt-4" onClick={exportPatientsCsv}>Export Patients CSV</Button>
        </Card>
        <Card title="Print Operational Summary">
          <p className="text-xs text-[#626A73]">Generate browser PDF print view of active screen.</p>
          <Button size="sm" variant="outline" className="mt-4" onClick={() => window.print()}>Print / Save PDF</Button>
        </Card>
      </div>
    </div>
  );
}

export function SpecialtyHubModule() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Specialty & Support Departments Hub</h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          Every department connects to the centralized PostgreSQL DepartmentRecord ledger.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {SPECIALTY_MODULES.map((m) => (
          <Card key={m.slug} title={m.name} subtitle={m.category}>
            <p className="text-xs text-[#626A73] dark:text-slate-300">{m.description}</p>
            <Link to={`/erp/module/${m.slug}`} className="mt-3 inline-block text-xs font-semibold text-[#2563EB] hover:underline">
              Open Department Ledger →
            </Link>
          </Card>
        ))}
      </div>
    </div>
  );
}

export function DepartmentLedgerModule({ fixedSlug = null }) {
  const params = useParams();
  const slug = fixedSlug || params.slug || 'general';
  const { addToast } = useToast();
  const [records, setRecords] = useState([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('OPERATIONAL');

  const meta = SPECIALTY_MODULES.find((m) => m.slug === slug);

  const load = async () => {
    try {
      setRecords(await erpService.listModuleRecords(slug));
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, [slug]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      await erpService.createModuleRecord(slug, { title, category });
      setTitle('');
      addToast({ title: 'Record Created', message: `Saved in PostgreSQL under ${slug}.`, tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Save Failed', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Badge tone="brand">{meta?.category || 'Department Operations'}</Badge>
        <h1 className="mt-2 text-2xl font-bold">{meta?.name || slug.toUpperCase()}</h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">{meta?.description || 'PostgreSQL-persisted operational department ledger.'}</p>
      </div>

      <Card title="Log New Department Record">
        <form onSubmit={handleCreate} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input id="mod-title" label="Record Title / Task" required className="sm:col-span-2" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Input id="mod-cat" label="Category" required value={category} onChange={(e) => setCategory(e.target.value)} />
          <div className="flex items-end">
            <Button type="submit" icon={Plus} className="w-full">Save Record</Button>
          </div>
        </form>
      </Card>

      <Card title="Persisted Records">
        {records.length === 0 ? (
          <p className="text-xs text-[#626A73]">No records logged yet for {slug}. Create one above.</p>
        ) : (
          <div className="space-y-2">
            {records.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{r.referenceNo} — {r.title}</p>
                  <p className="text-[#626A73]">{r.category} • By {r.createdBy} • {formatDateTime(r.createdAt)}</p>
                </div>
                <Badge tone="teal">{r.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function DedicatedOpsModule({ kind }) {
  const { addToast } = useToast();
  if (kind === 'operation-theatre' || kind === 'ambulance') {
    return <OperationsOtAmbulanceModule kind={kind} />;
  }
  const [units, setUnits] = useState([]);
  const [form, setForm] = useState({ bagNumber: '', bloodGroup: 'O+', component: 'PRBC', expiresAt: '' });
  const [loading, setLoading] = useState(true);

  const loadUnits = () => {
    setLoading(true);
    erpService
      .listBloodBank()
      .then((res) => setUnits(res || []))
      .catch((err) => addToast({ title: 'Blood Bank Load Error', message: err.message, tone: 'error' }))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadUnits();
  }, [kind]);

  const handleAddUnit = async (e) => {
    e.preventDefault();
    try {
      await erpService.createBloodUnit(form);
      addToast({ title: 'Blood Unit Registered', message: `Bag ${form.bagNumber} added to inventory.`, tone: 'success' });
      setForm({ bagNumber: '', bloodGroup: 'O+', component: 'PRBC', expiresAt: '' });
      loadUnits();
    } catch (err) {
      addToast({ title: 'Registration Error', message: err.message, tone: 'error' });
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await erpService.updateBloodUnit(id, { status });
      addToast({ title: 'Status Updated', message: `Unit marked ${status}.`, tone: 'info' });
      loadUnits();
    } catch (err) {
      addToast({ title: 'Update Error', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Blood Bank & Component Inventory</h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          PostgreSQL component tracking across PRBC, Whole Blood, Platelets, FFP, and Cryo units.
        </p>
      </div>

      <Card title="Register Cross-Matched Blood Unit">
        <form onSubmit={handleAddUnit} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <Input id="bb-bag" label="Bag Number" placeholder="BB-2026-A-01" required value={form.bagNumber} onChange={(e) => setForm({ ...form, bagNumber: e.target.value })} />
          <div>
            <label className="mb-1 block text-xs font-medium">Blood Group</label>
            <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Component</label>
            <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.component} onChange={(e) => setForm({ ...form, component: e.target.value })}>
              {['PRBC', 'WHOLE_BLOOD', 'FFP', 'PLATELETS', 'CRYO'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <Input id="bb-exp" type="date" label="Expiry Date" required value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
          <div className="flex items-end">
            <Button type="submit" icon={Plus} className="w-full">Add Bag</Button>
          </div>
        </form>
      </Card>

      <Card title="Live Blood Bank Inventory">
        {loading ? (
          <p className="text-xs text-[#626A73]">Loading PostgreSQL blood units...</p>
        ) : units.length === 0 ? (
          <p className="text-xs text-[#626A73]">No blood component units recorded.</p>
        ) : (
          <div className="space-y-2">
            {units.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{u.bagNumber} • {u.bloodGroup} ({u.component})</p>
                  <p className="text-[#626A73]">Collected: {formatDateTime(u.collectedAt)} • Expires: {formatDateTime(u.expiresAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={u.status === 'AVAILABLE' ? 'teal' : u.status === 'ISSUED' ? 'brand' : 'amber'}>{u.status}</Badge>
                  <select
                    value={u.status}
                    onChange={(e) => handleStatusChange(u.id, e.target.value)}
                    className="rounded border border-[#E8EAED] px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                  >
                    {['AVAILABLE', 'RESERVED', 'ISSUED', 'QUARANTINED', 'EXPIRED'].map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function PatientPortalModule() {
  const [appointments, setAppointments] = useState([]);
  const [invoices, setInvoices] = useState([]);

  useEffect(() => {
    erpService.listAppointments().then(setAppointments).catch(() => {});
    erpService.listInvoices().then(setInvoices).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-[#0F766E]" />
        <h1 className="text-2xl font-bold">Patient & Authorized Family Portal</h1>
      </div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card title="Your Appointments">
          {appointments.length === 0 ? (
            <p className="text-xs text-[#626A73]">No appointments found for your account.</p>
          ) : (
            appointments.map((a) => (
              <div key={a.id} className="mb-2 rounded-lg border p-2.5 text-xs dark:border-slate-700">
                Token #{a.tokenNumber} — {a.department?.name} ({a.status})
              </div>
            ))
          )}
        </Card>
        <Card title="Billing Statements">
          {invoices.length === 0 ? (
            <p className="text-xs text-[#626A73]">No invoices found for your account.</p>
          ) : (
            invoices.map((i) => (
              <div key={i.id} className="mb-2 rounded-lg border p-2.5 text-xs dark:border-slate-700">
                {i.invoiceNo} — {i.status} (Total: {i.totalAmount})
              </div>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}
