import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FlaskConical,
  Plus,
  RefreshCw,
  Search,
  TestTube2,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency } from '../../utilities/formatters';

export function LabDashboardPanel({ onAcknowledgeCritical }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [dash, setDash] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await erpService.getLabDashboard();
      setDash(data);
    } catch (err) {
      addToast(err.message || 'Unable to load laboratory dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const m = dash?.metrics || {};
  const canAck = ['DOCTOR', 'SUPER_ADMIN'].includes(user?.role);

  const handleAck = async (orderId) => {
    try {
      await erpService.acknowledgeCriticalLabAlert(orderId);
      addToast('Critical alert acknowledged and logged.', 'success');
      loadDashboard();
      if (onAcknowledgeCritical) onAcknowledgeCritical();
    } catch (err) {
      addToast(err.message || 'Unable to acknowledge critical alert.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink-heading dark:text-white">Laboratory Operations Dashboard</h3>
          <p className="text-xs text-ink-muted">Live test requests, specimen pipeline, validation queue, and critical result notifications</p>
        </div>
        <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadDashboard}>
          Refresh Metrics
        </Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: 'Total Requests', value: m.totalRequests ?? 0, tone: 'text-ink-heading dark:text-white' },
          { label: 'Pending Requests', value: m.pendingRequests ?? 0, tone: 'text-amber-600' },
          { label: 'Samples Collected', value: m.samplesCollected ?? 0, tone: 'text-brand' },
          { label: 'Processing', value: m.processing ?? 0, tone: 'text-indigo-600' },
          { label: 'Awaiting Validation', value: m.awaitingValidation ?? 0, tone: 'text-orange-600' },
          { label: 'Completed Reports', value: m.completedReports ?? 0, tone: 'text-tealclinical' },
          { label: 'Critical Alerts', value: m.criticalResults ?? 0, tone: 'text-rose-600' },
          { label: 'Daily Tests', value: m.dailyTests ?? 0, tone: 'text-brand' },
          { label: 'Monthly Tests', value: m.monthlyTests ?? 0, tone: 'text-tealclinical' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-surface-border bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]"
          >
            <p className="text-[11px] font-medium text-ink-muted">{kpi.label}</p>
            <p className={`mt-1.5 text-2xl font-bold ${kpi.tone}`}>{kpi.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Tests by Laboratory Category" subtitle="Departmental test volume from database records">
          {dash?.categoryChart?.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.categoryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0F766E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-ink-muted">No laboratory orders recorded yet.</p>
          )}
        </Card>

        <Card title="Critical Result Alerts" subtitle="Values exceeding clinical panic thresholds requiring clinician acknowledgment">
          {dash?.criticalAlerts?.length ? (
            <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
              {dash.criticalAlerts.map((c) => (
                <div
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs dark:border-rose-900/40 dark:bg-rose-950/20"
                >
                  <div>
                    <p className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {c.orderNo} · {c.testName} ({c.resultValue || 'Critical'})
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Patient: {c.patient?.firstName} {c.patient?.lastName} ({c.patient?.mrn}) · Dr: {c.requestingDoctorName || 'Physician'}
                    </p>
                  </div>
                  {c.criticalAckBy ? (
                    <Badge tone="teal">Ack by {c.criticalAckBy}</Badge>
                  ) : canAck ? (
                    <Button size="sm" variant="danger" icon={CheckCircle2} onClick={() => handleAck(c.id)}>
                      Acknowledge
                    </Button>
                  ) : (
                    <Badge tone="rose">Pending Doctor Ack</Badge>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-ink-muted">No active critical alerts right now.</p>
          )}
        </Card>
      </div>
    </div>
  );
}

export function LabCatalogModule() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [catalog, setCatalog] = useState([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'Hematology',
    referenceRange: '',
    unit: 'mg/dL',
    price: 450,
    sampleRequirement: 'Whole Blood (EDTA)',
    turnaroundHours: 6,
    isActive: true,
  });

  const canManage = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'LAB_TECHNICIAN'].includes(user?.role);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const list = await erpService.listLabCatalog(q ? { q } : {});
      setCatalog(list || []);
    } catch (err) {
      addToast(err.message || 'Unable to load lab catalogue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, q]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const openAdd = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      category: 'Biochemistry',
      referenceRange: '',
      unit: 'mg/dL',
      price: 500,
      sampleRequirement: 'Serum (SST)',
      turnaroundHours: 6,
      isActive: true,
    });
    setOpenModal(true);
  };

  const openEdit = (item) => {
    setEditing(item);
    setForm({
      code: item.code,
      name: item.name,
      category: item.category,
      referenceRange: item.referenceRange,
      unit: item.unit,
      price: item.price,
      sampleRequirement: item.sampleRequirement || 'Whole Blood / Serum',
      turnaroundHours: item.turnaroundHours || 6,
      isActive: item.isActive !== false,
    });
    setOpenModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await erpService.updateLabCatalogItem(editing.id, {
          name: form.name,
          category: form.category,
          referenceRange: form.referenceRange,
          unit: form.unit,
          price: Number(form.price),
          sampleRequirement: form.sampleRequirement,
          turnaroundHours: Number(form.turnaroundHours),
          isActive: Boolean(form.isActive),
        });
        addToast(`Updated lab test ${form.code}.`, 'success');
      } else {
        await erpService.upsertLabCatalogItem({
          ...form,
          price: Number(form.price),
          turnaroundHours: Number(form.turnaroundHours),
        });
        addToast(`Added lab test ${form.code} to catalogue.`, 'success');
      }
      setOpenModal(false);
      loadCatalog();
    } catch (err) {
      addToast(err.message || 'Unable to save lab test.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (item) => {
    try {
      await erpService.updateLabCatalogItem(item.id, { isActive: !item.isActive });
      addToast(`${item.name} ${item.isActive ? 'deactivated' : 'activated'}.`, 'success');
      loadCatalog();
    } catch (err) {
      addToast(err.message || 'Status update failed.', 'error');
    }
  };

  return (
    <Card
      title={`Laboratory Test Catalogue (${catalog.length})`}
      subtitle="Configurable diagnostic tests, specimen instructions, reference standards, TAT, and billing tariffs"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search code, test, category..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              className="h-8 rounded-lg border border-surface-border bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          {canManage && (
            <Button size="sm" icon={Plus} onClick={openAdd}>
              Add Lab Test
            </Button>
          )}
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
              <th className="py-2.5 pr-3">Code</th>
              <th className="py-2.5 pr-3">Test Name</th>
              <th className="py-2.5 pr-3">Category</th>
              <th className="py-2.5 pr-3">Sample Requirement</th>
              <th className="py-2.5 pr-3">Reference Range</th>
              <th className="py-2.5 pr-3">TAT</th>
              <th className="py-2.5 pr-3">Tariff</th>
              <th className="py-2.5 pr-3">Status</th>
              {canManage && <th className="py-2.5 text-right">Actions</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-ink-muted">Loading laboratory test catalogue...</td>
              </tr>
            ) : catalog.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-6 text-center text-ink-muted">No matching laboratory tests found.</td>
              </tr>
            ) : (
              catalog.map((t) => (
                <tr key={t.id} className="hover:bg-surface-section/60 dark:hover:bg-slate-900/40">
                  <td className="py-2.5 pr-3 font-mono font-semibold text-brand">{t.code}</td>
                  <td className="py-2.5 pr-3 font-semibold flex items-center gap-1.5">
                    <TestTube2 className="h-3.5 w-3.5 text-tealclinical" /> {t.name}
                  </td>
                  <td className="py-2.5 pr-3">{t.category}</td>
                  <td className="py-2.5 pr-3 text-ink-muted">{t.sampleRequirement || 'Whole Blood / Serum'}</td>
                  <td className="py-2.5 pr-3">{t.referenceRange} {t.unit}</td>
                  <td className="py-2.5 pr-3">{t.turnaroundHours || 6}h</td>
                  <td className="py-2.5 pr-3 font-semibold">{formatCurrency(t.price)}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={t.isActive !== false ? 'teal' : 'neutral'}>{t.isActive !== false ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  {canManage && (
                    <td className="py-2.5 text-right space-x-1.5">
                      <Button size="sm" variant="outline" onClick={() => openEdit(t)}>Edit</Button>
                      <Button size="sm" variant="ghost" onClick={() => toggleActive(t)}>
                        {t.isActive !== false ? 'Deactivate' : 'Activate'}
                      </Button>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={openModal}
        onClose={() => setOpenModal(false)}
        title={editing ? `Edit Laboratory Test (${editing.code})` : 'Add Laboratory Test to Catalogue'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Test Code"
              value={form.code}
              disabled={Boolean(editing)}
              onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))}
              placeholder="HBA1C"
              required
            />
            <Input
              label="Test Name"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Glycated Hemoglobin"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Category"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              required
            />
            <Input
              label="Sample Requirement"
              value={form.sampleRequirement}
              onChange={(e) => setForm((p) => ({ ...p, sampleRequirement: e.target.value }))}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input
              label="Reference Range"
              value={form.referenceRange}
              onChange={(e) => setForm((p) => ({ ...p, referenceRange: e.target.value }))}
              required
            />
            <Input
              label="Unit"
              value={form.unit}
              onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
              required
            />
            <Input
              label="Turnaround (hrs)"
              type="number"
              value={form.turnaroundHours}
              onChange={(e) => setForm((p) => ({ ...p, turnaroundHours: e.target.value }))}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3 items-end">
            <Input
              label="Price (INR)"
              type="number"
              value={form.price}
              onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
              required
            />
            <label className="flex items-center gap-2 text-xs pb-2">
              <input
                type="checkbox"
                checked={form.isActive}
                onChange={(e) => setForm((p) => ({ ...p, isActive: e.target.checked }))}
              />
              Test Active for Doctor Ordering
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={FlaskConical}>
              {editing ? 'Update Test' : 'Save to Catalogue'}
            </Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}
