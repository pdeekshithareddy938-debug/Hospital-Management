import { useEffect, useState } from 'react';
import { QrCode, Search, UserPlus } from 'lucide-react';
import { erpService } from '../services/erpService';
import { useAuth } from '../context/AuthContext';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatDateOnly } from '../utilities/formatters';

export function PatientsModule() {
  const { sessionMode } = useAuth();
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [query, setQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState('');
  const [consentFilter, setConsentFilter] = useState('');
  const [editTarget, setEditTarget] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    dateOfBirth: '1992-01-01',
    gender: 'FEMALE',
    bloodGroup: 'O+',
    phone: '',
    email: '',
    address: '',
    emergencyContact: '',
    emergencyPhone: '',
    allergies: '',
    existingDiseases: '',
    consentSigned: true,
  });

  const load = async (search = '') => {
    if (sessionMode === 'sample_preview') {
      setPatients([
        {
          id: 'demo-pat-1',
          mrn: 'DEMO-PAT-0001',
          firstName: 'Sample',
          lastName: 'Patient',
          gender: 'FEMALE',
          bloodGroup: 'O+',
          phone: '+91-90000-00011',
          allergies: 'None recorded (Demo Preview)',
          consentSigned: true,
        },
      ]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const list = await erpService.listPatients(search);
      setPatients(list || []);
    } catch (err) {
      setLoadError(err.message || 'Unable to load patients.');
      addToast({ title: 'Load Patients Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [sessionMode]);

  const [duplicateAlert, setDuplicateAlert] = useState(null);

  const handleRegister = async (e, allowDuplicate = false) => {
    if (e) e.preventDefault();
    setSaving(true);
    setDuplicateAlert(null);
    try {
      const res = await erpService.createPatient({
        ...form,
        email: form.email?.trim() || null,
        bloodGroup: form.bloodGroup?.trim() || null,
        allowDuplicate,
      });
      const created = res?.data?.patient;
      addToast({ title: 'Patient Registered', message: created ? `Assigned Patient ID ${created.mrn}.` : 'Unified MRN & QR token created.', tone: 'success' });
      setModalOpen(false);
      setForm({
        firstName: '',
        lastName: '',
        dateOfBirth: '1992-01-01',
        gender: 'FEMALE',
        bloodGroup: 'O+',
        phone: '',
        email: '',
        address: '',
        emergencyContact: '',
        emergencyPhone: '',
        allergies: '',
        existingDiseases: '',
        consentSigned: true,
      });
      await load(query);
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

  const openChart = async (id) => {
    try {
      const full = await erpService.getPatient(id);
      setSelectedPatient(full);
    } catch (err) {
      addToast({ title: 'Access Error', message: err.message, tone: 'error' });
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
        bloodGroup: editTarget.bloodGroup || null,
        allergies: editTarget.allergies || null,
        consentSigned: Boolean(editTarget.consentSigned),
      });
      addToast({ title: 'Patient Updated', message: `Saved ${editTarget.mrn}.`, tone: 'success' });
      setEditTarget(null);
      await load(query);
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Patient Management (Unified MRN)</h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Centralized patient registry with QR identification, allergies, and longitudinal EHR.
          </p>
        </div>
        <Button icon={UserPlus} onClick={() => setModalOpen(true)}>
          Register Patient
        </Button>
      </div>

      <Card>
        <div className="mb-4 flex flex-wrap gap-2">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search MRN, name, or phone..."
              className="h-10 w-full rounded-lg border border-[#E8EAED] pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <Button variant="outline" onClick={() => load(query)}>
            Search
          </Button>
          <select value={genderFilter} onChange={(e) => setGenderFilter(e.target.value)} className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Genders</option>
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
            <option value="OTHER">Other</option>
          </select>
          <select value={consentFilter} onChange={(e) => setConsentFilter(e.target.value)} className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Status</option>
            <option value="signed">Consent Signed</option>
            <option value="pending">Pending Consent</option>
          </select>
        </div>

        {loading ? (
          <p className="py-8 text-center text-xs text-[#626A73]">Loading PostgreSQL patient records...</p>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700 dark:border-rose-900/40 dark:bg-rose-950/20">
            <p className="font-semibold">Error loading patients: {loadError}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => load(query)}>Retry</Button>
          </div>
        ) : patients.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#626A73]">No matching patient records found. Click &quot;Register Patient&quot; to add one.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8EAED] dark:border-slate-800">
            <table className="min-w-full divide-y divide-[#E8EAED] text-left text-xs dark:divide-slate-800">
              <thead className="bg-[#F7F8FA] dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3 font-semibold">MRN</th>
                  <th className="px-4 py-3 font-semibold">Patient</th>
                  <th className="px-4 py-3 font-semibold">Blood / Gender</th>
                  <th className="px-4 py-3 font-semibold">Phone</th>
                  <th className="px-4 py-3 font-semibold">Allergies</th>
                  <th className="px-4 py-3 font-semibold">Consent</th>
                  <th className="px-4 py-3 font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {patients
                  .filter((p) => {
                    if (genderFilter && p.gender !== genderFilter) return false;
                    if (consentFilter === 'signed' && !p.consentSigned) return false;
                    if (consentFilter === 'pending' && p.consentSigned) return false;
                    return true;
                  })
                  .map((p) => (
                  <tr key={p.id} className="hover:bg-[#F7F8FA] dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{p.mrn}</td>
                    <td className="px-4 py-3 font-medium">
                      {p.firstName} {p.lastName}
                    </td>
                    <td className="px-4 py-3">{p.bloodGroup || '—'} / {p.gender}</td>
                    <td className="px-4 py-3">{p.phone}</td>
                    <td className="px-4 py-3">{p.allergies || 'None recorded'}</td>
                    <td className="px-4 py-3">
                      <Badge tone={p.consentSigned ? 'teal' : 'amber'}>
                        {p.consentSigned ? 'Signed' : 'Pending'}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openChart(p.id)}>
                          Unified Chart
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => setEditTarget({ ...p })}>
                          Edit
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

      <Modal isOpen={modalOpen} onClose={() => { setModalOpen(false); setDuplicateAlert(null); }} title="New Patient Registration">
        {duplicateAlert && (
          <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <p className="font-semibold">{duplicateAlert}</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => handleRegister(null, true)}>
              Confirm & Register Anyway
            </Button>
          </div>
        )}
        <form onSubmit={(e) => handleRegister(e, false)} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input id="p-fn" label="First Name" required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
          <Input id="p-ln" label="Last Name" required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
          <Input id="p-dob" type="date" label="Date of Birth" required value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} />
          <div className="space-y-1.5">
            <label className="block text-xs font-medium">Gender</label>
            <select
              className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
              value={form.gender}
              onChange={(e) => setForm({ ...form, gender: e.target.value })}
            >
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
              <option value="OTHER">Other</option>
            </select>
          </div>
          <Input id="p-phone" label="Phone" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <Input id="p-email" type="email" label="Email (Optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <Input id="p-bg" label="Blood Group" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} />
          <Input id="p-ec" label="Emergency Contact Name" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} />
          <Input id="p-ep" label="Emergency Contact Phone" value={form.emergencyPhone} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} />
          <Input id="p-addr" label="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
          <Input id="p-allergy" label="Allergies" className="sm:col-span-2" value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save to PostgreSQL</Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title={selectedPatient ? `${selectedPatient.firstName} ${selectedPatient.lastName}` : ''}
        subtitle={selectedPatient ? `MRN: ${selectedPatient.mrn}` : ''}
      >
        {selectedPatient && (
          <div className="space-y-3 text-xs">
            <div className="flex items-center justify-between rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3 dark:border-slate-700 dark:bg-[#0B1320]">
              <div>
                <p className="font-semibold">Patient ID & QR Token</p>
                <p className="font-mono text-[11px] text-[#2563EB]">{selectedPatient.qrToken}</p>
              </div>
              <QrCode className="h-8 w-8 text-[#183B56] dark:text-sky-300" />
            </div>
            <p>DOB: {formatDateOnly(selectedPatient.dateOfBirth)} • Blood: {selectedPatient.bloodGroup || '—'}</p>
            <p>Allergies: {selectedPatient.allergies || 'None'} • History: {selectedPatient.existingDiseases || 'None'}</p>
            <div className="grid grid-cols-4 gap-2 pt-2 text-center">
              <div className="rounded-lg border p-2 dark:border-slate-700">
                <p className="font-bold text-base">{selectedPatient.appointments?.length || 0}</p>
                <p className="text-[10px] text-[#626A73]">Appointments</p>
              </div>
              <div className="rounded-lg border p-2 dark:border-slate-700">
                <p className="font-bold text-base">{selectedPatient.admissions?.length || 0}</p>
                <p className="text-[10px] text-[#626A73]">Admissions</p>
              </div>
              <div className="rounded-lg border p-2 dark:border-slate-700">
                <p className="font-bold text-base">{selectedPatient.labOrders?.length || 0}</p>
                <p className="text-[10px] text-[#626A73]">Lab Orders</p>
              </div>
              <div className="rounded-lg border p-2 dark:border-slate-700">
                <p className="font-bold text-base">{selectedPatient.invoices?.length || 0}</p>
                <p className="text-[10px] text-[#626A73]">Invoices</p>
              </div>
            </div>
            {(selectedPatient.admissions || []).length > 0 && (
              <div className="rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-800">
                <p className="font-semibold">Recent Admissions & Discharges</p>
                {selectedPatient.admissions.slice(0, 3).map((adm) => (
                  <p key={adm.id} className="text-[11px] text-[#626A73]">
                    {adm.admissionNo} • Bed {adm.bed?.bedNumber || '-'} • {adm.status}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Update Permitted Patient Details">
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
            <Input label="Allergies" value={editTarget.allergies || ''} onChange={(e) => setEditTarget((p) => ({ ...p, allergies: e.target.value }))} />
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={Boolean(editTarget.consentSigned)} onChange={(e) => setEditTarget((p) => ({ ...p, consentSigned: e.target.checked }))} />
              Consent Form Signed
            </label>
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
