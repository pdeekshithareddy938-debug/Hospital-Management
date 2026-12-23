import { useCallback, useEffect, useState } from 'react';
import { CalendarPlus, CheckCircle2, Clock, RefreshCw, UserCheck, XCircle } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatDateTime } from '../../utilities/formatters';

export function ReceptionAppointmentsCheckInModule({ mode = 'appointments' }) {
  const { addToast } = useToast();
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [busy, setBusy] = useState(false);

  // Filters
  const [searchQ, setSearchQ] = useState('');
  const [doctorFilter, setDoctorFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  // Book / Reschedule modals
  const [bookOpen, setBookOpen] = useState(false);
  const [bookForm, setBookForm] = useState({ patientId: '', doctorId: '', departmentId: '', scheduledAt: '', reason: '' });
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleAt, setRescheduleAt] = useState('');

  // Walk-in state
  const [walkInMode, setWalkInMode] = useState('existing'); // 'existing' | 'new'
  const [walkInForm, setWalkInForm] = useState({ patientId: '', doctorId: '', departmentId: '', reason: 'Walk-in OPD Visit' });
  const [newPatient, setNewPatient] = useState({ firstName: '', lastName: '', dateOfBirth: '1995-01-01', gender: 'FEMALE', phone: '' });

  const loadAll = useCallback(async () => {
    try {
      const [apts, pats, docs, depts] = await Promise.all([
        erpService.listAppointments(),
        erpService.listPatients(),
        erpService.listReceptionDoctors(),
        erpService.listDepartments(),
      ]);
      setAppointments(apts);
      setPatients(pats);
      setDoctors(docs);
      setDepartments(depts);
      const availDoc = docs.find((d) => d.isAvailable) || docs[0];
      if (pats[0]) {
        setBookForm((b) => ({ ...b, patientId: b.patientId || pats[0].id }));
        setWalkInForm((w) => ({ ...w, patientId: w.patientId || pats[0].id }));
      }
      if (availDoc) {
        setBookForm((b) => ({ ...b, doctorId: b.doctorId || availDoc.id }));
        setWalkInForm((w) => ({ ...w, doctorId: w.doctorId || availDoc.id }));
      }
      if (depts[0]) {
        setBookForm((b) => ({ ...b, departmentId: b.departmentId || depts[0].id }));
        setWalkInForm((w) => ({ ...w, departmentId: w.departmentId || depts[0].id }));
      }
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll, mode]);

  const handleBook = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createAppointment({ ...bookForm, bookingSource: 'ONLINE' });
      addToast({ title: 'Appointment Scheduled', message: 'Confirmed slot without conflict.', tone: 'success' });
      setBookOpen(false);
      await loadAll();
    } catch (err) {
      addToast({ title: 'Booking Blocked', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget) return;
    setBusy(true);
    try {
      await erpService.rescheduleAppointment(rescheduleTarget.id, {
        scheduledAt: rescheduleAt,
        doctorId: rescheduleTarget.doctorId,
      });
      addToast({ title: 'Appointment Rescheduled', message: 'Updated time slot cleanly.', tone: 'success' });
      setRescheduleTarget(null);
      await loadAll();
    } catch (err) {
      addToast({ title: 'Reschedule Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async (apt) => {
    if (!window.confirm(`Cancel appointment ${apt.appointmentNo}?`)) return;
    try {
      await erpService.updateAppointmentStatus(apt.id, 'CANCELLED');
      addToast({ title: 'Appointment Cancelled', message: `${apt.appointmentNo} cancelled.`, tone: 'warning' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Cancel Failed', message: err.message, tone: 'error' });
    }
  };

  const handleCheckIn = async (apt) => {
    try {
      const res = await erpService.checkInAppointment(apt.id);
      addToast({ title: 'Patient Checked In', message: res.message, tone: 'success' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Check-In Blocked', message: err.message, tone: 'error' });
    }
  };

  const handleWalkIn = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const payload =
        walkInMode === 'existing'
          ? { patientId: walkInForm.patientId, doctorId: walkInForm.doctorId, departmentId: walkInForm.departmentId, reason: walkInForm.reason }
          : { patient: newPatient, doctorId: walkInForm.doctorId, departmentId: walkInForm.departmentId, reason: walkInForm.reason };
      const res = await erpService.registerWalkIn(payload);
      addToast({ title: 'Walk-in Token Issued', message: res.message, tone: 'success' });
      setNewPatient({ firstName: '', lastName: '', dateOfBirth: '1995-01-01', gender: 'FEMALE', phone: '' });
      await loadAll();
    } catch (err) {
      addToast({ title: 'Walk-in Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const filtered = appointments.filter((a) => {
    const term = searchQ.trim().toLowerCase();
    if (term) {
      const hay = `${a.appointmentNo} ${a.patient?.mrn || ''} ${a.patient?.firstName || ''} ${a.patient?.lastName || ''} ${a.patient?.phone || ''}`.toLowerCase();
      if (!hay.includes(term)) return false;
    }
    if (doctorFilter && a.doctorId !== doctorFilter) return false;
    if (deptFilter && a.departmentId !== deptFilter) return false;
    if (statusFilter && a.status !== statusFilter) return false;
    if (dateFilter && !String(a.scheduledAt || '').startsWith(dateFilter)) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {mode === 'walk-in' ? 'Walk-in Patient Intake & Token Assignment' : mode === 'check-in' ? 'Front Desk Patient Check-in' : 'Appointment Booking & Scheduling'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Double-booking protected slots, appointment verification, check-in activation, and walk-in token generation.
          </p>
        </div>
        <div className="flex gap-2">
          <Button icon={CalendarPlus} size="sm" onClick={() => setBookOpen(true)}>Book Appointment</Button>
          <Button variant="outline" size="sm" icon={RefreshCw} onClick={loadAll}>Refresh</Button>
        </div>
      </div>

      {mode === 'walk-in' && (
        <Card title="Walk-in Patient Registration & Queue Entry">
          <div className="mb-3 flex gap-2">
            <Button size="sm" variant={walkInMode === 'existing' ? 'primary' : 'outline'} onClick={() => setWalkInMode('existing')}>Existing Patient</Button>
            <Button size="sm" variant={walkInMode === 'new' ? 'primary' : 'outline'} onClick={() => setWalkInMode('new')}>New Patient</Button>
          </div>
          <form onSubmit={handleWalkIn} className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {walkInMode === 'existing' ? (
              <div>
                <label className="mb-1 block text-xs font-semibold">Select Existing Patient</label>
                <select value={walkInForm.patientId} onChange={(e) => setWalkInForm({ ...walkInForm, patientId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName} ({p.phone})</option>)}
                </select>
              </div>
            ) : (
              <>
                <Input label="First Name" value={newPatient.firstName} onChange={(e) => setNewPatient({ ...newPatient, firstName: e.target.value })} required />
                <Input label="Last Name" value={newPatient.lastName} onChange={(e) => setNewPatient({ ...newPatient, lastName: e.target.value })} required />
                <Input label="Mobile Phone" value={newPatient.phone} onChange={(e) => setNewPatient({ ...newPatient, phone: e.target.value })} required />
                <Input type="date" label="Date of Birth" value={newPatient.dateOfBirth} onChange={(e) => setNewPatient({ ...newPatient, dateOfBirth: e.target.value })} required />
                <div>
                  <label className="mb-1 block text-xs font-semibold">Gender</label>
                  <select value={newPatient.gender} onChange={(e) => setNewPatient({ ...newPatient, gender: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                    <option value="FEMALE">Female</option>
                    <option value="MALE">Male</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold">Department</label>
              <select value={walkInForm.departmentId} onChange={(e) => setWalkInForm({ ...walkInForm, departmentId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Available Doctor</label>
              <select value={walkInForm.doctorId} onChange={(e) => setWalkInForm({ ...walkInForm, doctorId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>{d.name} ({d.isAvailable ? 'Available' : 'Unavailable'})</option>
                ))}
              </select>
            </div>
            <Input label="Visit Reason" value={walkInForm.reason} onChange={(e) => setWalkInForm({ ...walkInForm, reason: e.target.value })} />
            <div className="md:col-span-3 flex justify-end">
              <Button type="submit" loading={busy} icon={UserCheck}>Register Walk-in & Issue Token</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title={mode === 'check-in' ? 'Today Appointments Ready for Check-in' : 'Appointment Schedule & Check-in Desk'}>
        <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-5">
          <input type="text" value={searchQ} onChange={(e) => setSearchQ(e.target.value)} placeholder="Search Apt #, MRN, Name, Phone..." className="h-9 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
          <select value={doctorFilter} onChange={(e) => setDoctorFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Doctors</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={deptFilter} onChange={(e) => setDeptFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Statuses</option>
            {['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW'].map((st) => (
              <option key={st} value={st}>{st}</option>
            ))}
          </select>
          <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                <th className="py-2.5 pr-3">Token / Apt #</th>
                <th className="py-2.5 pr-3">Patient</th>
                <th className="py-2.5 pr-3">Doctor & Dept</th>
                <th className="py-2.5 pr-3">Scheduled</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-[#626A73]">No appointments match active filters.</td></tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3">
                      <span className="font-bold text-[#2563EB]">#{a.tokenNumber}</span>
                      <p className="font-mono text-[11px] text-[#626A73]">{a.appointmentNo}</p>
                    </td>
                    <td className="py-2.5 pr-3 font-medium">{a.patient?.firstName} {a.patient?.lastName} ({a.patient?.mrn})</td>
                    <td className="py-2.5 pr-3">Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName} • {a.department?.name}</td>
                    <td className="py-2.5 pr-3 text-[#626A73]">{formatDateTime(a.scheduledAt)}</td>
                    <td className="py-2.5 pr-3"><Badge tone={a.status === 'CHECKED_IN' ? 'teal' : a.status === 'CANCELLED' ? 'rose' : 'brand'}>{a.status}</Badge></td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex flex-wrap gap-1.5 justify-end">
                        {['SCHEDULED', 'CONFIRMED'].includes(a.status) && (
                          <Button size="sm" icon={CheckCircle2} onClick={() => handleCheckIn(a)}>Check In</Button>
                        )}
                        {!['COMPLETED', 'CANCELLED'].includes(a.status) && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              icon={Clock}
                              onClick={() => {
                                setRescheduleTarget(a);
                                setRescheduleAt(String(a.scheduledAt).slice(0, 16));
                              }}
                            >
                              Reschedule
                            </Button>
                            <Button size="sm" variant="outline" icon={XCircle} onClick={() => handleCancel(a)}>Cancel</Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={bookOpen} onClose={() => setBookOpen(false)} title="Book Doctor Appointment">
        <form onSubmit={handleBook} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Patient</label>
            <select value={bookForm.patientId} onChange={(e) => setBookForm({ ...bookForm, patientId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Department</label>
              <select value={bookForm.departmentId} onChange={(e) => setBookForm({ ...bookForm, departmentId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Doctor</label>
              <select value={bookForm.doctorId} onChange={(e) => setBookForm({ ...bookForm, doctorId: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {doctors.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.isAvailable ? 'Available' : 'Off'})</option>)}
              </select>
            </div>
          </div>
          <Input type="datetime-local" label="Appointment Date & Time Slot" required value={bookForm.scheduledAt} onChange={(e) => setBookForm({ ...bookForm, scheduledAt: e.target.value })} />
          <Input label="Reason / Visit Notes" value={bookForm.reason} onChange={(e) => setBookForm({ ...bookForm, reason: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setBookOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Book Slot</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(rescheduleTarget)} onClose={() => setRescheduleTarget(null)} title="Reschedule Appointment">
        {rescheduleTarget && (
          <form onSubmit={handleReschedule} className="space-y-3">
            <p className="text-xs text-[#626A73]">
              Patient: <strong>{rescheduleTarget.patient?.firstName} {rescheduleTarget.patient?.lastName}</strong> ({rescheduleTarget.appointmentNo})
            </p>
            <Input type="datetime-local" label="New Date & Time" required value={rescheduleAt} onChange={(e) => setRescheduleAt(e.target.value)} />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setRescheduleTarget(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy}>Save New Slot</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
