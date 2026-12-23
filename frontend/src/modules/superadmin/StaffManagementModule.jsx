import { useCallback, useEffect, useState } from 'react';
import { Activity, Edit3, Plus, Search, UserCheck, Users, UserX } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { ROLE_META, USER_ROLES } from '../../utilities/roles';
import { formatDateTime } from '../../utilities/formatters';

const STAFF_ROLES = Object.values(USER_ROLES).filter(
  (r) => r !== USER_ROLES.PATIENT && r !== USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT
);

const INITIAL_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  phone: '',
  role: USER_ROLES.DOCTOR,
  password: '',
  departmentId: '',
  specializationId: '',
  specialization: '',
  designation: '',
  qualification: '',
  licenseNumber: '',
  consultationFee: '',
  shiftPattern: 'DAY',
  isAvailable: true,
};

export function StaffManagementModule() {
  const { addToast } = useToast();
  const [staff, setStaff] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(INITIAL_FORM);
  const [editTarget, setEditTarget] = useState(null);
  const [activityTarget, setActivityTarget] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [staffList, deptData] = await Promise.all([
        erpService.listStaff({ q: search.trim(), role: roleFilter, departmentId: deptFilter }),
        erpService.listDepartmentsFull(),
      ]);
      setStaff(staffList);
      setDepartments(deptData.departments || []);
      setSpecializations(deptData.specializations || []);
    } catch (err) {
      addToast({ title: 'Load Staff Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, deptFilter, addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createStaff({
        ...createForm,
        username: createForm.username.trim() || undefined,
        departmentId: createForm.departmentId || null,
        specializationId: createForm.specializationId || null,
        consultationFee: createForm.consultationFee ? Number(createForm.consultationFee) : null,
      });
      addToast({ title: 'Staff Added', message: `${createForm.firstName} ${createForm.lastName} registered.`, tone: 'success' });
      setCreateOpen(false);
      setCreateForm(INITIAL_FORM);
      await loadData();
    } catch (err) {
      addToast({ title: 'Create Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editTarget) return;
    setBusy(true);
    try {
      await erpService.updateStaff(editTarget.id, {
        firstName: editTarget.firstName,
        lastName: editTarget.lastName,
        phone: editTarget.phone || '',
        role: editTarget.role,
        departmentId: editTarget.departmentId || null,
        specializationId: editTarget.specializationId || null,
        specialization: editTarget.specialization || '',
        designation: editTarget.designation,
        qualification: editTarget.qualification || '',
        shiftPattern: editTarget.shiftPattern || 'DAY',
        isAvailable: Boolean(editTarget.isAvailable),
      });
      addToast({ title: 'Staff Updated', message: `Saved ${editTarget.firstName} ${editTarget.lastName}.`, tone: 'success' });
      setEditTarget(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const toggleStatus = async (s) => {
    if (!window.confirm(`${s.isActive ? 'Deactivate' : 'Activate'} ${s.firstName} ${s.lastName}?`)) return;
    try {
      await erpService.updateUserStatus(s.id, !s.isActive);
      addToast({
        title: s.isActive ? 'Staff Deactivated' : 'Staff Activated',
        message: `${s.email} status updated.`,
        tone: s.isActive ? 'warning' : 'success',
      });
      await loadData();
    } catch (err) {
      addToast({ title: 'Action Denied', message: err.message, tone: 'error' });
    }
  };

  const openActivity = async (s) => {
    setActivityTarget(s);
    try {
      setActivityLogs(await erpService.getStaffActivity(s.id));
    } catch {
      setActivityLogs([]);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Users className="h-6 w-6 text-[#2563EB]" />
            Hospital Staff & Workforce Management
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Manage doctors, nurses, and staff profiles, departments, specializations, availability, shifts, and activity.
          </p>
        </div>
        <Button icon={Plus} size="sm" onClick={() => setCreateOpen(true)}>
          Add Staff Member
        </Button>
      </div>

      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, email, username, or employee code..."
              className="h-10 w-full rounded-lg border border-[#E8EAED] pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                <th className="py-2.5 pr-3">Employee & Contact</th>
                <th className="py-2.5 pr-3">Role / Designation</th>
                <th className="py-2.5 pr-3">Department & Spec.</th>
                <th className="py-2.5 pr-3">Shift / Availability</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={5} className="py-6 text-center text-[#626A73]">Loading staff records...</td></tr>
              ) : staff.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-[#626A73]">No staff match current filters.</td></tr>
              ) : (
                staff.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold">{s.firstName} {s.lastName} {s.staffProfile?.employeeCode ? `(${s.staffProfile.employeeCode})` : ''}</p>
                      <p className="text-[11px] text-[#626A73]">{s.email}{s.phone ? ` • ${s.phone}` : ''}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge tone="teal">{s.role}</Badge>
                      <p className="mt-1 text-[11px] text-[#626A73]">{s.staffProfile?.designation || 'Hospital Staff'}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p>{s.staffProfile?.department?.name || 'Unassigned'}</p>
                      <p className="text-[11px] text-[#626A73]">{s.staffProfile?.specializationRef?.name || s.staffProfile?.specialization || '—'}</p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap gap-1">
                        <Badge tone={s.isActive ? 'success' : 'rose'}>{s.isActive ? 'Active' : 'Inactive'}</Badge>
                        <Badge tone={s.staffProfile?.isAvailable !== false ? 'brand' : 'amber'}>
                          {s.staffProfile?.isAvailable !== false ? 'Available' : 'Off-Duty'}
                        </Badge>
                      </div>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          icon={Edit3}
                          onClick={() =>
                            setEditTarget({
                              id: s.id,
                              firstName: s.firstName,
                              lastName: s.lastName,
                              phone: s.phone || '',
                              role: s.role,
                              departmentId: s.staffProfile?.departmentId || '',
                              specializationId: s.staffProfile?.specializationId || '',
                              specialization: s.staffProfile?.specialization || '',
                              designation: s.staffProfile?.designation || s.role,
                              qualification: s.staffProfile?.qualification || '',
                              shiftPattern: s.staffProfile?.shiftPattern || 'DAY',
                              isAvailable: s.staffProfile?.isAvailable !== false,
                            })
                          }
                        >
                          Edit
                        </Button>
                        <Button size="sm" variant="outline" icon={Activity} onClick={() => openActivity(s)}>
                          Activity
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={s.isActive ? UserX : UserCheck}
                          onClick={() => toggleStatus(s)}
                        >
                          {s.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Add Hospital Staff Member">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="First Name" value={createForm.firstName} onChange={(e) => setCreateForm((p) => ({ ...p, firstName: e.target.value }))} required />
            <Input label="Last Name" value={createForm.lastName} onChange={(e) => setCreateForm((p) => ({ ...p, lastName: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input type="email" label="Hospital Email" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} required />
            <Input label="Username (Optional)" value={createForm.username} onChange={(e) => setCreateForm((p) => ({ ...p, username: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Designation" placeholder="e.g. Consultant Physician" value={createForm.designation} onChange={(e) => setCreateForm((p) => ({ ...p, designation: e.target.value }))} required />
            <Input label="Phone" value={createForm.phone} onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Role</label>
              <select value={createForm.role} onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Department</label>
              <select value={createForm.departmentId} onChange={(e) => setCreateForm((p) => ({ ...p, departmentId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="">Unassigned</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Specialization</label>
              <select value={createForm.specializationId} onChange={(e) => setCreateForm((p) => ({ ...p, specializationId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="">None / General</option>
                {specializations.map((sp) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
              </select>
            </div>
            <Input type="password" label="Initial Password (min 8)" value={createForm.password} onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Staff Member</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editTarget)} onClose={() => setEditTarget(null)} title="Edit Staff Profile">
        {editTarget && (
          <form onSubmit={handleUpdate} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={editTarget.firstName} onChange={(e) => setEditTarget((p) => ({ ...p, firstName: e.target.value }))} required />
              <Input label="Last Name" value={editTarget.lastName} onChange={(e) => setEditTarget((p) => ({ ...p, lastName: e.target.value }))} required />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Designation" value={editTarget.designation} onChange={(e) => setEditTarget((p) => ({ ...p, designation: e.target.value }))} required />
              <Input label="Phone" value={editTarget.phone} onChange={(e) => setEditTarget((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Department</label>
                <select value={editTarget.departmentId} onChange={(e) => setEditTarget((p) => ({ ...p, departmentId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                  <option value="">Unassigned</option>
                  {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Shift & Duty Availability</label>
                <select value={editTarget.shiftPattern} onChange={(e) => setEditTarget((p) => ({ ...p, shiftPattern: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                  <option value="DAY">DAY Shift</option>
                  <option value="EVENING">EVENING Shift</option>
                  <option value="NIGHT">NIGHT Shift</option>
                </select>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={Boolean(editTarget.isAvailable)} onChange={(e) => setEditTarget((p) => ({ ...p, isAvailable: e.target.checked }))} />
              Available for consultations / duty assignment
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditTarget(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy}>Update Staff</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(activityTarget)} onClose={() => setActivityTarget(null)} title={activityTarget ? `Activity: ${activityTarget.firstName} ${activityTarget.lastName}` : 'Activity'}>
        <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
          {activityLogs.length === 0 ? (
            <p className="text-[#626A73]">No recent audit logs for this staff member.</p>
          ) : (
            activityLogs.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                <span><strong className="text-[#2563EB]">{l.action}</strong> • {l.resource}</span>
                <span className="text-[11px] text-[#626A73]">{formatDateTime(l.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
