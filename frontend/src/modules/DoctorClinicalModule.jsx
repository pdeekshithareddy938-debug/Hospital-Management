import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, FileText, Pill, Plus, ShieldAlert, Stethoscope } from 'lucide-react';
import { erpService } from '../services/erpService';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { formatDateTime } from '../utilities/formatters';

export function DoctorClinicalModule({ mode = 'prescriptions' }) {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [prescriptions, setPrescriptions] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [recordsData, setRecordsData] = useState({
    medicalRecords: [],
    diagnoses: [],
    treatmentPlans: [],
    allergies: [],
    opdVisits: [],
    admissions: [],
  });
  const [loading, setLoading] = useState(true);

  const [openRx, setOpenRx] = useState(false);
  const [rxForm, setRxForm] = useState({
    patientId: '',
    medicineId: '',
    medicineName: '',
    dosage: '500mg',
    frequency: '1-0-1 After Food',
    durationDays: 5,
    quantity: 10,
    instructions: '',
    notes: '',
  });

  const [openRecord, setOpenRecord] = useState(false);
  const [recForm, setRecForm] = useState({
    patientId: '',
    entryType: mode === 'diagnosis' ? 'DIAGNOSIS' : 'RECORD',
    title: '',
    summary: '',
    icdCode: '',
    goals: '',
    allergen: '',
    reaction: '',
    severity: 'MODERATE',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pats, rxList, meds, recData] = await Promise.all([
        erpService.listPatients(),
        erpService.listClinicalPrescriptions(selectedPatientId),
        erpService.listPharmacyMedicines().catch(() => []),
        erpService.listClinicalMedicalRecords(selectedPatientId),
      ]);
      setPatients(pats || []);
      setPrescriptions(rxList || []);
      setMedicines(meds || []);
      setRecordsData(
        recData || { medicalRecords: [], diagnoses: [], treatmentPlans: [], allergies: [], opdVisits: [], admissions: [] },
      );
      if (pats?.length) {
        setRxForm((f) => ({ ...f, patientId: f.patientId || selectedPatientId || pats[0].id }));
        setRecForm((f) => ({ ...f, patientId: f.patientId || selectedPatientId || pats[0].id }));
      }
      if (meds?.length) {
        setRxForm((f) => ({
          ...f,
          medicineId: f.medicineId || meds[0].id,
          medicineName: f.medicineName || meds[0].brandName,
        }));
      }
    } catch (err) {
      addToast({ title: 'Clinical Load Error', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [selectedPatientId, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateRx = async (e) => {
    e.preventDefault();
    try {
      await erpService.createClinicalPrescription({
        patientId: rxForm.patientId,
        notes: rxForm.notes || null,
        items: [
          {
            medicineId: rxForm.medicineId || null,
            medicineName: rxForm.medicineName,
            dosage: rxForm.dosage,
            frequency: rxForm.frequency,
            durationDays: Number(rxForm.durationDays || 5),
            quantity: Number(rxForm.quantity || 10),
            instructions: rxForm.instructions || null,
          },
        ],
      });
      addToast({ title: 'E-Prescription Issued', message: 'Sent directly to Hospital Pharmacy queue.', tone: 'success' });
      setOpenRx(false);
      loadAll();
    } catch (err) {
      addToast({ title: 'Prescription Error', message: err.message, tone: 'error' });
    }
  };

  const handleCreateEntry = async (e) => {
    e.preventDefault();
    try {
      await erpService.createClinicalRecordEntry(recForm);
      addToast({ title: 'Clinical Entry Saved', message: 'Persisted to PostgreSQL EHR.', tone: 'success' });
      setOpenRecord(false);
      setRecForm((f) => ({ ...f, title: '', summary: '', icdCode: '', goals: '', allergen: '', reaction: '' }));
      loadAll();
    } catch (err) {
      addToast({ title: 'Save Error', message: err.message, tone: 'error' });
    }
  };

  const headingMap = {
    prescriptions: {
      title: 'Electronic Prescriptions (CPOE)',
      subtitle: 'Issue PostgreSQL-backed E-Prescriptions linked directly to Pharmacy dispensing and Nurse MAR.',
    },
    diagnosis: {
      title: 'Diagnosis & Clinical Care Plans',
      subtitle: 'Record ICD-coded primary diagnoses, treatment pathways, and structured clinical care plans.',
    },
    'medical-records': {
      title: 'Longitudinal Medical Records & Allergies',
      subtitle: 'Unified patient chart covering OPD consultations, diagnoses, treatment plans, allergies, and IPD admissions.',
    },
  };
  const header = headingMap[mode] || headingMap.prescriptions;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{header.title}</h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">{header.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={selectedPatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
            className="h-9 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Hospital Patients</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.mrn} — {p.firstName} {p.lastName}
              </option>
            ))}
          </select>
          {mode === 'prescriptions' ? (
            <Button icon={Pill} onClick={() => setOpenRx(true)}>
              Issue E-Prescription
            </Button>
          ) : (
            <Button icon={Plus} onClick={() => setOpenRecord(true)}>
              Add Clinical Entry
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <Card>
          <p className="py-6 text-center text-xs text-[#626A73]">Loading PostgreSQL clinical data...</p>
        </Card>
      ) : mode === 'prescriptions' ? (
        <Card title="Issued Prescriptions & Pharmacy Sync">
          {prescriptions.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#626A73]">No prescriptions issued yet for this filter.</p>
          ) : (
            <div className="space-y-3">
              {prescriptions.map((rx) => (
                <div key={rx.id} className="rounded-xl border border-[#E8EAED] p-3.5 text-xs dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        {rx.rxNumber} — {rx.patient?.firstName} {rx.patient?.lastName} ({rx.patient?.mrn})
                      </p>
                      <p className="text-[#626A73]">
                        Prescriber: Dr. {rx.prescriber?.user?.firstName} {rx.prescriber?.user?.lastName} • {formatDateTime(rx.createdAt)}
                      </p>
                    </div>
                    <Badge tone={rx.status === 'DISPENSED' ? 'teal' : 'amber'}>{rx.status}</Badge>
                  </div>
                  <div className="mt-2 space-y-1">
                    {(rx.items || []).map((it) => (
                      <div key={it.id} className="rounded-lg bg-[#F7F8FA] px-2.5 py-1.5 dark:bg-slate-800/50">
                        <span className="font-medium">{it.medicineName}</span> • {it.dosage} • {it.frequency} • {it.durationDays} days • Qty: {it.quantity}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title="Diagnoses (ICD & Clinical)" subtitle={`${recordsData.diagnoses?.length || 0} recorded`}>
            {(recordsData.diagnoses || []).length === 0 ? (
              <p className="text-xs text-[#626A73]">No formal diagnosis entries recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {recordsData.diagnoses.map((d) => (
                  <div key={d.id} className="rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{d.description}</span>
                      <Badge tone={d.isPrimary ? 'brand' : 'neutral'}>{d.icdCode || (d.isPrimary ? 'Primary' : 'Secondary')}</Badge>
                    </div>
                    <p className="mt-1 text-[#626A73]">
                      {d.patient?.firstName} {d.patient?.lastName} ({d.patient?.mrn}) • By {d.diagnosedBy} • {formatDateTime(d.diagnosedAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Active Treatment Plans" subtitle={`${recordsData.treatmentPlans?.length || 0} plans`}>
            {(recordsData.treatmentPlans || []).length === 0 ? (
              <p className="text-xs text-[#626A73]">No active treatment plans recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {recordsData.treatmentPlans.map((tp) => (
                  <div key={tp.id} className="rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{tp.title}</span>
                      <Badge tone="teal">{tp.status}</Badge>
                    </div>
                    <p className="mt-1 text-[#626A73]">{tp.instructions}</p>
                    <p className="mt-1 text-[11px] text-[#626A73]">
                      {tp.patient?.firstName} {tp.patient?.lastName} • Dr. {tp.doctor?.user?.firstName} {tp.doctor?.user?.lastName}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Allergies & Clinical Alerts" subtitle={`${recordsData.allergies?.length || 0} documented`}>
            {(recordsData.allergies || []).length === 0 ? (
              <p className="text-xs text-[#626A73]">No allergy alerts logged in normalized Allergy registry.</p>
            ) : (
              <div className="space-y-2">
                {recordsData.allergies.map((al) => (
                  <div key={al.id} className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-xs dark:border-rose-900/40 dark:bg-rose-950/20">
                    <div>
                      <p className="flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-300">
                        <ShieldAlert className="h-3.5 w-3.5" /> {al.allergen}
                      </p>
                      <p className="text-[#626A73]">
                        {al.patient?.firstName} {al.patient?.lastName} ({al.patient?.mrn}) • Reaction: {al.reaction || 'Not specified'}
                      </p>
                    </div>
                    <Badge tone="rose">{al.severity}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card title="Medical Records & Consultation Summaries" subtitle={`${recordsData.medicalRecords?.length || 0} archived`}>
            {(recordsData.medicalRecords || []).length === 0 ? (
              <p className="text-xs text-[#626A73]">No archived consultation summaries yet.</p>
            ) : (
              <div className="space-y-2">
                {recordsData.medicalRecords.map((mr) => (
                  <div key={mr.id} className="rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <FileText className="h-3.5 w-3.5 text-[#0F766E]" /> {mr.title}
                      </span>
                      <Badge tone="brand">{mr.recordType}</Badge>
                    </div>
                    <p className="mt-1 text-[#626A73]">{mr.summary}</p>
                    <p className="mt-1 text-[11px] text-[#626A73]">
                      {mr.patient?.firstName} {mr.patient?.lastName} • By {mr.recordedBy} • {formatDateTime(mr.recordedAt)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      <Modal isOpen={openRx} onClose={() => setOpenRx(false)} title="Issue Electronic Prescription">
        <form onSubmit={handleCreateRx} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Patient</label>
            <select
              className="h-9 w-full rounded-lg border border-[#E8EAED] px-3 dark:border-slate-700 dark:bg-[#0B1320]"
              value={rxForm.patientId}
              onChange={(e) => setRxForm({ ...rxForm, patientId: e.target.value })}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Pharmacy Catalogue Medicine</label>
            <select
              className="h-9 w-full rounded-lg border border-[#E8EAED] px-3 dark:border-slate-700 dark:bg-[#0B1320]"
              value={rxForm.medicineId}
              onChange={(e) => {
                const m = medicines.find((x) => x.id === e.target.value);
                setRxForm({ ...rxForm, medicineId: e.target.value, medicineName: m?.brandName || rxForm.medicineName });
              }}
            >
              <option value="">Custom Medicine Name</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>{m.brandName} ({m.genericName} {m.strength})</option>
              ))}
            </select>
          </div>
          <Input id="rx-mname" label="Medicine Name" required value={rxForm.medicineName} onChange={(e) => setRxForm({ ...rxForm, medicineName: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input id="rx-dose" label="Dosage" required value={rxForm.dosage} onChange={(e) => setRxForm({ ...rxForm, dosage: e.target.value })} />
            <Input id="rx-freq" label="Frequency" required value={rxForm.frequency} onChange={(e) => setRxForm({ ...rxForm, frequency: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input id="rx-days" type="number" label="Duration (Days)" required value={rxForm.durationDays} onChange={(e) => setRxForm({ ...rxForm, durationDays: e.target.value })} />
            <Input id="rx-qty" type="number" label="Quantity" required value={rxForm.quantity} onChange={(e) => setRxForm({ ...rxForm, quantity: e.target.value })} />
          </div>
          <Input id="rx-notes" label="Clinical Instructions / Notes" value={rxForm.notes} onChange={(e) => setRxForm({ ...rxForm, notes: e.target.value })} />
          <Button type="submit" icon={Stethoscope} className="w-full">Sign & Send to Pharmacy</Button>
        </form>
      </Modal>

      <Modal isOpen={openRecord} onClose={() => setOpenRecord(false)} title="Record Clinical Entry">
        <form onSubmit={handleCreateEntry} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium">Patient</label>
              <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={recForm.patientId} onChange={(e) => setRecForm({ ...recForm, patientId: e.target.value })}>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Entry Type</label>
              <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={recForm.entryType} onChange={(e) => setRecForm({ ...recForm, entryType: e.target.value })}>
                <option value="DIAGNOSIS">Diagnosis (ICD)</option>
                <option value="TREATMENT_PLAN">Treatment Plan</option>
                <option value="ALLERGY">Allergy Alert</option>
                <option value="RECORD">Medical Record Summary</option>
              </select>
            </div>
          </div>

          {recForm.entryType === 'ALLERGY' ? (
            <>
              <Input id="rec-al" label="Allergen" required value={recForm.allergen} onChange={(e) => setRecForm({ ...recForm, allergen: e.target.value })} />
              <Input id="rec-rxn" label="Reaction" value={recForm.reaction} onChange={(e) => setRecForm({ ...recForm, reaction: e.target.value })} />
              <div>
                <label className="mb-1 block font-medium">Severity</label>
                <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={recForm.severity} onChange={(e) => setRecForm({ ...recForm, severity: e.target.value })}>
                  {['MILD', 'MODERATE', 'SEVERE', 'CRITICAL'].map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </>
          ) : (
            <>
              <Input id="rec-title" label="Title / Diagnosis Name" required value={recForm.title} onChange={(e) => setRecForm({ ...recForm, title: e.target.value })} />
              {recForm.entryType === 'DIAGNOSIS' && (
                <Input id="rec-icd" label="ICD-10 Code (Optional)" placeholder="e.g. I10, E11.9" value={recForm.icdCode} onChange={(e) => setRecForm({ ...recForm, icdCode: e.target.value })} />
              )}
              <Input id="rec-sum" label="Clinical Details / Instructions" required value={recForm.summary} onChange={(e) => setRecForm({ ...recForm, summary: e.target.value })} />
            </>
          )}
          <Button type="submit" icon={ClipboardList} className="w-full">Save to Electronic Health Record</Button>
        </form>
      </Modal>
    </div>
  );
}
