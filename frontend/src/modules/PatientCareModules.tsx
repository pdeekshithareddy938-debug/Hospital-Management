import { useEffect, useState } from 'react';
import { smartApi } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export function PatientsDirectoryAndBookingModule({ mode }: { mode: 'patients' | 'appointments' | 'book' }) {
  const user = useAuthStore((s) => s.user);
  const syncTick = useAuthStore((s) => s.syncTick);
  const [patients, setPatients] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [q, setQ] = useState('');
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [msg, setMsg] = useState('');
  const [newPat, setNewPat] = useState({ firstName: '', lastName: '', dateOfBirth: '1992-05-10', gender: 'FEMALE', phone: '', email: '' });
  const [reason, setReason] = useState('');
  const [profileForm, setProfileForm] = useState({ phone: '', bloodGroup: '', allergies: '', emergencyContact: '' });
  const [fbForm, setFbForm] = useState({ department: 'Cardiology', rating: 5, comment: '' });

  const load = () => {
    smartApi.listPatients(q).then((d) => {
      setPatients(d.patients || []);
      if (user?.role === 'PATIENT' && d.patients?.[0]) {
        const p = d.patients[0];
        setProfileForm((pf) => ({
          phone: pf.phone || p.phone || '',
          bloodGroup: pf.bloodGroup || p.bloodGroup || '',
          allergies: pf.allergies || p.allergies || '',
          emergencyContact: pf.emergencyContact || p.emergencyContact || '',
        }));
      }
    }).catch(() => {});
    smartApi.listAppointments().then((d) => setAppointments(d.appointments || [])).catch(() => {});
    smartApi.listDoctors({ date, q }).then((d) => setDoctors(d.doctors || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [date, syncTick]);

  const handleRegisterWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.createPatient(newPat);
      setMsg(`Patient ${res.patient.mrn} registered.`);
      setNewPat({ firstName: '', lastName: '', dateOfBirth: '1992-05-10', gender: 'FEMALE', phone: '', email: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleBookSlot = async (doc: any, slotIso: string) => {
    try {
      const res = await smartApi.createAppointment({
        patientId: user?.role !== 'PATIENT' ? patients[0]?.id : undefined,
        doctorId: doc.id,
        departmentId: doc.departmentId,
        scheduledAt: slotIso,
        source: user?.role === 'PATIENT' ? 'ONLINE' : 'WALK_IN',
        reason: reason || 'Scheduled Consultation',
      });
      setMsg(`Booked ${res.appointment.appointmentNo} (Token #${res.appointment.tokenNumber})`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    try {
      await smartApi.updateAppointment(id, { status });
      setMsg(`Status updated to ${status}`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.updateProfile(profileForm);
      setMsg('Your health profile was saved cleanly.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleSubmitFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.submitFeedback({
        authorName: `${user?.firstName || 'Patient'} ${user?.lastName || ''}`.trim(),
        ...fbForm,
      });
      setMsg('Thank you — your feedback has been recorded.');
      setFbForm({ ...fbForm, comment: '' });
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2 font-bold text-sky-900">{msg}</div>}

      {mode === 'patients' && (
        <>
          {user?.role !== 'PATIENT' && (
            <div className="glass-card p-5">
              <h3 className="mb-3 text-sm font-extrabold">Register Walk-In Patient</h3>
              <form onSubmit={handleRegisterWalkIn} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
                <input required placeholder="First Name" value={newPat.firstName} onChange={(e) => setNewPat({ ...newPat, firstName: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input required placeholder="Last Name" value={newPat.lastName} onChange={(e) => setNewPat({ ...newPat, lastName: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input required type="date" value={newPat.dateOfBirth} onChange={(e) => setNewPat({ ...newPat, dateOfBirth: e.target.value })} className="h-9 rounded-xl border px-3" />
                <select value={newPat.gender} onChange={(e) => setNewPat({ ...newPat, gender: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </select>
                <input required placeholder="Phone" value={newPat.phone} onChange={(e) => setNewPat({ ...newPat, phone: e.target.value })} className="h-9 rounded-xl border px-3" />
                <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white">Register MRN</button>
              </form>
            </div>
          )}

          {user?.role === 'PATIENT' && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="glass-card p-5">
                <h3 className="mb-3 text-sm font-extrabold">Update My Permitted Health Profile</h3>
                <form onSubmit={handleSaveProfile} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input placeholder="Phone" value={profileForm.phone} onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })} className="h-9 rounded-xl border px-3" />
                  <input placeholder="Blood Group (e.g. O+)" value={profileForm.bloodGroup} onChange={(e) => setProfileForm({ ...profileForm, bloodGroup: e.target.value })} className="h-9 rounded-xl border px-3" />
                  <input placeholder="Allergies" value={profileForm.allergies} onChange={(e) => setProfileForm({ ...profileForm, allergies: e.target.value })} className="h-9 rounded-xl border px-3" />
                  <input placeholder="Emergency Contact" value={profileForm.emergencyContact} onChange={(e) => setProfileForm({ ...profileForm, emergencyContact: e.target.value })} className="h-9 rounded-xl border px-3" />
                  <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white sm:col-span-2">Save Health Profile</button>
                </form>
              </div>
              <div className="glass-card p-5">
                <h3 className="mb-3 text-sm font-extrabold">Hospital Experience & Care Feedback</h3>
                <form onSubmit={handleSubmitFeedback} className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <input required placeholder="Department" value={fbForm.department} onChange={(e) => setFbForm({ ...fbForm, department: e.target.value })} className="h-9 rounded-xl border px-3" />
                  <select value={fbForm.rating} onChange={(e) => setFbForm({ ...fbForm, rating: Number(e.target.value) })} className="h-9 rounded-xl border bg-white px-3">
                    {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{r} / 5 Stars</option>)}
                  </select>
                  <input required placeholder="Share your experience..." value={fbForm.comment} onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })} className="h-9 rounded-xl border px-3 sm:col-span-2" />
                  <button type="submit" className="h-9 rounded-xl bg-emerald-600 font-bold text-white sm:col-span-2">Submit Feedback</button>
                </form>
              </div>
            </div>
          )}

          <div className="glass-card overflow-x-auto p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold">Unified Patient Registry ({patients.length})</h3>
              <div className="flex gap-2">
                <input placeholder="Search MRN, name, phone..." value={q} onChange={(e) => setQ(e.target.value)} className="h-8 rounded-lg border px-3" />
                <button type="button" onClick={load} className="rounded-lg border px-3 font-bold">Search</button>
              </div>
            </div>
            <table className="w-full text-left">
              <thead><tr className="border-b text-slate-500"><th className="py-2">MRN</th><th>Name</th><th>Gender</th><th>Blood</th><th>Phone</th><th>Allergies</th></tr></thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id} className="border-b border-slate-100">
                    <td className="py-2 font-mono font-bold text-sky-700">{p.mrn}</td>
                    <td className="font-bold">{p.firstName} {p.lastName}</td>
                    <td>{p.gender}</td>
                    <td>{p.bloodGroup || '-'}</td>
                    <td>{p.phone}</td>
                    <td>{p.allergies || 'None'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {mode === 'book' && (
        <div className="glass-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">Search Doctors & Book Live Time Slots</h3>
            <div className="flex gap-2">
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 rounded-xl border px-3" />
              <input placeholder="Reason for visit..." value={reason} onChange={(e) => setReason(e.target.value)} className="h-9 rounded-xl border px-3" />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {doctors.map((d) => (
              <div key={d.id} className="rounded-2xl border border-slate-100 bg-white p-4">
                <p className="font-bold text-slate-900">{d.name}</p>
                <p className="text-slate-500">{d.specialization} · {d.departmentName} · ₹{d.consultationFee}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {d.slots.map((s: any) => (
                    <button
                      key={s.time}
                      type="button"
                      disabled={!s.available}
                      onClick={() => handleBookSlot(d, s.iso)}
                      className={`rounded-lg border px-2 py-1 text-[11px] font-bold ${
                        s.available ? 'border-sky-200 text-sky-700 hover:bg-sky-600 hover:text-white' : 'bg-slate-100 text-slate-400 line-through'
                      }`}
                    >
                      {s.time}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="glass-card p-5">
        <h3 className="mb-3 text-sm font-extrabold">Synchronized Appointments & Token Queue ({appointments.length})</h3>
        <div className="space-y-2">
          {appointments.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
              <div>
                <p className="font-bold">{a.appointmentNo} · Token #{a.tokenNumber} · {a.patient?.firstName} {a.patient?.lastName} ({a.patient?.mrn})</p>
                <p className="text-[11px] text-slate-500">Dr. {a.doctor?.user?.firstName} {a.doctor?.user?.lastName} · {a.department?.name} · {a.reason}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-bold text-sky-700">{a.status}</span>
                {user?.role !== 'PATIENT' && a.status === 'SCHEDULED' && (
                  <button type="button" onClick={() => handleStatus(a.id, 'CHECKED_IN')} className="rounded-lg bg-cyan-600 px-2.5 py-1 font-bold text-white">Check-In</button>
                )}
                {user?.role === 'DOCTOR' && a.status === 'CHECKED_IN' && (
                  <button type="button" onClick={() => handleStatus(a.id, 'IN_CONSULTATION')} className="rounded-lg bg-sky-600 px-2.5 py-1 font-bold text-white">Start Consult</button>
                )}
                {['SCHEDULED', 'CONFIRMED'].includes(a.status) && (
                  <button type="button" onClick={() => handleStatus(a.id, 'CANCELLED')} className="rounded-lg border border-rose-200 px-2.5 py-1 font-bold text-rose-600">Cancel</button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ClinicalConsultNurseIpdModule({ section }: { section: 'consult' | 'nurse' | 'ipd-beds' | 'emergency' }) {
  const user = useAuthStore((s) => s.user);
  const syncTick = useAuthStore((s) => s.syncTick);
  const [patients, setPatients] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [wards, setWards] = useState<any[]>([]);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [emergencies, setEmergencies] = useState<any[]>([]);
  const [msg, setMsg] = useState('');

  const [consult, setConsult] = useState({ patientId: '', symptoms: '', notes: '', diagnosis: '', treatmentPlan: '', medicineId: '', dosage: '500mg', frequency: '1-0-1', quantity: 10 });
  const [vitals, setVitals] = useState({ patientId: '', bpSystolic: 120, bpDiastolic: 80, pulse: 74, temperature: 36.8, spo2: 98 });
  const [admitForm, setAdmitForm] = useState({ patientId: '', attendingDoctorId: '', bedId: '', diagnosis: 'Inpatient Monitoring' });
  const [emgForm, setEmgForm] = useState({ patientId: '', walkInName: '', triageLevel: 'URGENT', chiefComplaint: '', assignedDoctor: 'Dr. Elena Vance' });

  const load = () => {
    smartApi.listPatients().then((d) => {
      setPatients(d.patients || []);
      if (d.patients?.[0]) {
        const pid = d.patients[0].id;
        setConsult((c) => ({ ...c, patientId: c.patientId || pid }));
        setVitals((v) => ({ ...v, patientId: v.patientId || pid }));
        setAdmitForm((a) => ({ ...a, patientId: a.patientId || pid }));
        setEmgForm((em) => ({ ...em, patientId: em.patientId || pid }));
      }
    }).catch(() => {});
    if (section === 'consult') {
      smartApi.listPharmacy().then((d) => {
        setMedicines(d.medicines || []);
        if (d.medicines?.[0]) setConsult((c) => ({ ...c, medicineId: c.medicineId || d.medicines[0].id }));
      }).catch(() => {});
    }
    if (section === 'ipd-beds') {
      smartApi.listWardsBeds().then((d) => {
        setWards(d.wards || []);
        const avail = (d.wards || []).flatMap((w: any) => w.beds).find((b: any) => b.status === 'AVAILABLE');
        if (avail) setAdmitForm((a) => ({ ...a, bedId: a.bedId || avail.id }));
      }).catch(() => {});
      smartApi.listAdmissions().then((d) => setAdmissions(d.admissions || [])).catch(() => {});
      smartApi.listDoctors().then((d) => {
        if (d.doctors?.[0]) setAdmitForm((a) => ({ ...a, attendingDoctorId: a.attendingDoctorId || d.doctors[0].id }));
      }).catch(() => {});
    }
    if (section === 'emergency') smartApi.listEmergencies().then((d) => setEmergencies(d.cases || [])).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [section, syncTick]);

  const handleSaveConsult = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.saveConsultation({
        patientId: consult.patientId,
        symptoms: consult.symptoms,
        notes: consult.notes,
        diagnosis: consult.diagnosis,
        treatmentPlan: consult.treatmentPlan,
        rxItems: consult.medicineId ? [{ medicineId: consult.medicineId, dosage: consult.dosage, frequency: consult.frequency, quantity: Number(consult.quantity) }] : [],
      });
      setMsg(res.prescription ? `Consultation + Rx ${res.prescription.rxNumber} sent to Pharmacy.` : 'Consultation saved.');
      setConsult({ ...consult, symptoms: '', notes: '', diagnosis: '', treatmentPlan: '' });
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.saveNursingEntry({ entryType: 'VITALS', ...vitals });
      setMsg('Vital signs synced to Doctor chart.');
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleAdmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.createAdmission(admitForm);
      setMsg(`Admitted ${res.admission.admissionNo} & bed locked.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleDischarge = async (admId: string) => {
    try {
      await smartApi.dischargeAdmission(admId, { doctorApproved: true, billingCleared: true, summaryText: 'Clinically stable discharge summary.' });
      setMsg('Discharged & bed released to CLEANING.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleCreateEmergency = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.createEmergency(emgForm);
      setMsg(`Emergency case ${res.case.caseNo} triaged.`);
      setEmgForm({ ...emgForm, walkInName: '', chiefComplaint: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleEmergencyStatus = async (c: any, status: string) => {
    try {
      await smartApi.updateEmergency(c.id, { status });
      setMsg(`Emergency case ${c.caseNo} marked ${status}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2 font-bold text-sky-900">{msg}</div>}

      {section === 'consult' && (
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Doctor Consultation, Diagnosis & E-Prescription</h3>
          <form onSubmit={handleSaveConsult} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select value={consult.patientId} onChange={(e) => setConsult({ ...consult, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
            <input required placeholder="Symptoms" value={consult.symptoms} onChange={(e) => setConsult({ ...consult, symptoms: e.target.value })} className="h-9 rounded-xl border px-3" />
            <input required placeholder="Clinical Notes" value={consult.notes} onChange={(e) => setConsult({ ...consult, notes: e.target.value })} className="h-9 rounded-xl border px-3" />
            <input required placeholder="Primary Diagnosis" value={consult.diagnosis} onChange={(e) => setConsult({ ...consult, diagnosis: e.target.value })} className="h-9 rounded-xl border px-3" />
            <input required placeholder="Treatment Plan" value={consult.treatmentPlan} onChange={(e) => setConsult({ ...consult, treatmentPlan: e.target.value })} className="h-9 rounded-xl border px-3 sm:col-span-2" />
            <select value={consult.medicineId} onChange={(e) => setConsult({ ...consult, medicineId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
              {medicines.map((m) => <option key={m.id} value={m.id}>{m.brandName} ({m.strength})</option>)}
            </select>
            <input placeholder="Dosage & Frequency (500mg · 1-0-1)" value={consult.frequency} onChange={(e) => setConsult({ ...consult, frequency: e.target.value })} className="h-9 rounded-xl border px-3" />
            <button type="submit" className="h-10 rounded-xl bg-sky-600 font-bold text-white sm:col-span-2">Save Consultation & Issue E-Rx</button>
          </form>
        </div>
      )}

      {section === 'nurse' && (
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Record Nursing Vital Signs</h3>
          <form onSubmit={handleSaveVitals} className="grid grid-cols-2 gap-3 sm:grid-cols-6">
            <select value={vitals.patientId} onChange={(e) => setVitals({ ...vitals, patientId: e.target.value })} className="col-span-2 h-9 rounded-xl border bg-white px-3">
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
            <input type="number" placeholder="BP Sys" value={vitals.bpSystolic} onChange={(e) => setVitals({ ...vitals, bpSystolic: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
            <input type="number" placeholder="BP Dia" value={vitals.bpDiastolic} onChange={(e) => setVitals({ ...vitals, bpDiastolic: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
            <input type="number" placeholder="Pulse" value={vitals.pulse} onChange={(e) => setVitals({ ...vitals, pulse: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
            <input type="number" placeholder="SpO2 %" value={vitals.spo2} onChange={(e) => setVitals({ ...vitals, spo2: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
            <button type="submit" className="col-span-2 h-9 rounded-xl bg-teal-600 font-bold text-white sm:col-span-6">Save Vitals to Chart</button>
          </form>
        </div>
      )}

      {section === 'ipd-beds' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Admit Inpatient & Lock Bed</h3>
            <form onSubmit={handleAdmit} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select value={admitForm.patientId} onChange={(e) => setAdmitForm({ ...admitForm, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
              </select>
              <select value={admitForm.bedId} onChange={(e) => setAdmitForm({ ...admitForm, bedId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {wards.flatMap((w) => w.beds).filter((b) => b.status === 'AVAILABLE').map((b: any) => <option key={b.id} value={b.id}>{b.bedNumber} (₹{b.dailyRate}/d)</option>)}
              </select>
              <input required placeholder="Admission Diagnosis" value={admitForm.diagnosis} onChange={(e) => setAdmitForm({ ...admitForm, diagnosis: e.target.value })} className="h-9 rounded-xl border px-3" />
              <button type="submit" className="h-9 rounded-xl bg-violet-600 font-bold text-white">Admit Patient</button>
            </form>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {wards.map((w) => (
              <div key={w.id} className="glass-card p-4">
                <h4 className="mb-2 font-extrabold">{w.name} ({w.wardType})</h4>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {w.beds.map((b: any) => (
                    <div key={b.id} className="rounded-xl border border-slate-100 bg-white p-2 text-center">
                      <p className="font-bold">{b.bedNumber}</p>
                      <span className={`text-[10px] font-bold ${b.status === 'AVAILABLE' ? 'text-emerald-700' : 'text-rose-600'}`}>{b.status}</span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">IPD Admissions ({admissions.length})</h3>
            <div className="space-y-2">
              {admissions.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                  <span><strong>{a.admissionNo}</strong> · {a.patient?.firstName} {a.patient?.lastName} · Bed {a.bed?.bedNumber} · {a.diagnosis}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-purple-50 px-2.5 py-0.5 font-bold text-purple-700">{a.status}</span>
                    {a.status !== 'DISCHARGED' && ['DOCTOR', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'].includes(user?.role || '') && (
                      <button type="button" onClick={() => handleDischarge(a.id)} className="rounded-lg bg-sky-600 px-3 py-1 font-bold text-white">Approve Discharge</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {section === 'emergency' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Register Emergency Triage Intake</h3>
            <form onSubmit={handleCreateEmergency} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <select value={emgForm.patientId} onChange={(e) => setEmgForm({ ...emgForm, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                <option value="">Walk-In Unknown Patient</option>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
              </select>
              <select value={emgForm.triageLevel} onChange={(e) => setEmgForm({ ...emgForm, triageLevel: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                <option value="RESUSCITATION">RESUSCITATION</option>
                <option value="EMERGENT">EMERGENT</option>
                <option value="URGENT">URGENT</option>
                <option value="LESS_URGENT">LESS_URGENT</option>
              </select>
              <input required placeholder="Chief Complaint" value={emgForm.chiefComplaint} onChange={(e) => setEmgForm({ ...emgForm, chiefComplaint: e.target.value })} className="h-9 rounded-xl border px-3 sm:col-span-2" />
              <button type="submit" className="h-9 rounded-xl bg-rose-600 font-bold text-white">Triage Intake</button>
            </form>
          </div>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Emergency Triage Board ({emergencies.length})</h3>
            <div className="space-y-2">
              {emergencies.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-100 bg-white p-3">
                  <div>
                    <p className="font-bold text-rose-700">{c.caseNo} [{c.triageLevel}]</p>
                    <p className="text-slate-600">{c.chiefComplaint} · Doctor: {c.assignedDoctor}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 font-bold text-rose-700">{c.status}</span>
                    {c.status === 'TRIAGED' && (
                      <button type="button" onClick={() => handleEmergencyStatus(c, 'IN_TREATMENT')} className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white">Start Treatment</button>
                    )}
                    {c.status === 'IN_TREATMENT' && (
                      <button type="button" onClick={() => handleEmergencyStatus(c, 'DISCHARGED')} className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white">Discharge ER</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
