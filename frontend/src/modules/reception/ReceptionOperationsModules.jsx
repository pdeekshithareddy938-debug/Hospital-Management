import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, BedDouble, ClipboardCheck, Download, FileBarChart2, RefreshCw, Siren, Stethoscope } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { downloadCsv, formatCurrency, formatDateTime } from '../../utilities/formatters';

export function ReceptionAdmissionsModule({ defaultTab = 'admissions' }) {
  const { addToast } = useToast();
  const [wards, setWards] = useState([]);
  const [admissions, setAdmissions] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [admitOpen, setAdmitOpen] = useState(false);
  const [transferTarget, setTransferTarget] = useState(null);
  const [newBedId, setNewBedId] = useState('');
  const [transferReason, setTransferReason] = useState('Bed coordination upgrade');
  const [admitForm, setAdmitForm] = useState({ patientId: '', attendingDoctorId: '', bedId: '', admissionDiagnosis: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [w, adm, pats, docs] = await Promise.all([
        erpService.listBedsAndWards(),
        erpService.listAdmissions(),
        erpService.listPatients(),
        erpService.listReceptionDoctors(),
      ]);
      setWards(w);
      setAdmissions(adm);
      setPatients(pats);
      setDoctors(docs);
      const avail = w.flatMap((x) => x.beds).find((b) => b.status === 'AVAILABLE');
      if (pats[0]) setAdmitForm((f) => ({ ...f, patientId: f.patientId || pats[0].id }));
      if (docs[0]) setAdmitForm((f) => ({ ...f, attendingDoctorId: f.attendingDoctorId || docs[0].id }));
      if (avail) {
        setAdmitForm((f) => ({ ...f, bedId: f.bedId || avail.id }));
        setNewBedId((b) => b || avail.id);
      }
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load, defaultTab]);

  const handleAdmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createAdmission(admitForm);
      addToast({ title: 'Bed Allocated', message: 'Admission registered with authorized doctor & atomic bed lock.', tone: 'success' });
      setAdmitOpen(false);
      await load();
    } catch (err) {
      addToast({ title: 'Allocation Blocked', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    if (!transferTarget) return;
    setBusy(true);
    try {
      await erpService.transferAdmissionBed(transferTarget.id, { newBedId, reason: transferReason });
      addToast({ title: 'Bed Transferred', message: 'Patient moved and previous bed marked CLEANING.', tone: 'success' });
      setTransferTarget(null);
      await load();
    } catch (err) {
      addToast({ title: 'Transfer Blocked', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCoordinateDischarge = async (adm) => {
    try {
      await erpService.coordinateDischarge(adm.id);
      addToast({ title: 'Discharge Coordinated', message: `${adm.admissionNo} sent to clinical & billing teams for final sign-off.`, tone: 'info' });
      await load();
    } catch (err) {
      addToast({ title: 'Coordination Notice', message: err.message, tone: 'warning' });
    }
  };

  const handleMarkBedReady = async (bedId) => {
    try {
      await erpService.updateBedStatus(bedId, 'AVAILABLE');
      addToast({ title: 'Bed Ready', message: 'Bed status updated to AVAILABLE.', tone: 'success' });
      await load();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BedDouble className="h-6 w-6 text-[#2563EB]" />
            {defaultTab === 'discharges' ? 'Front Desk Discharge Coordination' : 'Admission & Bed Allocation Coordination'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Allocate available beds under physician authorization, coordinate bed transfers, and initiate discharge clearances.
          </p>
        </div>
        <Button icon={BedDouble} size="sm" onClick={() => setAdmitOpen(true)}>Register Admission & Allocate Bed</Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {wards.map((w) => (
          <Card key={w.id} title={`${w.name} (${w.wardType})`} subtitle={w.floor}>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 text-xs">
              {(w.beds || []).map((b) => (
                <div key={b.id} className="rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-700">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{b.bedNumber}</span>
                    <Badge tone={b.status === 'AVAILABLE' ? 'success' : b.status === 'OCCUPIED' ? 'rose' : 'amber'}>{b.status}</Badge>
                  </div>
                  <p className="mt-1 text-[10px] text-[#626A73]">{formatCurrency(b.dailyRate)}/day</p>
                  {b.status === 'CLEANING' && (
                    <button type="button" onClick={() => handleMarkBedReady(b.id)} className="mt-1 text-[10px] font-semibold text-[#2563EB] hover:underline">
                      Mark Available →
                    </button>
                  )}
                </div>
              ))}
            </div>
          </Card>
        ))}
      </div>

      <Card title="Current Admissions & Discharge Coordination">
        <div className="space-y-2.5 text-xs">
          {admissions.map((adm) => (
            <div key={adm.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3 dark:border-slate-800">
              <div>
                <p className="font-semibold">{adm.admissionNo} — {adm.patient?.firstName} {adm.patient?.lastName} ({adm.patient?.mrn})</p>
                <p className="text-[#626A73]">Bed: {adm.bed?.bedNumber || '-'} ({adm.bed?.ward?.name || '-'}) • Dr. {adm.attendingDoctor?.user?.firstName} {adm.attendingDoctor?.user?.lastName}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={adm.status === 'DISCHARGED' ? 'neutral' : 'brand'}>{adm.status}</Badge>
                {adm.status !== 'DISCHARGED' && (
                  <>
                    <Button size="sm" variant="outline" icon={ArrowRightLeft} onClick={() => setTransferTarget(adm)}>Transfer Bed</Button>
                    {adm.status !== 'DISCHARGE_PLANNED' && (
                      <Button size="sm" variant="outline" icon={ClipboardCheck} onClick={() => handleCoordinateDischarge(adm)}>
                        Coordinate Discharge
                      </Button>
                    )}
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Modal isOpen={admitOpen} onClose={() => setAdmitOpen(false)} title="Register Admission (Doctor Authorization Required)">
        <form onSubmit={handleAdmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Patient</label>
            <select value={admitForm.patientId} onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Authorizing Attending Doctor</label>
            <select value={admitForm.attendingDoctorId} onChange={(e) => setAdmitForm({ ...admitForm, attendingDoctorId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.departmentName})</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Select Available Bed</label>
            <select value={admitForm.bedId} onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {wards.flatMap((w) => w.beds).map((b) => (
                <option key={b.id} value={b.id}>{b.bedNumber} ({b.bedType}) — {b.status}</option>
              ))}
            </select>
          </div>
          <Input label="Admission Request Reason / Doctor Note" required value={admitForm.admissionDiagnosis} onChange={(e) => setAdmitForm({ ...admitForm, admissionDiagnosis: e.target.value })} />
          <Button type="submit" className="w-full" loading={busy}>Register Admission & Allocate Bed</Button>
        </form>
      </Modal>

      <Modal isOpen={Boolean(transferTarget)} onClose={() => setTransferTarget(null)} title="Coordinate Bed Transfer">
        <form onSubmit={handleTransfer} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Target Available Bed</label>
            <select value={newBedId} onChange={(e) => setNewBedId(e.target.value)} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {wards.flatMap((w) => w.beds).map((b) => (
                <option key={b.id} value={b.id}>{b.bedNumber} ({b.bedType}) — {b.status}</option>
              ))}
            </select>
          </div>
          <Input label="Transfer Note" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
          <Button type="submit" className="w-full" loading={busy}>Confirm Bed Transfer</Button>
        </form>
      </Modal>
    </div>
  );
}

export function ReceptionEmergencyModule() {
  const { addToast } = useToast();
  const [cases, setCases] = useState([]);
  const [patients, setPatients] = useState([]);
  const [patientId, setPatientId] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [emg, pats] = await Promise.all([erpService.listEmergencyCases(), erpService.listPatients()]);
      setCases(emg);
      setPatients(pats);
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createEmergencyCase({
        patientId: patientId || null,
        walkInName: walkInName.trim() || null,
        triageLevel: 'URGENT', // Clinicians verify/update priority
        chiefComplaint,
      });
      addToast({
        title: 'Emergency Registered',
        message: 'Arrival logged & clinical emergency team alerted for triage verification.',
        tone: 'warning',
      });
      setWalkInName('');
      setChiefComplaint('');
      await load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <Siren className="h-6 w-6 text-rose-600" />
          Emergency Front Desk Intake
        </h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          Rapid emergency registration and immediate clinician alerting. Triage severity is verified by clinical staff.
        </p>
      </div>

      <Card title="Register Emergency Arrival">
        <form onSubmit={handleRegister} className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Link Existing Patient (Optional)</label>
            <select value={patientId} onChange={(e) => setPatientId(e.target.value)} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">-- Unidentified / New Walk-in --</option>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <Input label="Emergency Contact / Walk-in Name" value={walkInName} onChange={(e) => setWalkInName(e.target.value)} placeholder="Patient or attendant name" />
          <Input label="Presenting Emergency Complaint" required value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} placeholder="e.g. Chest pain / Trauma intake" />
          <div className="md:col-span-3 flex justify-end">
            <Button type="submit" variant="danger" loading={busy} icon={Siren}>Register Emergency & Alert Clinical Team</Button>
          </div>
        </form>
      </Card>

      <Card title={`Active & Recent Emergency Intakes (${cases.length})`}>
        <div className="space-y-2 text-xs">
          {cases.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50/50 p-3 dark:border-rose-900 dark:bg-rose-950/20">
              <div>
                <p className="font-bold">{c.caseNo} — {c.patient ? `${c.patient.firstName} ${c.patient.lastName} (${c.patient.mrn})` : c.walkInName || 'Walk-in'}</p>
                <p className="text-[#626A73]">{c.chiefComplaint} • Arrived {formatDateTime(c.arrivedAt)}</p>
              </div>
              <Badge tone="rose">{c.triageLevel}</Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

const RECEPTION_REPORTS = [
  { id: 'daily-registrations', label: 'Daily Registrations' },
  { id: 'appointments', label: 'Appointment Reports' },
  { id: 'waiting-queue', label: 'Waiting Queue Report' },
  { id: 'walk-ins', label: 'Walk-in Reports' },
  { id: 'check-ins', label: 'Patient Check-in Reports' },
  { id: 'admissions', label: 'Admission Reports' },
];

export function ReceptionDoctorReportsModule({ mode = 'doctors' }) {
  const { addToast } = useToast();
  const [doctors, setDoctors] = useState([]);
  const [reportType, setReportType] = useState('daily-registrations');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportData, setReportData] = useState({ count: 0, rows: [] });

  const loadDoctors = useCallback(async () => {
    try {
      setDoctors(await erpService.listReceptionDoctors());
    } catch (err) {
      addToast({ title: 'Doctor Load Failed', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  const runReport = useCallback(async () => {
    try {
      setReportData(await erpService.getReceptionReport(reportType, { from: fromDate, to: toDate }));
    } catch (err) {
      addToast({ title: 'Report Error', message: err.message, tone: 'error' });
    }
  }, [reportType, fromDate, toDate, addToast]);

  useEffect(() => {
    if (mode === 'doctors') loadDoctors();
    else runReport();
  }, [mode, loadDoctors, runReport]);

  if (mode === 'doctors') {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Stethoscope className="h-6 w-6 text-[#2563EB]" />
              Live Doctor Availability & Queue Load
            </h1>
            <p className="text-xs text-[#626A73] dark:text-slate-400">Real-time consultant schedules and current OPD queue depth.</p>
          </div>
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={loadDoctors}>Refresh</Button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {doctors.map((d) => (
            <Card key={d.id} title={d.name} subtitle={`${d.departmentName} • ${d.specialization}`}>
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span>Status:</span>
                  <Badge tone={d.isAvailable ? 'success' : 'rose'}>{d.isAvailable ? 'Available' : 'Unavailable'}</Badge>
                </div>
                <p>Shift: <strong>{d.shiftPattern}</strong> • Fee: <strong>{formatCurrency(d.consultationFee)}</strong></p>
                <p>Active Queue Patients: <strong>{d.activeQueueCount}</strong></p>
              </div>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  const cols = reportData.rows?.[0] ? Object.keys(reportData.rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FileBarChart2 className="h-6 w-6 text-[#2563EB]" />
            Front Desk Reports & Exports
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">Daily registrations, appointments, walk-ins, check-ins, and admission reports.</p>
        </div>
        <Button size="sm" icon={Download} onClick={() => downloadCsv(`reception_${reportType}.csv`, reportData.rows || [])}>Export CSV</Button>
      </div>

      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold">Report Type</label>
            <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {RECEPTION_REPORTS.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
            </select>
          </div>
          <Input type="date" label="From Date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          <Input type="date" label="To Date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          <div className="flex items-end">
            <Button className="w-full" icon={RefreshCw} onClick={runReport}>Generate</Button>
          </div>
        </div>

        {cols.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#626A73]">No records found for selected report filter.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                  {cols.map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {reportData.rows.map((row, i) => (
                  <tr key={i}>{cols.map((c) => <td key={c} className="py-2 pr-3">{String(row[c])}</td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
