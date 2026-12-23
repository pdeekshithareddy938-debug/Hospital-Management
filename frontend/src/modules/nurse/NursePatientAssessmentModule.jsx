import { useCallback, useEffect, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, ClipboardCheck, FileText, Search, UserCheck } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatDateOnly, formatDateTime } from '../../utilities/formatters';

const DEFAULT_CHECKLIST = [
  { item: 'Final vital signs recorded within 2 hours of discharge prep', done: false },
  { item: 'IV cannula / dressings removed and site inspected', done: false },
  { item: 'Discharge medications & home-care schedule reviewed with patient/family', done: false },
  { item: 'Follow-up appointment slip & emergency warning signs explained', done: false },
];

export function NursePatientAssessmentModule({ mode = 'patients' }) {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [chartOpen, setChartOpen] = useState(false);
  const [chartLoading, setChartLoading] = useState(false);
  const [selectedChart, setSelectedChart] = useState(null);

  const [assessmentTarget, setAssessmentTarget] = useState(null);
  const [assessmentForm, setAssessmentForm] = useState({
    painScore: 2,
    fallRisk: 'LOW',
    orientedStatus: 'Alert & Oriented x3',
    assessmentSummary: '',
  });
  const [prepTarget, setPrepTarget] = useState(null);
  const [checklist, setChecklist] = useState(DEFAULT_CHECKLIST);
  const [handoverNotes, setHandoverNotes] = useState('');
  const [nursingCleared, setNursingCleared] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [patList, admList] = await Promise.all([
        erpService.listNursePatients(query ? { q: query } : {}),
        mode === 'discharge-support' ? erpService.listNurseAdmissionsSupport() : Promise.resolve([]),
      ]);
      setPatients(patList || []);
      setAdmissions(admList || []);
    } catch (err) {
      addToast(err.message || 'Unable to load assigned patients.', 'error');
    } finally {
      setLoading(false);
    }
  }, [query, mode, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openChart = async (patientId) => {
    setChartOpen(true);
    setChartLoading(true);
    try {
      const chart = await erpService.getNursePatientChart(patientId);
      setSelectedChart(chart);
    } catch (err) {
      addToast(err.message || 'Unable to load patient nursing chart.', 'error');
      setChartOpen(false);
    } finally {
      setChartLoading(false);
    }
  };

  const handleSaveAssessment = async (e) => {
    e.preventDefault();
    if (!assessmentTarget) return;
    setSaving(true);
    try {
      await erpService.recordNurseAdmissionAssessment(assessmentTarget.id, assessmentForm);
      addToast('Initial nursing admission assessment recorded.', 'success');
      setAssessmentTarget(null);
      setAssessmentForm({ painScore: 2, fallRisk: 'LOW', orientedStatus: 'Alert & Oriented x3', assessmentSummary: '' });
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to save nursing assessment.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openPrepModal = (adm) => {
    const existingPrep = Array.isArray(adm.progressNotesJson)
      ? [...adm.progressNotesJson].reverse().find((p) => p?.type === 'NURSING_DISCHARGE_PREP')
      : null;
    setChecklist(existingPrep?.checklist || DEFAULT_CHECKLIST.map((c) => ({ ...c })));
    setHandoverNotes(existingPrep?.handoverNotes || '');
    setNursingCleared(Boolean(existingPrep?.nursingCleared));
    setPrepTarget(adm);
  };

  const handleSaveDischargePrep = async (e) => {
    e.preventDefault();
    if (!prepTarget) return;
    setSaving(true);
    try {
      await erpService.updateNurseDischargePrep(prepTarget.id, {
        checklist,
        nursingCleared,
        handoverNotes,
      });
      addToast(
        nursingCleared
          ? 'Nursing discharge prep marked ready and Doctor notified for clinical approval.'
          : 'Discharge preparation checklist updated.',
        'success',
      );
      setPrepTarget(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to update discharge checklist.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'discharge-support') {
    return (
      <div className="space-y-6">
        <Card
          title="Patient Admission & Discharge Support"
          subtitle="Record initial admission nursing assessments and discharge readiness checklists. Final clinical discharge approval remains with authorized physicians."
        >
          {loading ? (
            <p className="text-sm text-ink-muted">Loading active inpatient admissions...</p>
          ) : admissions.length === 0 ? (
            <p className="text-sm text-ink-muted">No active inpatient admissions requiring nursing support right now.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                    <th className="py-2 pr-3 font-semibold">Admission</th>
                    <th className="py-2 pr-3 font-semibold">Patient</th>
                    <th className="py-2 pr-3 font-semibold">Ward / Bed</th>
                    <th className="py-2 pr-3 font-semibold">Attending Doctor</th>
                    <th className="py-2 pr-3 font-semibold">Allergies</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 font-semibold">Nursing Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                  {admissions.map((adm) => {
                    const lastPrep = Array.isArray(adm.progressNotesJson)
                      ? [...adm.progressNotesJson].reverse().find((n) => n?.type === 'NURSING_DISCHARGE_PREP')
                      : null;
                    return (
                      <tr key={adm.id}>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{adm.admissionNo}</td>
                        <td className="py-2.5 pr-3">
                          <div className="font-semibold">{adm.patient?.firstName} {adm.patient?.lastName}</div>
                          <div className="text-[11px] text-ink-muted">{adm.patient?.mrn}</div>
                        </td>
                        <td className="py-2.5 pr-3">{adm.bed?.ward?.name || 'Ward'} · {adm.bed?.bedNumber || 'Pending'}</td>
                        <td className="py-2.5 pr-3">
                          Dr. {adm.attendingDoctor?.user?.firstName} {adm.attendingDoctor?.user?.lastName}
                        </td>
                        <td className="py-2.5 pr-3 text-rose-600">{adm.patient?.allergies || 'None listed'}</td>
                        <td className="py-2.5 pr-3">
                          <div className="flex flex-col gap-1">
                            <Badge tone="teal">{adm.status}</Badge>
                            {lastPrep?.nursingCleared && <Badge tone="brand">Nurse Prep Ready</Badge>}
                          </div>
                        </td>
                        <td className="py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            <Button size="sm" variant="outline" onClick={() => setAssessmentTarget(adm)}>
                              Initial Assessment
                            </Button>
                            <Button size="sm" onClick={() => openPrepModal(adm)}>
                              Discharge Prep
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Modal isOpen={Boolean(assessmentTarget)} onClose={() => setAssessmentTarget(null)} title="Initial Nursing Admission Assessment">
          {assessmentTarget && (
            <form onSubmit={handleSaveAssessment} className="space-y-4">
              <div className="rounded-lg bg-surface-section px-3 py-2 text-xs dark:bg-slate-800">
                <span className="font-semibold">{assessmentTarget.patient?.firstName} {assessmentTarget.patient?.lastName}</span> ({assessmentTarget.admissionNo})
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  label="Pain Score (0-10)"
                  type="number"
                  min={0}
                  max={10}
                  value={assessmentForm.painScore}
                  onChange={(e) => setAssessmentForm({ ...assessmentForm, painScore: Number(e.target.value) })}
                />
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium">Fall Risk</label>
                  <select
                    className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                    value={assessmentForm.fallRisk}
                    onChange={(e) => setAssessmentForm({ ...assessmentForm, fallRisk: e.target.value })}
                  >
                    <option value="LOW">LOW</option>
                    <option value="MODERATE">MODERATE</option>
                    <option value="HIGH">HIGH</option>
                  </select>
                </div>
                <Input
                  label="Neurological Orientation"
                  value={assessmentForm.orientedStatus}
                  onChange={(e) => setAssessmentForm({ ...assessmentForm, orientedStatus: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium">Initial Admission Observations</label>
                <textarea
                  required
                  rows={3}
                  className="w-full rounded-lg border border-surface-border bg-white p-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                  placeholder="Skin integrity, IV access check, baseline comfort, allergies verified..."
                  value={assessmentForm.assessmentSummary}
                  onChange={(e) => setAssessmentForm({ ...assessmentForm, assessmentSummary: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setAssessmentTarget(null)}>Cancel</Button>
                <Button type="submit" loading={saving}>Save Assessment</Button>
              </div>
            </form>
          )}
        </Modal>

        <Modal isOpen={Boolean(prepTarget)} onClose={() => setPrepTarget(null)} title="Nursing Discharge Preparation Checklist">
          {prepTarget && (
            <form onSubmit={handleSaveDischargePrep} className="space-y-4">
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300">
                Clinical discharge sign-off requires Doctor approval. Nurses prepare bedside clearance and family instructions.
              </div>
              <div className="space-y-2">
                {checklist.map((entry, idx) => (
                  <label key={entry.item} className="flex items-start gap-2 rounded-lg border border-surface-border p-2.5 text-xs dark:border-slate-800">
                    <input
                      type="checkbox"
                      checked={entry.done}
                      onChange={(e) => {
                        const next = checklist.map((item, i) => (i === idx ? { ...item, done: e.target.checked } : item));
                        setChecklist(next);
                      }}
                    />
                    <span>{entry.item}</span>
                  </label>
                ))}
              </div>
              <label className="flex items-center gap-2 text-xs font-semibold text-tealclinical">
                <input type="checkbox" checked={nursingCleared} onChange={(e) => setNursingCleared(e.target.checked)} />
                Mark Nursing Discharge Preparation Completed & Notify Doctor
              </label>
              <Input
                label="Nursing Handover / Family Teaching Notes"
                value={handoverNotes}
                onChange={(e) => setHandoverNotes(e.target.value)}
                placeholder="Wound dressing kit provided, return precautions reviewed..."
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPrepTarget(null)}>Cancel</Button>
                <Button type="submit" loading={saving}>Update Discharge Prep</Button>
              </div>
            </form>
          )}
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title="Assigned Patients & Bedside Profiles"
        subtitle="Scoped strictly to assigned inpatient and emergency care patients. Search by MRN, Patient Name, or Admission Number."
        action={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search MRN or patient name..."
                className="h-9 w-64 rounded-lg border border-surface-border bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
            <Button size="sm" variant="outline" onClick={loadData}>Refresh</Button>
          </div>
        }
      >
        {loading ? (
          <p className="text-sm text-ink-muted">Loading assigned patients...</p>
        ) : patients.length === 0 ? (
          <p className="text-sm text-ink-muted">No matching assigned patients found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-3 font-semibold">Patient / MRN</th>
                  <th className="py-2 pr-3 font-semibold">Ward / Bed</th>
                  <th className="py-2 pr-3 font-semibold">Attending Doctor</th>
                  <th className="py-2 pr-3 font-semibold">Allergies</th>
                  <th className="py-2 pr-3 font-semibold">Latest Vitals</th>
                  <th className="py-2 pr-3 font-semibold">Orders / Rx</th>
                  <th className="py-2 font-semibold">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {patients.map((p) => (
                  <tr key={p.admissionId}>
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-ink-heading dark:text-white">{p.patientName}</div>
                      <div className="font-mono text-[11px] text-ink-muted">{p.mrn} • {p.admissionNo}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div>{p.wardName}</div>
                      <div className="text-[11px] text-ink-muted">Bed {p.bedNumber} {p.roomNumber ? `• Room ${p.roomNumber}` : ''}</div>
                    </td>
                    <td className="py-2.5 pr-3">{p.attendingDoctor}</td>
                    <td className="py-2.5 pr-3">
                      <span className={p.allergies && p.allergies !== 'No known allergies recorded' ? 'font-semibold text-rose-600' : 'text-ink-muted'}>
                        {p.allergies}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {p.latestVital ? (
                        <div className="space-y-0.5">
                          <div>
                            BP {p.latestVital.bpSystolic || '-'}/{p.latestVital.bpDiastolic || '-'} · HR {p.latestVital.heartRate || '-'} · SpO2 {p.latestVital.spo2 || '-'}%
                          </div>
                          {p.vitalAlert?.isAbnormal ? (
                            <Badge tone="rose">Attention Required</Badge>
                          ) : (
                            <Badge tone="teal">Within Limits</Badge>
                          )}
                        </div>
                      ) : (
                        <Badge tone="amber">Vitals Pending</Badge>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <div>{p.activePrescriptionsCount} Rx • {p.activeInstructionsCount} Orders</div>
                    </td>
                    <td className="py-2.5">
                      <Button size="sm" variant="outline" icon={FileText} onClick={() => openChart(p.patientId)}>
                        Nursing Chart
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={chartOpen} onClose={() => setChartOpen(false)} title="Patient Nursing Chart & Orders">
        {chartLoading || !selectedChart ? (
          <p className="text-sm text-ink-muted">Loading complete inpatient nursing chart...</p>
        ) : (
          <div className="space-y-5 text-xs">
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-surface-section p-4 dark:bg-slate-800/70 sm:grid-cols-3">
              <div>
                <p className="text-[11px] uppercase text-ink-muted">Patient</p>
                <p className="text-sm font-bold">{selectedChart.firstName} {selectedChart.lastName}</p>
                <p className="font-mono">{selectedChart.mrn} • {selectedChart.gender} • {selectedChart.bloodGroup || 'Unknown Blood Group'}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-ink-muted">Current Ward / Bed</p>
                <p className="font-semibold">
                  {selectedChart.admissions?.[0]?.bed?.ward?.name || 'Ward'} · Bed {selectedChart.admissions?.[0]?.bed?.bedNumber || 'Pending'}
                </p>
                <p className="text-ink-muted">Admitted: {formatDateOnly(selectedChart.admissions?.[0]?.admittedAt)}</p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-ink-muted">Allergies & Warnings</p>
                <p className="font-semibold text-rose-600">{selectedChart.allergies || 'No known drug/food allergies documented'}</p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <h4 className="mb-2 flex items-center gap-1.5 font-bold"><UserCheck className="h-4 w-4 text-tealclinical" /> Diagnosis & Treatment Plans</h4>
                {(selectedChart.diagnoses || []).map((d) => (
                  <div key={d.id} className="mb-2 rounded-lg bg-surface-section p-2 dark:bg-slate-800">
                    <div className="font-semibold">{d.description} {d.icdCode ? `(${d.icdCode})` : ''}</div>
                    <div className="text-[11px] text-ink-muted">{d.isPrimary ? 'Primary Diagnosis' : 'Secondary Diagnosis'} · {d.diagnosedBy || 'Clinician'}</div>
                  </div>
                ))}
                {(selectedChart.treatmentPlans || []).map((tp) => (
                  <div key={tp.id} className="mb-2 rounded-lg border border-surface-border p-2 dark:border-slate-700">
                    <div className="font-semibold">{tp.title}</div>
                    <p className="text-ink-body dark:text-slate-300">{tp.instructions}</p>
                    <p className="mt-1 text-[11px] text-ink-muted">Dr. {tp.doctor?.user?.firstName} {tp.doctor?.user?.lastName}</p>
                  </div>
                ))}
                {!selectedChart.diagnoses?.length && !selectedChart.treatmentPlans?.length && <p className="text-ink-muted">No diagnosis/instructions recorded.</p>}
              </div>

              <div className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <h4 className="mb-2 flex items-center gap-1.5 font-bold"><ClipboardCheck className="h-4 w-4 text-brand" /> Current Prescriptions & MAR</h4>
                {(selectedChart.prescriptions || []).map((rx) => (
                  <div key={rx.id} className="mb-2 rounded-lg bg-surface-section p-2 dark:bg-slate-800">
                    <div className="flex justify-between font-semibold">
                      <span>{rx.rxNumber}</span>
                      <Badge tone="brand">{rx.status}</Badge>
                    </div>
                    {(rx.items || []).map((item) => (
                      <div key={item.id} className="mt-1 text-[11px]">
                        • {item.medicineName} — {item.dosage} ({item.frequency})
                      </div>
                    ))}
                  </div>
                ))}
                <h5 className="mt-3 font-semibold text-ink-muted">Recent MAR Entries</h5>
                {(selectedChart.administrations || []).slice(0, 4).map((adm) => (
                  <div key={adm.id} className="mt-1 flex justify-between border-b border-surface-border py-1 dark:border-slate-800">
                    <span>{adm.medicineName} ({adm.doseGiven})</span>
                    <Badge tone={adm.status === 'ADMINISTERED' ? 'teal' : 'amber'}>{adm.status}</Badge>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <h4 className="mb-2 flex items-center gap-1.5 font-bold"><Activity className="h-4 w-4 text-tealclinical" /> Recent Vital Readings</h4>
                {(selectedChart.vitalSigns || []).slice(0, 5).map((v) => (
                  <div key={v.id} className="mb-1.5 flex items-center justify-between rounded-lg bg-surface-section px-2.5 py-1.5 dark:bg-slate-800">
                    <span>
                      BP {v.bpSystolic || '-'}/{v.bpDiastolic || '-'} · HR {v.heartRate || '-'} · Temp {v.temperature || '-'}°C · SpO2 {v.spo2 || '-'}%
                    </span>
                    <span className="text-[11px] text-ink-muted">{formatDateTime(v.recordedAt)}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <h4 className="mb-2 flex items-center gap-1.5 font-bold"><AlertCircle className="h-4 w-4 text-amber-600" /> Nursing Notes</h4>
                {(selectedChart.clinicalNotes || []).slice(0, 5).map((n) => (
                  <div key={n.id} className="mb-1.5 rounded-lg bg-surface-section p-2 dark:bg-slate-800">
                    <div className="flex justify-between text-[11px] text-ink-muted">
                      <span>{n.authorName}</span>
                      <span>{formatDateTime(n.createdAt)}</span>
                    </div>
                    <p className="mt-0.5">{n.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
