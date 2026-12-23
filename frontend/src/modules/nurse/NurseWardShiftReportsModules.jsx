import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, BedDouble, Bell, Clock, Download, FileBarChart2, Send } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { downloadCsv, formatDateTime } from '../../utilities/formatters';

export function NurseWardBedOverviewModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ wards: [], transfers: [], discharges: [] });
  const [loading, setLoading] = useState(true);

  const loadWards = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpService.getNurseWardsOverview();
      setData(res || { wards: [], transfers: [], discharges: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load ward and bed synchronization view.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadWards();
  }, [loadWards]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-surface-section px-4 py-2.5 text-xs text-ink-body dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
        Bed allocations and transfers are synchronized live with Reception and Super Admin portals. Nurses monitor ward occupancy, assigned patients, and cleaning/discharge turnaround without overriding bed allocation rules.
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Loading synchronized ward & bed inventory...</p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.wards.map((ward) => {
              const occupied = ward.beds.filter((b) => b.status === 'OCCUPIED').length;
              const available = ward.beds.filter((b) => b.status === 'AVAILABLE').length;
              return (
                <Card
                  key={ward.id}
                  title={`${ward.name} (${ward.code})`}
                  subtitle={`${ward.wardType} • Floor ${ward.floor} • ${occupied} Occupied / ${available} Available`}
                >
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {ward.beds.map((bed) => {
                      const activeAdm = bed.admissions?.[0];
                      return (
                        <div
                          key={bed.id}
                          className={`rounded-lg border p-2.5 text-xs ${
                            bed.status === 'OCCUPIED'
                              ? 'border-blue-200 bg-blue-50/50 dark:border-blue-900/40 dark:bg-blue-950/20'
                              : bed.status === 'AVAILABLE'
                                ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-950/20'
                                : 'border-amber-200 bg-amber-50/50 dark:border-amber-900/40 dark:bg-amber-950/20'
                          }`}
                        >
                          <div className="flex items-center justify-between font-bold">
                            <span className="flex items-center gap-1"><BedDouble className="h-3.5 w-3.5" /> {bed.bedNumber}</span>
                            <Badge tone={bed.status === 'OCCUPIED' ? 'brand' : bed.status === 'AVAILABLE' ? 'teal' : 'amber'}>{bed.status}</Badge>
                          </div>
                          {activeAdm ? (
                            <div className="mt-1.5 text-[11px]">
                              <div className="font-semibold">{activeAdm.patient?.firstName} {activeAdm.patient?.lastName}</div>
                              <div className="text-ink-muted">{activeAdm.patient?.mrn}</div>
                            </div>
                          ) : (
                            <div className="mt-1.5 text-[11px] text-ink-muted">Room {bed.room?.roomNumber || '-'}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </Card>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title="Recent Bed Transfers">
              {data.transfers.length === 0 ? (
                <p className="text-xs text-ink-muted">No recent ward/bed transfers logged.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.transfers.map((tr) => (
                    <div key={tr.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                      <span>{tr.admission?.patient?.firstName} {tr.admission?.patient?.lastName}: {tr.fromBed?.bedNumber || '-'} → {tr.toBed?.bedNumber}</span>
                      <span className="text-[11px] text-ink-muted">{formatDateTime(tr.transferredAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
            <Card title="Discharge Status Tracker">
              {data.discharges.length === 0 ? (
                <p className="text-xs text-ink-muted">No planned or recent discharges.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {data.discharges.map((d) => (
                    <div key={d.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                      <span>{d.patient?.firstName} {d.patient?.lastName} ({d.bed?.ward?.name || 'Ward'})</span>
                      <Badge tone={d.status === 'DISCHARGED' ? 'teal' : 'amber'}>{d.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

export function NurseShiftHandoverModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ assignedShift: {}, handovers: [] });
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    shiftType: 'DAY',
    actionType: 'HANDOVER',
    incomingNurseName: '',
    sbarSituation: '',
    sbarBackground: '',
    sbarAssessment: '',
    sbarRecommendation: '',
  });

  const loadHandovers = useCallback(async () => {
    try {
      const res = await erpService.listNurseShiftHandovers();
      setData(res || { assignedShift: {}, handovers: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load shift handover records.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadHandovers();
  }, [loadHandovers]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.createNurseShiftHandover(form);
      addToast(res.message || 'Shift handover submitted.', 'success');
      setForm({ ...form, sbarSituation: '', sbarBackground: '', sbarAssessment: '', sbarRecommendation: '' });
      loadHandovers();
    } catch (err) {
      addToast(err.message || 'Failed to record shift action.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Shift Control & SBAR Handover" className="lg:col-span-5">
          <div className="mb-4 rounded-xl bg-surface-section p-3 text-xs dark:bg-slate-800">
            <div className="font-bold">Assigned Shift: {data.assignedShift?.shiftPattern || 'DAY'}</div>
            <div className="text-ink-muted">{data.assignedShift?.designation} ({data.assignedShift?.employeeCode}) · {data.assignedShift?.department}</div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-medium">Action Type</label>
                <select
                  className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                  value={form.actionType}
                  onChange={(e) => setForm({ ...form, actionType: e.target.value })}
                >
                  <option value="HANDOVER">SBAR Shift Handover</option>
                  <option value="SHIFT_START">Log Shift Start</option>
                  <option value="SHIFT_END">Log Shift End</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-medium">Shift</label>
                <select
                  className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                  value={form.shiftType}
                  onChange={(e) => setForm({ ...form, shiftType: e.target.value })}
                >
                  <option value="DAY">DAY</option>
                  <option value="EVENING">EVENING</option>
                  <option value="NIGHT">NIGHT</option>
                </select>
              </div>
            </div>

            <Input label="Incoming Nurse Name" value={form.incomingNurseName} onChange={(e) => setForm({ ...form, incomingNurseName: e.target.value })} placeholder="Nurse Kavya / Night Charge Nurse" />
            <Input label="S — Situation (Required)" required value={form.sbarSituation} onChange={(e) => setForm({ ...form, sbarSituation: e.target.value })} placeholder="6 ICU/Ward beds handed over; Bed ICU-01 stable on 2L O2..." />
            <Input label="B — Background" value={form.sbarBackground} onChange={(e) => setForm({ ...form, sbarBackground: e.target.value })} placeholder="Post-op day 1 status, IV lines patent..." />
            <Input label="A — Assessment" value={form.sbarAssessment} onChange={(e) => setForm({ ...form, sbarAssessment: e.target.value })} placeholder="No febrile spikes in last 4 hrs..." />
            <Input label="R — Recommendation / Follow-up" value={form.sbarRecommendation} onChange={(e) => setForm({ ...form, sbarRecommendation: e.target.value })} placeholder="Repeat electrolytes at 06:00 AM, check MAR..." />

            <Button type="submit" loading={saving} icon={Clock} className="w-full">Submit Shift Record</Button>
          </form>
        </Card>

        <Card title="Shift & Handover History" className="lg:col-span-7">
          {data.handovers.length === 0 ? (
            <p className="text-xs text-ink-muted">No shift handovers submitted yet.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {data.handovers.map((h) => (
                <div key={h.id} className="rounded-xl border border-surface-border p-3.5 dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold">{h.title}</span>
                    <Badge tone={h.actionType === 'SHIFT_START' ? 'teal' : 'brand'}>{h.actionType}</Badge>
                  </div>
                  <p className="mt-1"><span className="font-semibold">Situation:</span> {h.sbarSituation}</p>
                  {h.sbarRecommendation && <p className="mt-0.5 text-ink-muted"><span className="font-semibold">Recommendation:</span> {h.sbarRecommendation}</p>}
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-ink-muted">
                    <span>Incoming: {h.incomingNurseName}</span>
                    <span>• {h.pendingMedsSummary}</span>
                    <span>• {formatDateTime(h.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function NurseEmergencyAlertsModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ emergencyCases: [], icuAlerts: [], escalations: [] });
  const [escalateTarget, setEscalateTarget] = useState(null);
  const [obsForm, setObsForm] = useState({ observations: '', escalateToDoctor: true, responseStatus: 'DOCTOR_NOTIFIED' });
  const [saving, setSaving] = useState(false);

  const loadEmergencies = useCallback(async () => {
    try {
      const res = await erpService.listNurseEmergencyAlerts();
      setData(res || { emergencyCases: [], icuAlerts: [], escalations: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load emergency alerts.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadEmergencies();
  }, [loadEmergencies]);

  const handleEscalate = async (e) => {
    e.preventDefault();
    if (!escalateTarget) return;
    setSaving(true);
    try {
      await erpService.escalateNurseEmergency(escalateTarget.id, obsForm);
      addToast('Emergency observations logged and escalated to Doctor.', 'success');
      setEscalateTarget(null);
      setObsForm({ observations: '', escalateToDoctor: true, responseStatus: 'DOCTOR_NOTIFIED' });
      loadEmergencies();
    } catch (err) {
      addToast(err.message || 'Failed to escalate alert.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card title="Emergency Cases & Doctor Escalation" subtitle="Record immediate nursing observations and escalate critical changes to attending physicians.">
        {data.emergencyCases.length === 0 ? (
          <p className="text-xs text-ink-muted">No emergency intake cases currently registered.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {data.emergencyCases.map((er) => (
              <div key={er.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div>
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-rose-600" />
                    <span className="font-mono font-bold">{er.caseNo}</span>
                    <Badge tone="rose">{er.triageLevel}</Badge>
                  </div>
                  <p className="mt-1 font-semibold">
                    {er.patient ? `${er.patient.firstName} ${er.patient.lastName} (${er.patient.mrn})` : er.walkInName || 'Unidentified ER Patient'} — {er.chiefComplaint}
                  </p>
                </div>
                <Button size="sm" variant="danger" icon={Send} onClick={() => setEscalateTarget(er)}>
                  Record & Escalate
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="ICU Monitor Alerts">
          {data.icuAlerts.length === 0 ? (
            <p className="text-xs text-ink-muted">No flagged ICU alerts.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.icuAlerts.map((i) => (
                <div key={i.id} className="rounded-lg border border-rose-200 bg-rose-50/40 p-2.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                  <div className="font-bold">{i.admission?.patient?.firstName} {i.admission?.patient?.lastName} ({i.admission?.bed?.bedNumber || 'ICU'})</div>
                  <div>{i.nursingNotes || `SpO2 ${i.spo2 ?? '-'}% · HR ${i.heartRate ?? '-'}`}</div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Escalation Event History">
          {data.escalations.length === 0 ? (
            <p className="text-xs text-ink-muted">No nurse emergency escalations logged yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {data.escalations.map((esc) => (
                <div key={esc.id} className="rounded-lg border border-surface-border p-2.5 dark:border-slate-800">
                  <div className="flex justify-between font-semibold">
                    <span>{esc.caseNo} — {esc.patientName}</span>
                    <Badge tone="brand">{esc.responseStatus || esc.status}</Badge>
                  </div>
                  <p className="mt-1 text-ink-muted">{esc.observations}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal isOpen={Boolean(escalateTarget)} onClose={() => setEscalateTarget(null)} title="Escalate Emergency Case to Physician">
        {escalateTarget && (
          <form onSubmit={handleEscalate} className="space-y-4">
            <Input
              label="Immediate Nursing Observations"
              required
              value={obsForm.observations}
              onChange={(e) => setObsForm({ ...obsForm, observations: e.target.value })}
              placeholder="Sudden SpO2 drop / chest pain escalation / line access secured..."
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Response Status</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={obsForm.responseStatus}
                onChange={(e) => setObsForm({ ...obsForm, responseStatus: e.target.value })}
              >
                <option value="DOCTOR_NOTIFIED">DOCTOR_NOTIFIED</option>
                <option value="ASSESSING">ASSESSING</option>
                <option value="STABILIZING">STABILIZING</option>
                <option value="RESOLVED">RESOLVED</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={obsForm.escalateToDoctor}
                onChange={(e) => setObsForm({ ...obsForm, escalateToDoctor: e.target.checked })}
              />
              Broadcast Urgent Notification to Assigned Doctors
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEscalateTarget(null)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={saving}>Escalate Alert</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function NurseNotificationsModule() {
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    erpService
      .listNurseNotifications()
      .then((list) => setNotifications(list || []))
      .catch((err) => addToast(err.message || 'Unable to load nurse notifications.', 'error'))
      .finally(() => setLoading(false));
  }, [addToast]);

  return (
    <Card title="Nurse Notifications Center" subtitle="Real-time clinical assignments, abnormal vital alerts, medication reminders, and handover updates.">
      {loading ? (
        <p className="text-sm text-ink-muted">Loading notifications...</p>
      ) : notifications.length === 0 ? (
        <p className="text-sm text-ink-muted">No nursing alerts or system notifications right now.</p>
      ) : (
        <div className="space-y-2.5 text-xs">
          {notifications.map((n) => (
            <div key={n.id} className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
              <div className="flex items-start gap-2.5">
                <Bell className="mt-0.5 h-4 w-4 text-tealclinical" />
                <div>
                  <p className="font-bold">{n.title}</p>
                  <p className="text-ink-muted">{n.message}</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge tone={n.severity === 'CRITICAL' ? 'rose' : n.severity === 'WARNING' ? 'amber' : 'brand'}>{n.severity}</Badge>
                <span className="text-[11px] text-ink-muted">{formatDateTime(n.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

const REPORT_TYPES = [
  { id: 'daily-activities', label: 'Daily Nursing Activities' },
  { id: 'patient-care', label: 'Patient Care Plans' },
  { id: 'medication-administration', label: 'Medication Administration (MAR)' },
  { id: 'missed-medication', label: 'Missed / Delayed Medication' },
  { id: 'vital-recordings', label: 'Vital Signs Recordings' },
  { id: 'nursing-tasks', label: 'Nursing Task Completion' },
  { id: 'ward-occupancy', label: 'Ward Occupancy Summary' },
  { id: 'shift-handover', label: 'Shift Handover Audit' },
];

export function NurseReportsModule() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('medication-administration');
  const [from, setFrom] = useState(new Date(Date.now() - 14 * 86400 * 1000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState({ columns: [], rows: [] });
  const [loading, setLoading] = useState(false);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpService.getNurseReport(reportType, { from, to });
      setReport(res || { columns: [], rows: [] });
    } catch (err) {
      addToast(err.message || 'Unable to generate nursing report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to, addToast]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleExport = () => {
    const csvRows = (report.rows || []).map((r) =>
      Object.fromEntries((report.columns || []).map((col, idx) => [col, r[idx] ?? ''])),
    );
    downloadCsv(`micro360-nurse-${reportType}-${to}.csv`, csvRows);
    addToast('Nursing report exported to CSV.', 'success');
  };

  return (
    <Card
      title="Nursing Reports & Operational Export"
      subtitle="Generate date-filtered bedside nursing, MAR, vital monitoring, ward occupancy, and handover audit reports."
      action={
        <Button size="sm" icon={Download} onClick={handleExport} disabled={!report.rows?.length}>
          Export CSV
        </Button>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div className="space-y-1 sm:col-span-2">
          <label className="block text-xs font-medium">Report Category</label>
          <select
            className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.id} value={rt.id}>{rt.label}</option>
            ))}
          </select>
        </div>
        <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>

      {loading ? (
        <p className="text-sm text-ink-muted">Generating nursing report...</p>
      ) : (report.rows || []).length === 0 ? (
        <p className="text-sm text-ink-muted">No records found in selected date window.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                {report.columns.map((col) => (
                  <th key={col} className="py-2 pr-3 font-semibold">{col}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {report.rows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2 pr-3">{String(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
