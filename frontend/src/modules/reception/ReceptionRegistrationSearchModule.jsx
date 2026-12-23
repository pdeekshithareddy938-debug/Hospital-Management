import { useCallback, useEffect, useState } from 'react';
import { Download, Edit3, Printer, QrCode, Search, UserPlus } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { downloadCsv, formatDateOnly, formatDateTime } from '../../utilities/formatters';

const EMPTY_REG = {
  firstName: '',
  lastName: '',
  dateOfBirth: '1994-01-01',
  gender: 'FEMALE',
  phone: '',
  email: '',
  address: '',
  bloodGroup: '',
  emergencyContact: '',
  emergencyPhone: '',
  allergies: '',
  consentSigned: true,
};

export function ReceptionRegistrationSearchModule({ mode = 'registration' }) {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [regForm, setRegForm] = useState(EMPTY_REG);
  const [duplicateAlert, setDuplicateAlert] = useState('');
  const [createdSlip, setCreatedSlip] = useState(null);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [editTarget, setEditTarget] = useState(null);

  const loadPatients = useCallback(async (q = '') => {
    setLoading(true);
    try {
      setPatients(await erpService.listPatients(q));
    } catch (err) {
      addToast({ title: 'Search Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const handleRegister = async (e, allowDuplicate = false) => {
    if (e) e.preventDefault();
    setSaving(true);
    setDuplicateAlert('');
    try {
      const res = await erpService.createPatient({
        ...regForm,
        email: regForm.email.trim() || null,
        bloodGroup: regForm.bloodGroup.trim() || null,
        allowDuplicate,
      });
      const pat = res.data?.patient;
      addToast({ title: 'Patient Registered', message: `Assigned Patient ID ${pat.mrn}.`, tone: 'success' });
      setCreatedSlip(pat);
      setRegForm(EMPTY_REG);
      await loadPatients(query);
    } catch (err) {
      if (err.status === 409 && err.details?.duplicate) {
        setDuplicateAlert(err.message);
      } else {
        addToast({ title: 'Registration Error', message: err.message, tone: 'error' });
      }
    } finally {
      setSaving(false);
    }
  };

  const openProfile = async (id) => {
    try {
      setSelectedPatient(await erpService.getPatient(id));
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setSaving(true);
    try {
      await erpService.updatePatient(editTarget.id, {
        firstName: editTarget.firstName,
        lastName: editTarget.lastName,
        phone: editTarget.phone,
        email: editTarget.email || null,
        address: editTarget.address || null,
        emergencyContact: editTarget.emergencyContact || null,
        emergencyPhone: editTarget.emergencyPhone || null,
        bloodGroup: editTarget.bloodGroup || null,
      });
      addToast({ title: 'Profile Updated', message: `Saved ${editTarget.mrn}.`, tone: 'success' });
      setEditTarget(null);
      await loadPatients(query);
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const downloadSlip = (pat) => {
    downloadCsv(`micro360_${pat.mrn}_registration.csv`, [{
      PatientID: pat.mrn,
      QRToken: pat.qrToken,
      FullName: `${pat.firstName} ${pat.lastName}`,
      DOB: formatDateOnly(pat.dateOfBirth),
      Gender: pat.gender,
      Phone: pat.phone,
      Email: pat.email || '-',
      BloodGroup: pat.bloodGroup || '-',
      RegisteredAt: formatDateTime(pat.createdAt),
    }]);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {mode === 'search' ? <Search className="h-6 w-6 text-[#2563EB]" /> : <UserPlus className="h-6 w-6 text-[#2563EB]" />}
            {mode === 'search' ? 'Patient Search & Front Desk Records' : 'Front Desk Patient Registration'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            {mode === 'search'
              ? 'Search by Patient ID (MRN), Full Name, Mobile Number, or Appointment ID. Clinical EHR details remain protected.'
              : 'Register patients with atomic Patient ID generation, duplicate prevention, and printable registration slips.'}
          </p>
        </div>
      </div>

      {mode === 'registration' && (
        <Card title="New Patient Registration Form">
          {duplicateAlert && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
              <span className="font-semibold">{duplicateAlert}</span>
              <Button size="sm" variant="outline" onClick={() => handleRegister(null, true)}>
                Confirm & Register Anyway
              </Button>
            </div>
          )}

          {createdSlip && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-900">
              <div>
                <p className="font-bold">Registration Complete • Patient ID: {createdSlip.mrn}</p>
                <p>{createdSlip.firstName} {createdSlip.lastName} • Registered {formatDateTime(createdSlip.createdAt)}</p>
              </div>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" icon={Download} onClick={() => downloadSlip(createdSlip)}>Download Card</Button>
                <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print Slip</Button>
              </div>
            </div>
          )}

          <form onSubmit={(e) => handleRegister(e, false)} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input id="rec-fn" label="First Name" required value={regForm.firstName} onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })} />
            <Input id="rec-ln" label="Last Name" required value={regForm.lastName} onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })} />
            <Input id="rec-dob" type="date" label="Date of Birth" required value={regForm.dateOfBirth} onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })} />
            <div>
              <label className="mb-1 block text-xs font-semibold">Gender</label>
              <select value={regForm.gender} onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
            </div>
            <Input id="rec-phone" label="Mobile Number" required value={regForm.phone} onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })} />
            <Input id="rec-email" type="email" label="Email (Optional)" value={regForm.email} onChange={(e) => setRegForm({ ...regForm, email: e.target.value })} />
            <Input id="rec-bg" label="Blood Group (Optional)" placeholder="O+" value={regForm.bloodGroup} onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })} />
            <Input id="rec-ec" label="Emergency Contact Name" value={regForm.emergencyContact} onChange={(e) => setRegForm({ ...regForm, emergencyContact: e.target.value })} />
            <Input id="rec-ep" label="Emergency Contact Number" value={regForm.emergencyPhone} onChange={(e) => setRegForm({ ...regForm, emergencyPhone: e.target.value })} />
            <Input id="rec-addr" label="Residential Address" className="sm:col-span-2" value={regForm.address} onChange={(e) => setRegForm({ ...regForm, address: e.target.value })} />
            <Input id="rec-med" label="Intake Notes / Allergies" value={regForm.allergies} onChange={(e) => setRegForm({ ...regForm, allergies: e.target.value })} />
            <div className="sm:col-span-3 flex items-center justify-between pt-2">
              <label className="inline-flex items-center gap-2 text-xs">
                <input type="checkbox" checked={Boolean(regForm.consentSigned)} onChange={(e) => setRegForm({ ...regForm, consentSigned: e.target.checked })} />
                Registration Consent Verified
              </label>
              <Button type="submit" loading={saving} icon={UserPlus}>Register Patient & Generate ID</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Search Registered Patients">
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Patient ID (MRN), Name, Phone, or Appointment ID..."
              className="h-10 w-full rounded-lg border border-[#E8EAED] pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <Button variant="outline" onClick={() => loadPatients(query)}>Search</Button>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-[#626A73]">Loading registered patients...</p>
        ) : patients.length === 0 ? (
          <p className="py-6 text-center text-xs text-[#626A73]">No matching patient records found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                  <th className="py-2.5 pr-3">Patient ID</th>
                  <th className="py-2.5 pr-3">Full Name</th>
                  <th className="py-2.5 pr-3">Phone</th>
                  <th className="py-2.5 pr-3">Registered On</th>
                  <th className="py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-[#2563EB]">{p.mrn}</td>
                    <td className="py-2.5 pr-3 font-medium">{p.firstName} {p.lastName} ({p.gender})</td>
                    <td className="py-2.5 pr-3">{p.phone}</td>
                    <td className="py-2.5 pr-3 text-[#626A73]">{formatDateOnly(p.createdAt)}</td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openProfile(p.id)}>View Details</Button>
                        <Button size="sm" variant="outline" icon={Edit3} onClick={() => setEditTarget({ ...p })}>Edit</Button>
                        <Button size="sm" variant="outline" icon={Download} onClick={() => downloadSlip(p)}>Slip</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title={selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName}` : ''}
        subtitle={selectedPatient ? `Patient ID: ${selectedPatient.mrn} • Reception View (EHR Protected)` : ''}
      >
        {selectedPatient && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3 dark:border-slate-700 dark:bg-[#0B1320]">
              <div>
                <p className="font-semibold">Patient ID & QR Token</p>
                <p className="font-mono text-[#2563EB]">{selectedPatient.qrToken}</p>
              </div>
              <QrCode className="h-7 w-7 text-[#183B56] dark:text-sky-300" />
            </div>
            <p><strong>DOB:</strong> {formatDateOnly(selectedPatient.dateOfBirth)} • <strong>Phone:</strong> {selectedPatient.phone}</p>
            <p><strong>Emergency Contact:</strong> {selectedPatient.emergencyContact || '-'} ({selectedPatient.emergencyPhone || '-'})</p>
            <div className="rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-800">
              <p className="font-semibold mb-1">Appointments ({selectedPatient.appointments?.length || 0})</p>
              {(selectedPatient.appointments || []).slice(0, 4).map((a) => (
                <p key={a.id} className="text-[11px] text-[#626A73]">
                  {a.appointmentNo} (Token #{a.tokenNumber}) • {a.department?.name} • <Badge tone="brand">{a.status}</Badge>
                </p>
              ))}
            </div>
            <div className="rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-800">
              <p className="font-semibold mb-1">Admissions ({selectedPatient.admissions?.length || 0})</p>
              {(selectedPatient.admissions || []).slice(0, 3).map((adm) => (
                <p key={adm.id} className="text-[11px] text-[#626A73]">
                  {adm.admissionNo} • Bed {adm.bed?.bedNumber || '-'} • <Badge tone="teal">{adm.status}</Badge>
                </p>
              ))}
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Edit Permitted Demographic Info">
        {editTarget && (
          <form onSubmit={handleEditSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={editTarget.firstName} onChange={(e) => setEditTarget((p) => ({ ...p, firstName: e.target.value }))} required />
              <Input label="Last Name" value={editTarget.lastName} onChange={(e) => setEditTarget((p) => ({ ...p, lastName: e.target.value }))} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Phone" value={editTarget.phone} onChange={(e) => setEditTarget((p) => ({ ...p, phone: e.target.value }))} required />
              <Input label="Blood Group" value={editTarget.bloodGroup || ''} onChange={(e) => setEditTarget((p) => ({ ...p, bloodGroup: e.target.value }))} />
            </div>
            <Input label="Address" value={editTarget.address || ''} onChange={(e) => setEditTarget((p) => ({ ...p, address: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Emergency Contact" value={editTarget.emergencyContact || ''} onChange={(e) => setEditTarget((p) => ({ ...p, emergencyContact: e.target.value }))} />
              <Input label="Emergency Phone" value={editTarget.emergencyPhone || ''} onChange={(e) => setEditTarget((p) => ({ ...p, emergencyPhone: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={saving}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
