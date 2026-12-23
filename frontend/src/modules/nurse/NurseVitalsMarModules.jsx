import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, HeartPulse, ShieldAlert, Syringe } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatDateTime } from '../../utilities/formatters';

export function NurseVitalsModule() {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [vitalsData, setVitalsData] = useState({ vitals: [], limits: {}, auditHistory: [] });
  const [saving, setSaving] = useState(false);
  const [lastAlerts, setLastAlerts] = useState([]);
  const [form, setForm] = useState({
    bpSystolic: 120,
    bpDiastolic: 80,
    heartRate: 76,
    temperature: 36.8,
    respiratoryRate: 16,
    spo2: 98,
    heightCm: 168,
    weightKg: 66,
    bloodGlucose: 108,
    notes: '',
  });

  const loadPatients = useCallback(async () => {
    try {
      const list = await erpService.listNursePatients();
      setPatients(list || []);
      if (!selectedPatientId && list?.length) {
        setSelectedPatientId(list[0].patientId);
      }
    } catch (err) {
      addToast(err.message || 'Unable to load patients for vitals monitoring.', 'error');
    }
  }, [selectedPatientId, addToast]);

  const loadPatientVitals = useCallback(async (pid) => {
    if (!pid) return;
    try {
      const data = await erpService.getNursePatientVitals(pid);
      setVitalsData(data);
    } catch (err) {
      addToast(err.message || 'Unable to load patient vital signs.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  useEffect(() => {
    if (selectedPatientId) {
      loadPatientVitals(selectedPatientId);
    }
  }, [selectedPatientId, loadPatientVitals]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!selectedPatientId) return;
    setSaving(true);
    try {
      const selectedPat = patients.find((p) => p.patientId === selectedPatientId);
      const res = await erpService.recordNurseVitals({
        ...form,
        patientId: selectedPatientId,
        admissionId: selectedPat?.admissionId || null,
      });
      setLastAlerts(res.data?.evaluation?.alerts || []);
      addToast(res.message || 'Vitals recorded cleanly.', res.data?.evaluation?.isAbnormal ? 'warning' : 'success');
      await loadPatientVitals(selectedPatientId);
    } catch (err) {
      addToast(err.message || 'Failed to record vitals.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const chartData = [...(vitalsData.vitals || [])]
    .reverse()
    .map((v) => ({
      time: new Date(v.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      HR: v.heartRate,
      SpO2: v.spo2,
      SysBP: v.bpSystolic,
    }));

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs text-blue-900 dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-200">
        Vital threshold alerts are advisory indicators based on configured hospital parameters and automatically alert attending physicians. Clinical interpretation remains exclusively with authorized clinicians.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Record Patient Vital Signs" className="lg:col-span-5">
          <form onSubmit={handleSave} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium">Assigned Patient</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
              >
                {patients.map((p) => (
                  <option key={p.admissionId} value={p.patientId}>
                    {p.patientName} ({p.mrn}) · {p.wardName} / {p.bedNumber}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Input label="Systolic BP (mmHg)" type="number" value={form.bpSystolic} onChange={(e) => setForm({ ...form, bpSystolic: e.target.value })} />
              <Input label="Diastolic BP (mmHg)" type="number" value={form.bpDiastolic} onChange={(e) => setForm({ ...form, bpDiastolic: e.target.value })} />
              <Input label="Pulse Rate (bpm)" type="number" value={form.heartRate} onChange={(e) => setForm({ ...form, heartRate: e.target.value })} />
              <Input label="Temperature (°C)" type="number" step="0.1" value={form.temperature} onChange={(e) => setForm({ ...form, temperature: e.target.value })} />
              <Input label="Respiratory Rate (/min)" type="number" value={form.respiratoryRate} onChange={(e) => setForm({ ...form, respiratoryRate: e.target.value })} />
              <Input label="SpO2 (%)" type="number" value={form.spo2} onChange={(e) => setForm({ ...form, spo2: e.target.value })} />
              <Input label="Height (cm)" type="number" step="0.5" value={form.heightCm} onChange={(e) => setForm({ ...form, heightCm: e.target.value })} />
              <Input label="Weight (kg)" type="number" step="0.1" value={form.weightKg} onChange={(e) => setForm({ ...form, weightKg: e.target.value })} />
              <Input label="Blood Glucose (mg/dL)" type="number" value={form.bloodGlucose} onChange={(e) => setForm({ ...form, bloodGlucose: e.target.value })} />
            </div>

            <Input
              label="Nursing Observations"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Patient resting comfortably, post-analgesia check..."
            />

            {lastAlerts.length > 0 && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                <p className="font-semibold">Doctor Notified — Out-of-Range Readings:</p>
                <ul className="mt-1 list-disc pl-4">
                  {lastAlerts.map((a) => (
                    <li key={a.metric}>{a.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <Button type="submit" loading={saving} icon={HeartPulse} className="w-full">
              Save Vital Signs
            </Button>
          </form>
        </Card>

        <Card title="Vital Trend Analytics" subtitle="Heart Rate, SpO2 & Systolic BP trend across recorded intervals" className="lg:col-span-7">
          {chartData.length === 0 ? (
            <p className="text-xs text-ink-muted">No historical vitals recorded yet for the selected patient.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="time" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="SysBP" stroke="#0F766E" strokeWidth={2} name="Systolic BP" />
                  <Line type="monotone" dataKey="HR" stroke="#2563EB" strokeWidth={2} name="Pulse Rate" />
                  <Line type="monotone" dataKey="SpO2" stroke="#16A34A" strokeWidth={2} name="SpO2 %" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-5 overflow-x-auto">
            <h4 className="mb-2 text-xs font-bold">Recorded History & Audit Trail</h4>
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-2">Time</th>
                  <th className="py-2 pr-2">BP</th>
                  <th className="py-2 pr-2">HR</th>
                  <th className="py-2 pr-2">Temp</th>
                  <th className="py-2 pr-2">SpO2</th>
                  <th className="py-2 pr-2">Glucose</th>
                  <th className="py-2 pr-2">Status</th>
                  <th className="py-2">Recorded By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {(vitalsData.vitals || []).map((v) => (
                  <tr key={v.id} className={v.evaluation?.isAbnormal ? 'bg-rose-50/40 dark:bg-rose-950/10' : ''}>
                    <td className="py-2 pr-2">{formatDateTime(v.recordedAt)}</td>
                    <td className="py-2 pr-2">{v.bpSystolic || '-'}/{v.bpDiastolic || '-'}</td>
                    <td className="py-2 pr-2">{v.heartRate || '-'}</td>
                    <td className="py-2 pr-2">{v.temperature || '-'}°C</td>
                    <td className="py-2 pr-2">{v.spo2 || '-'}%</td>
                    <td className="py-2 pr-2">{v.bloodGlucose || '-'}</td>
                    <td className="py-2 pr-2">
                      {v.evaluation?.isAbnormal ? (
                        <Badge tone="rose">{v.evaluation.alerts.length} Alert(s)</Badge>
                      ) : (
                        <Badge tone="teal">Normal</Badge>
                      )}
                    </td>
                    <td className="py-2">{v.recordedBy}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

export function NurseMedicationAdminModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ schedule: [], history: [] });
  const [loading, setLoading] = useState(true);
  const [modalItem, setModalItem] = useState(null);
  const [correctionItem, setCorrectionItem] = useState(null);
  const [saving, setSaving] = useState(false);
  const [adminForm, setAdminForm] = useState({
    doseGiven: '',
    route: 'ORAL',
    status: 'ADMINISTERED',
    reason: '',
    notes: '',
  });

  const loadMar = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpService.listNurseMedications();
      setData(res || { schedule: [], history: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load Medication Administration Record.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadMar();
  }, [loadMar]);

  const openAdminModal = (item, status = 'ADMINISTERED') => {
    setCorrectionItem(null);
    setModalItem(item);
    setAdminForm({
      doseGiven: item.dosage || '1 Dose',
      route: 'ORAL',
      status,
      reason: '',
      notes: '',
    });
  };

  const openCorrectionModal = (hist) => {
    setModalItem({
      admissionId: hist.admissionId,
      patientId: hist.patientId,
      patientName: `${hist.patient?.firstName || ''} ${hist.patient?.lastName || ''}`,
      mrn: hist.patient?.mrn,
      medicineName: hist.medicineName,
      prescriptionItemId: hist.prescriptionItemId,
    });
    setCorrectionItem(hist);
    setAdminForm({
      doseGiven: hist.doseGiven,
      route: hist.route || 'ORAL',
      status: hist.status,
      reason: 'Auditable MAR correction',
      notes: '',
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!modalItem) return;
    setSaving(true);
    try {
      const res = await erpService.administerNurseMedication({
        admissionId: modalItem.admissionId,
        patientId: modalItem.patientId,
        prescriptionItemId: modalItem.prescriptionItemId || null,
        medicineName: modalItem.medicineName,
        doseGiven: adminForm.doseGiven,
        route: adminForm.route,
        status: adminForm.status,
        reason: adminForm.reason || null,
        notes: adminForm.notes || null,
        correctionOfId: correctionItem?.id || null,
      });
      addToast(res.message || 'Medication administration logged.', 'success');
      setModalItem(null);
      setCorrectionItem(null);
      loadMar();
    } catch (err) {
      addToast(err.message || 'Unable to log medication administration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
        Authorized Doctor Prescriptions are read-only in Nursing MAR. Duplicate dosing of the same medicine within 30 minutes is blocked automatically; use Auditable Correction when adjusting prior entries.
      </div>

      <Card title="Prescribed Medication Schedule (MAR)" subtitle="Verify patient MRN, medicine, and ordered dose before bedside administration.">
        {loading ? (
          <p className="text-sm text-ink-muted">Loading medication orders...</p>
        ) : data.schedule.length === 0 ? (
          <p className="text-sm text-ink-muted">No active inpatient medication prescriptions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">Patient</th>
                  <th className="py-2 pr-3 font-semibold">Ward / Bed</th>
                  <th className="py-2 pr-3 font-semibold">Medicine (Rx)</th>
                  <th className="py-2 pr-3 font-semibold">Ordered Dose & Freq</th>
                  <th className="py-2 pr-3 font-semibold">Prescribed By</th>
                  <th className="py-2 pr-3 font-semibold">Last MAR</th>
                  <th className="py-2 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {data.schedule.map((item) => (
                  <tr key={item.scheduleKey}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{item.patientName}</div>
                      <div className="font-mono text-[11px] text-ink-muted">{item.mrn} • {item.admissionNo}</div>
                    </td>
                    <td className="py-2.5 pr-3">{item.wardBed}</td>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold">{item.medicineName}</div>
                      <div className="text-[11px] text-ink-muted">{item.rxNumber}</div>
                    </td>
                    <td className="py-2.5 pr-3">{item.dosage} • {item.frequency}</td>
                    <td className="py-2.5 pr-3">{item.prescribedBy}</td>
                    <td className="py-2.5 pr-3">
                      {item.lastAdministration ? (
                        <div>
                          <Badge tone={item.lastAdministration.status === 'ADMINISTERED' ? 'teal' : 'amber'}>
                            {item.lastAdministration.status}
                          </Badge>
                          <div className="mt-0.5 text-[10px] text-ink-muted">
                            {formatDateTime(item.lastAdministration.administeredAt)}
                          </div>
                        </div>
                      ) : (
                        <Badge tone="neutral">Due</Badge>
                      )}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" icon={Syringe} onClick={() => openAdminModal(item, 'ADMINISTERED')}>
                          Administer
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => openAdminModal(item, 'MISSED')}>
                          Missed / Delayed
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Medication Administration Audit Log" subtitle="Recent MAR administrations, non-administration reasons, and auditable corrections.">
        {data.history.length === 0 ? (
          <p className="text-xs text-ink-muted">No medication administration records logged yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-3">Time</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Medicine & Dose</th>
                  <th className="py-2 pr-3">Route</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Nurse</th>
                  <th className="py-2 pr-3">Notes / Reason</th>
                  <th className="py-2">Correction</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {data.history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3">{formatDateTime(h.administeredAt)}</td>
                    <td className="py-2 pr-3">{h.patient?.firstName} {h.patient?.lastName} ({h.patient?.mrn})</td>
                    <td className="py-2 pr-3 font-semibold">{h.medicineName} — {h.doseGiven}</td>
                    <td className="py-2 pr-3">{h.route}</td>
                    <td className="py-2 pr-3">
                      <Badge tone={h.status === 'ADMINISTERED' ? 'teal' : 'amber'}>{h.status}</Badge>
                    </td>
                    <td className="py-2 pr-3">{h.administeredBy}</td>
                    <td className="py-2 pr-3 text-ink-muted">{h.notes || '-'}</td>
                    <td className="py-2">
                      <Button size="sm" variant="ghost" onClick={() => openCorrectionModal(h)}>
                        Log Correction
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(modalItem)}
        onClose={() => {
          setModalItem(null);
          setCorrectionItem(null);
        }}
        title={correctionItem ? 'Auditable Medication Correction' : 'Verify & Record Medication Administration'}
      >
        {modalItem && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="rounded-lg bg-surface-section p-3 text-xs dark:bg-slate-800">
              <div className="font-bold">{modalItem.patientName} ({modalItem.mrn})</div>
              <div className="text-ink-muted">Authorized Medicine: <span className="font-semibold text-ink-heading dark:text-white">{modalItem.medicineName}</span></div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input label="Dose Given" required value={adminForm.doseGiven} onChange={(e) => setAdminForm({ ...adminForm, doseGiven: e.target.value })} />
              <div className="space-y-1.5">
                <label className="block text-xs font-medium">Route</label>
                <select
                  className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                  value={adminForm.route}
                  onChange={(e) => setAdminForm({ ...adminForm, route: e.target.value })}
                >
                  <option value="ORAL">ORAL</option>
                  <option value="IV">IV</option>
                  <option value="IM">IM</option>
                  <option value="SC">SC</option>
                  <option value="TOPICAL">TOPICAL</option>
                  <option value="INHALATION">INHALATION</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium">MAR Status</label>
                <select
                  className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                  value={adminForm.status}
                  onChange={(e) => setAdminForm({ ...adminForm, status: e.target.value })}
                >
                  <option value="ADMINISTERED">ADMINISTERED</option>
                  <option value="MISSED">MISSED</option>
                  <option value="DELAYED">DELAYED</option>
                  <option value="HELD">HELD</option>
                </select>
              </div>
            </div>

            {(['MISSED', 'DELAYED', 'HELD'].includes(adminForm.status) || correctionItem) && (
              <Input
                label="Clinical Reason (Required)"
                required
                value={adminForm.reason}
                onChange={(e) => setAdminForm({ ...adminForm, reason: e.target.value })}
                placeholder="Patient NPO / Refused / IV site re-insertion / Correction..."
              />
            )}

            <Input
              label="Nursing Observations"
              value={adminForm.notes}
              onChange={(e) => setAdminForm({ ...adminForm, notes: e.target.value })}
              placeholder="Tolerated well without adverse reaction..."
            />

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setModalItem(null)}>Cancel</Button>
              <Button type="submit" loading={saving} icon={CheckCircle2}>
                Confirm MAR Entry
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
