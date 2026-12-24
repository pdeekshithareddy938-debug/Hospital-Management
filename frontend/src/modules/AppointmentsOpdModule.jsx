import { useEffect, useState } from 'react';
import { CalendarPlus, Stethoscope } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatDateTime } from '../utilities/formatters';

export function AppointmentsOpdModule({ mode = 'appointments' }) {
  const { addToast } = useToast();
  const [appointments, setAppointments] = useState([]);
  const [opdVisits, setOpdVisits] = useState([]);
  const [patients, setPatients] = useState([]);
  const [meta, setMeta] = useState({ doctors: [], departments: [] });
  const [openApt, setOpenApt] = useState(false);
  const [openOpd, setOpenOpd] = useState(false);
  const [searchQ, setSearchQ] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [medicines, setMedicines] = useState([]);
  const [aptForm, setAptForm] = useState({ patientId: '', doctorId: '', departmentId: '', scheduledAt: '', reason: '' });
  const [opdForm, setOpdForm] = useState({
    appointmentId: '',
    patientId: '',
    doctorId: '',
    bp: '120/80',
    temp: '98.6',
    symptoms: '',
    diagnosis: '',
    treatmentPlan: '',
    followUpDate: '',
    medicineName: '',
    dosage: '500mg',
    frequency: '1-0-1',
    durationDays: 5,
    quantity: 10,
  });

  const loadAll = async () => {
    try {
      const [apts, pats, pub, meds] = await Promise.all([
        erpService.listAppointments(),
        erpService.listPatients(),
        erpService.getPublicHome(),
        erpService.listPharmacyMedicines().catch(() => []),
      ]);
      setAppointments(apts);
      setPatients(pats);
      setMedicines(meds || []);
      setMeta({ doctors: pub.doctors || [], departments: pub.departments || [] });
      if (pats[0] && pub.doctors[0] && pub.departments[0]) {
        setAptForm((p) => ({
          ...p,
          patientId: p.patientId || pats[0].id,
          doctorId: p.doctorId || pub.doctors[0].id,
          departmentId: p.departmentId || pub.departments[0].id,
        }));
        setOpdForm((p) => ({
          ...p,
          patientId: p.patientId || pats[0].id,
          doctorId: p.doctorId || pub.doctors[0].id,
        }));
      }
      if (mode === 'opd') {
        const visits = await erpService.listOpdVisits();
        setOpdVisits(visits);
      }
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    loadAll();
  }, [mode]);

  const handleCreateApt = async (e) => {
    e.preventDefault();
    try {
      await erpService.createAppointment(aptForm);
      addToast({ title: 'Appointment Scheduled', message: 'Digital token assigned.', tone: 'success' });
      setOpenApt(false);
      loadAll();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await erpService.updateAppointmentStatus(id, status);
      addToast({ title: 'Queue Updated', message: `Status set to ${status}`, tone: 'info' });
      loadAll();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    }
  };

  const handleRecordOpd = async (e) => {
    e.preventDefault();
    try {
      await erpService.createOpdVisit({
        appointmentId: opdForm.appointmentId || null,
        patientId: opdForm.patientId,
        doctorId: opdForm.doctorId,
        vitalsJson: { bp: opdForm.bp, temp: opdForm.temp },
        symptoms: opdForm.symptoms || null,
        diagnosis: opdForm.diagnosis,
        treatmentPlan: opdForm.treatmentPlan,
        followUpDate: opdForm.followUpDate || null,
        prescriptionItems: opdForm.medicineName?.trim()
          ? [
              {
                medicineName: opdForm.medicineName.trim(),
                dosage: opdForm.dosage || '500mg',
                frequency: opdForm.frequency || '1-0-1',
                durationDays: Number(opdForm.durationDays || 5),
                quantity: Number(opdForm.quantity || 10),
              },
            ]
          : undefined,
      });
      addToast({ title: 'OPD Consultation Saved', message: 'Clinical visit stored in PostgreSQL.', tone: 'success' });
      setOpenOpd(false);
      loadAll();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {mode === 'opd' ? 'OPD Consultation & Queue' : 'Appointment & Token Queue'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Online and walk-in scheduling, digital waiting tokens, and clinical consultation recording.
          </p>
        </div>
        <div className="flex gap-2">
          <Button icon={CalendarPlus} onClick={() => setOpenApt(true)}>New Appointment</Button>
          {mode === 'opd' && (
            <Button variant="navy" icon={Stethoscope} onClick={() => setOpenOpd(true)}>Record OPD Visit</Button>
          )}
        </div>
      </div>

      <Card title="Doctor Availability Snapshot">
        <div className="flex flex-wrap gap-2 text-xs">
          {(meta.doctors || []).map((d) => (
            <Badge key={d.id} tone={d.isAvailable !== false ? 'success' : 'amber'}>
              {d.name || `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim()} ({d.department || d.department?.name || 'OPD'}) • {d.isAvailable !== false ? 'Available' : 'Unavailable'}
            </Badge>
          ))}
        </div>
      </Card>

      <Card title="Live Appointment & Token Queue">
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input
            type="text"
            value={searchQ}
            onChange={(e) => setSearchQ(e.target.value)}
            placeholder="Search patient, MRN, apt #..."
            className="h-9 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          />
          <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Doctors</option>
            {(meta.doctors || []).map((d) => (
              <option key={d.id} value={d.id}>{d.name || `Dr. ${d.user?.firstName || ''} ${d.user?.lastName || ''}`.trim()}</option>
            ))}
          </select>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Departments</option>
            {(meta.departments || []).map((dp) => <option key={dp.id} value={dp.id}>{dp.name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Statuses</option>
            {['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'].map((st) => <option key={st} value={st}>{st}</option>)}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          />
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-[#E8EAED] text-left text-xs dark:divide-slate-800">
            <thead className="bg-[#F7F8FA] dark:bg-slate-800/60">
              <tr>
                <th className="px-4 py-3">Token</th>
                <th className="px-4 py-3">Apt No</th>
                <th className="px-4 py-3">Patient</th>
                <th className="px-4 py-3">Department / Doctor</th>
                <th className="px-4 py-3">Scheduled</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
              {appointments
                .filter((a) => {
                  const term = searchQ.trim().toLowerCase();
                  if (term) {
                    const txt = `${a.appointmentNo} ${a.patient?.mrn || ''} ${a.patient?.firstName || ''} ${a.patient?.lastName || ''}`.toLowerCase();
                    if (!txt.includes(term)) return false;
                  }
                  if (doctorFilter && a.doctorId !== doctorFilter) return false;
                  if (deptFilter && a.departmentId !== deptFilter) return false;
                  if (statusFilter && a.status !== statusFilter) return false;
                  if (dateFilter && !String(a.scheduledAt || '').startsWith(dateFilter)) return false;
                  return true;
                })
                .map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-bold text-[#2563EB]">#{a.tokenNumber}</td>
                  <td className="px-4 py-3 font-mono">{a.appointmentNo}</td>
                  <td className="px-4 py-3">{a.patient?.firstName} {a.patient?.lastName} ({a.patient?.mrn})</td>
                  <td className="px-4 py-3">{a.department?.name} • Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName}</td>
                  <td className="px-4 py-3">{formatDateTime(a.scheduledAt)}</td>
                  <td className="px-4 py-3"><Badge tone="brand">{a.status}</Badge></td>
                  <td className="px-4 py-3">
                    <select
                      value={a.status}
                      onChange={(e) => handleStatusChange(a.id, e.target.value)}
                      className="rounded border border-[#E8EAED] px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                    >
                      {['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {mode === 'opd' && (
        <Card title="Recent OPD Consultation Notes">
          <div className="space-y-2">
            {opdVisits.map((v) => (
              <div key={v.id} className="rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div className="flex justify-between font-semibold">
                  <span>{v.patient?.firstName} {v.patient?.lastName} ({v.patient?.mrn})</span>
                  <span>{formatDateTime(v.visitedAt)}</span>
                </div>
                <p className="mt-1 text-[#626A73] dark:text-slate-300">
                  Diagnosis: {v.diagnosis || '—'} • Plan: {v.treatmentPlan || '—'}
                </p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal isOpen={openApt} onClose={() => setOpenApt(false)} title="Schedule Appointment">
        <form onSubmit={handleCreateApt} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Patient</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={aptForm.patientId} onChange={(e) => setAptForm({ ...aptForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Department</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={aptForm.departmentId} onChange={(e) => setAptForm({ ...aptForm, departmentId: e.target.value })}>
              {meta.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Doctor</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={aptForm.doctorId} onChange={(e) => setAptForm({ ...aptForm, doctorId: e.target.value })}>
              {meta.doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <Input id="apt-dt" type="datetime-local" label="Date & Time" required value={aptForm.scheduledAt} onChange={(e) => setAptForm({ ...aptForm, scheduledAt: e.target.value })} />
          <Input id="apt-rs" label="Reason" value={aptForm.reason} onChange={(e) => setAptForm({ ...aptForm, reason: e.target.value })} />
          <Button type="submit" className="w-full">Confirm Appointment</Button>
        </form>
      </Modal>

      <Modal isOpen={openOpd} onClose={() => setOpenOpd(false)} title="Record OPD Consultation">
        <form onSubmit={handleRecordOpd} className="space-y-3">
          <div className="space-y-1">
            <label className="text-xs font-medium">Checked-In Appointment (Optional)</label>
            <select
              className="h-9 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              value={opdForm.appointmentId}
              onChange={(e) => {
                const apt = appointments.find((a) => a.id === e.target.value);
                setOpdForm((prev) => ({
                  ...prev,
                  appointmentId: e.target.value,
                  patientId: apt?.patientId || prev.patientId,
                  doctorId: apt?.doctorId || prev.doctorId,
                }));
              }}
            >
              <option value="">Walk-in / Unlinked Consultation</option>
              {appointments
                .filter((a) => !['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(a.status))
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    Token #{a.tokenNumber} — {a.patient?.firstName} {a.patient?.lastName} ({a.status})
                  </option>
                ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-xs font-medium">Patient</label>
            <select className="h-9 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={opdForm.patientId} onChange={(e) => setOpdForm({ ...opdForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input id="opd-bp" label="BP (mmHg)" value={opdForm.bp} onChange={(e) => setOpdForm({ ...opdForm, bp: e.target.value })} />
            <Input id="opd-tp" label="Temp (°F)" value={opdForm.temp} onChange={(e) => setOpdForm({ ...opdForm, temp: e.target.value })} />
          </div>
          <Input id="opd-sym" label="Symptoms / Presenting Complaints" value={opdForm.symptoms} onChange={(e) => setOpdForm({ ...opdForm, symptoms: e.target.value })} />
          <Input id="opd-dx" label="Clinical Diagnosis" required value={opdForm.diagnosis} onChange={(e) => setOpdForm({ ...opdForm, diagnosis: e.target.value })} />
          <Input id="opd-pl" label="Treatment Plan" required value={opdForm.treatmentPlan} onChange={(e) => setOpdForm({ ...opdForm, treatmentPlan: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input id="opd-fu" type="date" label="Follow-Up Date" value={opdForm.followUpDate} onChange={(e) => setOpdForm({ ...opdForm, followUpDate: e.target.value })} />
            <div className="space-y-1">
              <label className="text-xs font-medium">E-Prescription Medicine (Optional)</label>
              <input
                list="opd-med-list"
                placeholder="Select or type medicine"
                value={opdForm.medicineName}
                onChange={(e) => setOpdForm({ ...opdForm, medicineName: e.target.value })}
                className="h-9 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
              <datalist id="opd-med-list">
                {medicines.map((m) => <option key={m.id} value={m.brandName} />)}
              </datalist>
            </div>
          </div>
          <Button type="submit" className="w-full">Save Consultation</Button>
        </form>
      </Modal>
    </div>
  );
}
