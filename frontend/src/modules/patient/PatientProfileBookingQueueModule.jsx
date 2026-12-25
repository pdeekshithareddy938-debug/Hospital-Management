import { useCallback, useEffect, useState } from 'react';
import { Calendar, Clock, KeyRound, RefreshCw, Search, ShieldCheck, Stethoscope, User, XCircle } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function PatientProfileModule() {
  const { user, sessionMode } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState({ profile: null, userAccount: null, activity: [] });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '' });
  const [regForm, setRegForm] = useState({
    firstName: user?.firstName || '',
    lastName: user?.lastName || '',
    dateOfBirth: '1995-01-01',
    gender: 'FEMALE',
    phone: user?.phone || '',
    bloodGroup: '',
    address: '',
    emergencyContact: '',
    emergencyPhone: '',
  });
  const [form, setForm] = useState({
    phone: '',
    email: '',
    address: '',
    emergencyContact: '',
    emergencyPhone: '',
    photoUrl: '',
  });

  const loadProfile = useCallback(async () => {
    if (sessionMode === 'sample_preview') {
      setData({
        profile: {
          mrn: 'DEMO-PAT-0001',
          firstName: user?.firstName || 'Demo',
          lastName: user?.lastName || 'Patient',
          dateOfBirth: '1992-05-14',
          gender: 'FEMALE',
          bloodGroup: 'O+',
          phone: '+91-90000-00011',
          email: user?.email || 'patient@demo.micro360.local',
          username: user?.username || 'demo.patient',
          createdAt: new Date().toISOString(),
        },
        activity: [],
      });
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await erpService.getPatientSelfProfile();
      setData(res);
      if (res.profile) {
        setForm({
          phone: res.profile.phone || '',
          email: res.profile.email || '',
          address: res.profile.address || '',
          emergencyContact: res.profile.emergencyContact || '',
          emergencyPhone: res.profile.emergencyPhone || '',
          photoUrl: res.profile.photoUrl || '',
        });
      } else if (res.userAccount) {
        setRegForm((r) => ({
          ...r,
          firstName: res.userAccount.firstName || user?.firstName || '',
          lastName: res.userAccount.lastName || user?.lastName || '',
          phone: res.userAccount.phone || '',
        }));
      }
    } catch (err) {
      setErrorMsg(err.message || 'Unable to load patient profile.');
      addToast(err.message || 'Unable to load patient profile.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, sessionMode, user]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 300000) {
      addToast('Please select an image smaller than 300 KB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, photoUrl: String(reader.result || '') }));
    reader.readAsDataURL(file);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.updatePatientSelfProfile(form);
      addToast('Personal profile & emergency contact updated.', 'success');
      loadProfile();
    } catch (err) {
      addToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePw = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.changePassword(pwForm);
      addToast('Password changed securely.', 'success');
      setPwOpen(false);
      setPwForm({ currentPassword: '', newPassword: '' });
    } catch (err) {
      addToast(err.message || 'Password change failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteRegistration = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.registerPatientSelfProfile(regForm);
      addToast(res?.message || 'Patient profile registered cleanly.', 'success');
      await loadProfile();
    } catch (err) {
      addToast(err.message || 'Unable to complete patient registration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const p = data.profile;
  if (loading) return <p className="text-sm text-ink-muted">Loading personal profile...</p>;
  if (errorMsg) {
    return (
      <Card title="Patient Profile Error">
        <p className="text-xs text-rose-600">{errorMsg}</p>
        <Button size="sm" variant="outline" className="mt-3" onClick={loadProfile}>Retry</Button>
      </Card>
    );
  }
  if (!p) {
    return (
      <Card title="Complete Your Patient Registration" subtitle="Link your login account with a unique MICRO360 Patient ID (MRN).">
        <form onSubmit={handleCompleteRegistration} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input label="First Name" required value={regForm.firstName} onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })} />
          <Input label="Last Name" required value={regForm.lastName} onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })} />
          <Input label="Mobile Number" required value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} />
          <Input label="Date of Birth" type="date" required value={regForm.dateOfBirth} onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })} />
          <div>
            <label className="mb-1 block text-xs font-medium">Gender</label>
            <select className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={regForm.gender} onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <Input label="Blood Group (Optional)" value={regForm.bloodGroup} onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })} placeholder="O+" />
          <Input label="Emergency Contact Name" value={regForm.emergencyContact} onChange={(e) => setRegForm({ ...regForm, emergencyContact: e.target.value })} />
          <Input label="Emergency Contact Phone" value={regForm.emergencyPhone} onChange={(e) => setRegForm({ ...regForm, emergencyPhone: e.target.value })} />
          <div className="sm:col-span-2 flex justify-end pt-2">
            <Button type="submit" loading={saving} icon={ShieldCheck}>Complete Registration & Generate Patient ID</Button>
          </div>
        </form>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="My Identity & Demographics" className="lg:col-span-5">
          <div className="flex items-center gap-4">
            {form.photoUrl ? (
              <img src={form.photoUrl} alt="Patient Avatar" className="h-16 w-16 rounded-full border object-cover" />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-tealclinical/10 text-tealclinical">
                <User className="h-8 w-8" />
              </div>
            )}
            <div>
              <p className="text-base font-bold">{p.firstName} {p.lastName}</p>
              <p className="font-mono text-xs font-semibold text-brand">{p.mrn}</p>
              <p className="text-[11px] text-ink-muted">Registered: {formatDateOnly(p.createdAt)}</p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-surface-section p-3 text-xs dark:bg-slate-800">
            <div><span className="text-ink-muted">Date of Birth:</span> <p className="font-semibold">{formatDateOnly(p.dateOfBirth)}</p></div>
            <div><span className="text-ink-muted">Gender:</span> <p className="font-semibold">{p.gender}</p></div>
            <div><span className="text-ink-muted">Blood Group:</span> <p className="font-semibold">{p.bloodGroup || 'Not recorded'}</p></div>
            <div><span className="text-ink-muted">Username:</span> <p className="font-semibold">{p.username || '-'}</p></div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-surface-border px-3 py-1.5 text-xs font-medium hover:bg-surface-section dark:border-slate-700">
              Upload Profile Photo
              <input type="file" accept="image/*" className="hidden" onChange={handlePhotoSelect} />
            </label>
            <Button size="sm" variant="outline" icon={KeyRound} onClick={() => setPwOpen(true)}>Change Password</Button>
          </div>
        </Card>

        <Card title="Update Contact & Emergency Details" subtitle="Patient ID (MRN) and medical EHR history cannot be edited directly by patients." className="lg:col-span-7">
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Mobile Number" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              <Input label="Email Address" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Input label="Emergency Contact Name" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} />
              <Input label="Emergency Contact Phone" value={form.emergencyPhone} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} />
            </div>
            <Input label="Residential Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            <Button type="submit" loading={saving} icon={ShieldCheck}>Save Contact Details</Button>
          </form>
        </Card>
      </div>

      <Card title="Account Security & Activity Log">
        {data.activity.length === 0 ? (
          <p className="text-xs text-ink-muted">No recent account activity logged.</p>
        ) : (
          <div className="space-y-1.5 text-xs">
            {data.activity.map((a) => (
              <div key={a.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <span className="font-semibold text-brand">{a.action}</span>
                <span className="text-ink-muted">{formatDateTime(a.createdAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={pwOpen} onClose={() => setPwOpen(false)} title="Change Account Password">
        <form onSubmit={handleChangePw} className="space-y-3">
          <Input label="Current Password" type="password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
          <Input label="New Password" type="password" required value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setPwOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Update Password</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function PatientAppointmentsQueueModule({ mode = 'appointments' }) {
  const { addToast } = useToast();
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [deptId, setDeptId] = useState('');
  const [availOnly, setAvailOnly] = useState(false);
  const [q, setQ] = useState('');
  const [catalog, setCatalog] = useState({ departments: [], doctors: [] });
  const [aptData, setAptData] = useState({ appointments: [], queueCards: [] });
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('');
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleAt, setRescheduleAt] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [docRes, ownRes] = await Promise.all([
        erpService.listPatientBookableDoctors({ date, departmentId: deptId, q }),
        erpService.listPatientOwnAppointments(),
      ]);
      setCatalog(docRes || { departments: [], doctors: [] });
      setAptData(ownRes || { appointments: [], queueCards: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load appointments & doctors.', 'error');
    }
  }, [date, deptId, q, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleBook = async (e) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedSlot) return;
    setSaving(true);
    try {
      const res = await erpService.bookPatientOwnAppointment({
        doctorId: selectedDoctor.id,
        departmentId: selectedDoctor.departmentId,
        scheduledAt: selectedSlot,
        reason,
      });
      addToast(res.message || 'Appointment booked cleanly.', 'success');
      setSelectedDoctor(null);
      setSelectedSlot('');
      setReason('');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Appointment booking failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleReschedule = async (e) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleAt) return;
    setSaving(true);
    try {
      await erpService.reschedulePatientOwnAppointment(rescheduleTarget.id, {
        scheduledAt: new Date(rescheduleAt).toISOString(),
      });
      addToast('Appointment rescheduled.', 'success');
      setRescheduleTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Reschedule failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      await erpService.cancelPatientOwnAppointment(id, 'Cancelled by patient from portal');
      addToast('Appointment cancelled.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Cancellation failed.', 'error');
    }
  };

  if (mode === 'queue') {
    return (
      <div className="space-y-6">
        <Card
          title="Live Token & Queue Tracking"
          subtitle="Synchronized live with Reception Front Desk queue calls & Doctor consultations."
          action={<Button size="sm" variant="outline" icon={RefreshCw} onClick={loadAll}>Refresh Queue</Button>}
        >
          {aptData.queueCards.length === 0 ? (
            <p className="text-xs text-ink-muted">You have no active tokens in queue today. Book an appointment to receive a digital token.</p>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {aptData.queueCards.map((qc) => (
                <div key={qc.appointmentId} className="rounded-2xl border border-surface-border p-4 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-brand">{qc.appointmentNo}</span>
                    <Badge tone={qc.status === 'IN_CONSULTATION' || qc.status === 'CHECKED_IN' ? 'teal' : 'brand'}>{qc.status}</Badge>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-surface-section p-3 text-center dark:bg-slate-800">
                    <div>
                      <p className="text-[10px] text-ink-muted">Your Token</p>
                      <p className="text-xl font-bold text-tealclinical">#{qc.tokenNumber}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-ink-muted">Now Serving</p>
                      <p className="text-xl font-bold">#{qc.currentServingToken || '-'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-ink-muted">Est. Wait</p>
                      <p className="text-sm font-bold">{qc.estimatedWaitMin !== null ? `${qc.estimatedWaitMin} min` : 'Pending'}</p>
                    </div>
                  </div>
                  <p className="mt-2 font-semibold">{qc.doctorName} · {qc.departmentName}</p>
                  <p className="text-[11px] text-ink-muted">
                    Queue Position: #{qc.queuePosition} · Doctor Status: {qc.doctorAvailable ? 'In Clinic' : 'Away / Rounds'}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title="Browse Doctors & Book Appointment"
        subtitle="Preventing double booking via live slot availability checks connected to Reception & Doctor schedules."
        action={
          <div className="flex flex-wrap gap-2">
            <input type="date" className="h-9 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={date} onChange={(e) => setDate(e.target.value)} />
            <select className="h-9 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={deptId} onChange={(e) => setDeptId(e.target.value)}>
              <option value="">All Departments</option>
              {catalog.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <label className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <input type="checkbox" checked={availOnly} onChange={(e) => setAvailOnly(e.target.checked)} />
              Available Only
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search doctor..." className="h-9 w-44 rounded-lg border border-surface-border pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            </div>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 text-xs">
          {catalog.doctors
            .filter((doc) => !availOnly || (doc.isAvailable !== false && doc.slots.some((s) => s.available)))
            .map((doc) => (
            <div key={doc.id} className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
              <div className="flex items-start justify-between">
                <div>
                  <p className="font-bold flex items-center gap-1.5"><Stethoscope className="h-4 w-4 text-tealclinical" /> {doc.name}</p>
                  <p className="text-ink-muted">{doc.specialization} · {doc.departmentName}</p>
                  <p className="text-[11px] text-ink-muted">{doc.qualification} · {doc.shiftPattern || 'DAY'} Shift</p>
                </div>
                <Badge tone="teal">{formatCurrency(doc.consultationFee)}</Badge>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {doc.slots.map((sl) => (
                  <button
                    type="button"
                    key={sl.time}
                    disabled={!sl.available}
                    onClick={() => {
                      setSelectedDoctor(doc);
                      setSelectedSlot(sl.iso);
                    }}
                    className={`rounded-md border px-2 py-1 text-[11px] font-medium ${
                      sl.available
                        ? 'border-brand/30 text-brand hover:bg-brand hover:text-white'
                        : 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-900'
                    }`}
                  >
                    {sl.time}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card title={`My Appointments & History (${aptData.appointments.length})`}>
        {aptData.appointments.length === 0 ? (
          <p className="text-xs text-ink-muted">No appointments recorded yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {aptData.appointments.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div>
                  <div className="font-bold">
                    {a.appointmentNo} · Token #{a.tokenNumber} · Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName}
                  </div>
                  <div className="text-[11px] text-ink-muted">
                    {a.department?.name} • {formatDateTime(a.scheduledAt)} {a.reason ? `• ${a.reason}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={a.status === 'COMPLETED' ? 'teal' : a.status === 'CANCELLED' ? 'rose' : 'brand'}>{a.status}</Badge>
                  {['SCHEDULED', 'CONFIRMED'].includes(a.status) && (
                    <>
                      <Button size="sm" variant="outline" icon={Clock} onClick={() => { setRescheduleTarget(a); setRescheduleAt(new Date(a.scheduledAt).toISOString().slice(0, 16)); }}>
                        Reschedule
                      </Button>
                      <Button size="sm" variant="danger" icon={XCircle} onClick={() => handleCancel(a.id)}>Cancel</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={Boolean(selectedDoctor)} onClose={() => setSelectedDoctor(null)} title="Confirm Appointment Booking">
        {selectedDoctor && (
          <form onSubmit={handleBook} className="space-y-3 text-xs">
            <div className="rounded-lg bg-surface-section p-3 dark:bg-slate-800">
              <p className="font-bold">{selectedDoctor.name} ({selectedDoctor.departmentName})</p>
              <p>Selected Slot: <strong>{formatDateTime(selectedSlot)}</strong> · Fee: <strong>{formatCurrency(selectedDoctor.consultationFee)}</strong></p>
            </div>
            <Input label="Reason for Visit / Symptoms" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Follow-up consultation / routine cardiac screening..." />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setSelectedDoctor(null)}>Cancel</Button>
              <Button type="submit" loading={saving} icon={Calendar}>Confirm Booking</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(rescheduleTarget)} onClose={() => setRescheduleTarget(null)} title="Reschedule Appointment">
        {rescheduleTarget && (
          <form onSubmit={handleReschedule} className="space-y-3">
            <Input label="New Date & Time" type="datetime-local" required value={rescheduleAt} onChange={(e) => setRescheduleAt(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRescheduleTarget(null)}>Back</Button>
              <Button type="submit" loading={saving}>Save New Time</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
