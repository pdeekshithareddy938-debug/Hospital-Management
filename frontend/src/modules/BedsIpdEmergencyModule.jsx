import { useEffect, useState } from 'react';
import { BedDouble, Siren } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utilities/formatters';
import { DepartmentStockPanel } from './inventory/DeptStockInvoicesAssetsModule';

export function BedsIpdEmergencyModule({ view = 'beds' }) {
  const { addToast } = useToast();
  const [wards, setWards] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [emergencyCases, setEmergencyCases] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [openAdmit, setOpenAdmit] = useState(false);
  const [openEmerg, setOpenEmerg] = useState(false);
  const [admitForm, setAdmitForm] = useState({ patientId: '', attendingDoctorId: '', bedId: '', admissionDiagnosis: '' });
  const [emergForm, setEmergForm] = useState({ walkInName: '', triageLevel: 'URGENT', chiefComplaint: '' });
  const [emergTarget, setEmergTarget] = useState(null);
  const [emergEdit, setEmergEdit] = useState({ triageLevel: 'URGENT', assignedDoctor: '', bedId: '', status: 'IN_TREATMENT', treatmentNotes: '', createInvoice: true });

  const load = async () => {
    try {
      const [w, adm, emg, pats, pub] = await Promise.all([
        erpService.listBedsAndWards(),
        erpService.listAdmissions(),
        erpService.listEmergencyCases(),
        erpService.listPatients(),
        erpService.getPublicHome(),
      ]);
      setWards(w);
      setAdmissions(adm);
      setEmergencyCases(emg);
      setPatients(pats);
      setDoctors(pub.doctors || []);
      const availBed = w.flatMap((x) => x.beds).find((b) => b.status === 'AVAILABLE');
      if (pats[0] && pub.doctors[0]) {
        setAdmitForm((f) => ({
          ...f,
          patientId: f.patientId || pats[0].id,
          attendingDoctorId: f.attendingDoctorId || pub.doctors[0].id,
          bedId: f.bedId || availBed?.id || '',
        }));
      }
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, [view]);

  const handleAdmit = async (e) => {
    e.preventDefault();
    try {
      await erpService.createAdmission(admitForm);
      addToast({ title: 'Patient Admitted', message: 'Bed locked transactionally (double-booking prevented).', tone: 'success' });
      setOpenAdmit(false);
      load();
    } catch (err) {
      addToast({ title: 'Admission Blocked', message: err.message, tone: 'error' });
    }
  };

  const handleDischarge = async (id) => {
    try {
      await erpService.dischargeAdmission(id, {
        doctorCleared: true,
        nursingCleared: true,
        pharmacyCleared: true,
        billingCleared: true,
        insuranceCleared: true,
        dischargeSummary: 'Clinically stable at discharge.',
      });
      addToast({ title: 'Discharged', message: 'Bed released to CLEANING status.', tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Discharge Failed', message: err.message, tone: 'error' });
    }
  };

  const handleBedStatus = async (bedId, status) => {
    try {
      await erpService.updateBedStatus(bedId, status);
      load();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    }
  };

  const handleEmergency = async (e) => {
    e.preventDefault();
    try {
      await erpService.createEmergencyCase(emergForm);
      addToast({ title: 'Emergency Case Logged', message: 'Socket.IO alert dispatched to clinical team.', tone: 'warning' });
      setOpenEmerg(false);
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleManageEmergency = async (e) => {
    e.preventDefault();
    if (!emergTarget) return;
    try {
      await erpService.updateEmergencyCase(emergTarget.id, {
        ...emergEdit,
        bedId: emergEdit.bedId || null,
      });
      addToast({ title: 'Emergency Care Updated', message: `${emergTarget.caseNo} updated & synced.`, tone: 'success' });
      setEmergTarget(null);
      load();
    } catch (err) {
      addToast({ title: 'Update Blocked', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {view === 'emergency' ? 'Emergency & Triage Operations' : view === 'ipd' ? 'IPD Admissions & Discharges' : 'Bed & Ward Management'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Transactional bed allocation preventing double-booking, cleaning status workflow, and triage alerts.
          </p>
        </div>
        <div className="flex gap-2">
          <Button icon={BedDouble} onClick={() => setOpenAdmit(true)}>Admit Inpatient</Button>
          <Button variant="danger" icon={Siren} onClick={() => setOpenEmerg(true)}>Register Emergency</Button>
        </div>
      </div>

      {/* Ward & Bed Board */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {wards.map((ward) => (
          <Card key={ward.id} title={ward.name} subtitle={`${ward.wardType} • ${ward.floor}`}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ward.beds.map((bed) => (
                <div
                  key={bed.id}
                  className="rounded-xl border border-[#E8EAED] p-2.5 text-xs dark:border-slate-700"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{bed.bedNumber}</span>
                    <Badge tone={bed.status === 'AVAILABLE' ? 'teal' : bed.status === 'OCCUPIED' ? 'rose' : 'amber'}>
                      {bed.status}
                    </Badge>
                  </div>
                  <p className="mt-1 text-[10px] text-[#626A73]">{formatCurrency(bed.dailyRate)}/day</p>
                  {bed.status === 'CLEANING' && (
                    <button
                      type="button"
                      onClick={() => handleBedStatus(bed.id, 'AVAILABLE')}
                      className="mt-1.5 text-[10px] font-semibold text-[#2563EB] hover:underline"
                    >
                      Mark Ready →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      {/* Active & Past IPD Admissions */}
      <Card title="IPD Admissions Ledger">
        <div className="space-y-2">
          {admissions.map((adm) => (
            <div key={adm.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
              <div>
                <p className="font-semibold">
                  {adm.admissionNo} — {adm.patient?.firstName} {adm.patient?.lastName} ({adm.patient?.mrn})
                </p>
                <p className="text-[#626A73] dark:text-slate-400">
                  Bed: {adm.bed?.bedNumber || 'Unassigned'} ({adm.bed?.ward?.name || ''}) • Dx: {adm.admissionDiagnosis || '—'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={adm.status === 'DISCHARGED' ? 'neutral' : 'brand'}>{adm.status}</Badge>
                {adm.status !== 'DISCHARGED' && (
                  <Button size="sm" variant="outline" onClick={() => handleDischarge(adm.id)}>
                    Discharge
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Emergency Triage Cases */}
      <Card title="Emergency & Trauma Cases">
        <div className="space-y-2">
          {emergencyCases.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/40 p-3 text-xs dark:border-rose-900/50 dark:bg-rose-950/20">
              <div>
                <p className="font-bold">{c.caseNo} — {c.walkInName || `${c.patient?.firstName} ${c.patient?.lastName}`}</p>
                <p className="text-[#626A73] dark:text-slate-300">
                  {c.chiefComplaint} · Status: <strong>{c.status}</strong> {c.assignedDoctor ? `· Dr: ${c.assignedDoctor}` : ''} {c.bedCode ? `· Bed: ${c.bedCode}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="rose">{c.triageLevel}</Badge>
                {c.status !== 'DISCHARGED' && c.status !== 'RESOLVED' && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEmergTarget(c);
                      setEmergEdit({
                        triageLevel: c.triageLevel,
                        assignedDoctor: c.assignedDoctor || doctors[0]?.name || '',
                        bedId: '',
                        status: 'IN_TREATMENT',
                        treatmentNotes: '',
                        createInvoice: Boolean(c.patientId),
                      });
                    }}
                  >
                    Manage / Treat
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal isOpen={Boolean(emergTarget)} onClose={() => setEmergTarget(null)} title={`Emergency Treatment · ${emergTarget?.caseNo || ''}`}>
        <form onSubmit={handleManageEmergency} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Triage Level</label>
              <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={emergEdit.triageLevel} onChange={(e) => setEmergEdit((p) => ({ ...p, triageLevel: e.target.value }))}>
                {['RESUSCITATION', 'EMERGENT', 'URGENT', 'LESS_URGENT', 'NON_URGENT'].map((lvl) => <option key={lvl} value={lvl}>{lvl}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Outcome / Status</label>
              <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={emergEdit.status} onChange={(e) => setEmergEdit((p) => ({ ...p, status: e.target.value }))}>
                <option value="IN_TREATMENT">In Treatment</option>
                <option value="ADMITTED">Admit to IPD / ICU</option>
                <option value="DISCHARGED">Discharge & Release Bed</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Assigned Doctor" value={emergEdit.assignedDoctor} onChange={(e) => setEmergEdit((p) => ({ ...p, assignedDoctor: e.target.value }))} />
            <div>
              <label className="mb-1 block text-xs font-medium">Allocate Emergency/ICU Bed</label>
              <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={emergEdit.bedId} onChange={(e) => setEmergEdit((p) => ({ ...p, bedId: e.target.value }))}>
                <option value="">Keep current ({emergTarget?.bedCode || 'None'})</option>
                {wards.flatMap((w) => w.beds).filter((b) => b.status === 'AVAILABLE').map((b) => (
                  <option key={b.id} value={b.id}>{b.bedNumber} ({b.bedType})</option>
                ))}
              </select>
            </div>
          </div>
          <Input label="Stabilization / Treatment Notes" value={emergEdit.treatmentNotes} onChange={(e) => setEmergEdit((p) => ({ ...p, treatmentNotes: e.target.value }))} placeholder="IV fluids started, trauma assessment clear" />
          <Button type="submit" className="w-full">Save Emergency Care & Update Billing</Button>
        </form>
      </Modal>

      {view === 'emergency' && <DepartmentStockPanel presetDept="EMERGENCY" />}

      <Modal isOpen={openAdmit} onClose={() => setOpenAdmit(false)} title="Admit Patient (Transactional Bed Lock)">
        <form onSubmit={handleAdmit} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Patient</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={admitForm.patientId} onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Attending Doctor</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={admitForm.attendingDoctorId} onChange={(e) => setAdmitForm({ ...admitForm, attendingDoctorId: e.target.value })}>
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Select Bed</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={admitForm.bedId} onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })}>
              {wards.flatMap((w) => w.beds).map((b) => (
                <option key={b.id} value={b.id}>{b.bedNumber} ({b.bedType}) — {b.status}</option>
              ))}
            </select>
          </div>
          <Input id="adm-dx" label="Admission Diagnosis" required value={admitForm.admissionDiagnosis} onChange={(e) => setAdmitForm({ ...admitForm, admissionDiagnosis: e.target.value })} />
          <Button type="submit" className="w-full">Admit & Lock Bed</Button>
        </form>
      </Modal>

      <Modal isOpen={openEmerg} onClose={() => setOpenEmerg(false)} title="Emergency Triage Intake">
        <form onSubmit={handleEmergency} className="space-y-3">
          <Input id="em-nm" label="Patient / Walk-in Name" required value={emergForm.walkInName} onChange={(e) => setEmergForm({ ...emergForm, walkInName: e.target.value })} />
          <div className="space-y-1">
            <label className="text-xs font-medium">Triage Classification (Clinician Assessed)</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={emergForm.triageLevel} onChange={(e) => setEmergForm({ ...emergForm, triageLevel: e.target.value })}>
              {['RESUSCITATION', 'EMERGENT', 'URGENT', 'LESS_URGENT', 'NON_URGENT'].map((lvl) => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>
          <Input id="em-cc" label="Chief Complaint" required value={emergForm.chiefComplaint} onChange={(e) => setEmergForm({ ...emergForm, chiefComplaint: e.target.value })} />
          <Button type="submit" variant="danger" className="w-full">Register Emergency Triage</Button>
        </form>
      </Modal>
    </div>
  );
}
