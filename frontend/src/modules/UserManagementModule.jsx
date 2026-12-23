import { useCallback, useEffect, useState } from 'react';
import { Activity, KeyRound, Plus, Search, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { erpService } from '../services/erpService';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { ROLE_META, USER_ROLES } from '../utilities/roles';
import { formatDateTime } from '../utilities/formatters';

const EMPTY_CREATE = {
  firstName: '',
  lastName: '',
  email: '',
  username: '',
  phone: '',
  role: USER_ROLES.DOCTOR,
  password: '',
  branchId: '',
};

export function UserManagementModule() {
  const { addToast } = useToast();
  const [users, setUsers] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(EMPTY_CREATE);
  const [editUser, setEditUser] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState('');
  const [rolesMatrix, setRolesMatrix] = useState([]);
  const [selectedRole, setSelectedRole] = useState('');
  const [permText, setPermText] = useState('');
  const [activityTarget, setActivityTarget] = useState(null);
  const [activityLogs, setActivityLogs] = useState([]);
  const [busy, setBusy] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [u, b, rm] = await Promise.all([
        erpService.listUsers({ q: search.trim(), role: roleFilter, isActive: statusFilter }),
        erpService.listBranches(),
        erpService.listRolesMatrix().catch(() => []),
      ]);
      setUsers(u);
      setBranches(b);
      setRolesMatrix(rm);
      if (rm.length > 0 && !selectedRole) {
        setSelectedRole(rm[0].role);
        setPermText((rm[0].permissions || []).join(', '));
      }
      if (b.length > 0 && !createForm.branchId) {
        setCreateForm((prev) => ({ ...prev, branchId: b[0].id }));
      }
    } catch (err) {
      addToast({ title: 'User Load Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [search, roleFilter, statusFilter, addToast, createForm.branchId, selectedRole]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createUser({
        ...createForm,
        username: createForm.username.trim() || undefined,
      });
      addToast({ title: 'User Provisioned', message: `Created ${createForm.email} (${createForm.role}).`, tone: 'success' });
      setCreateOpen(false);
      setCreateForm({ ...EMPTY_CREATE, branchId: branches[0]?.id || '' });
      await loadData();
    } catch (err) {
      addToast({ title: 'Create Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleEditSave = async (e) => {
    e.preventDefault();
    if (!editUser) return;
    setBusy(true);
    try {
      await erpService.updateUser(editUser.id, {
        firstName: editUser.firstName,
        lastName: editUser.lastName,
        username: editUser.username || undefined,
        phone: editUser.phone || undefined,
        role: editUser.role,
        branchId: editUser.branchId || null,
      });
      addToast({ title: 'User Updated', message: `Updated ${editUser.email}.`, tone: 'success' });
      setEditUser(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (u) => {
    try {
      await erpService.updateUserStatus(u.id, !u.isActive);
      addToast({
        title: u.isActive ? 'Account Deactivated' : 'Account Activated',
        message: `${u.email} is now ${u.isActive ? 'inactive (sessions revoked)' : 'active'}.`,
        tone: u.isActive ? 'warning' : 'success',
      });
      await loadData();
    } catch (err) {
      addToast({ title: 'Status Update Failed', message: err.message, tone: 'error' });
    }
  };

  const handleAdminResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    try {
      await erpService.adminResetUserPassword(resetTarget.id, newPassword);
      addToast({
        title: 'Password Reset',
        message: `Password updated and active sessions revoked for ${resetTarget.email}.`,
        tone: 'success',
      });
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      addToast({ title: 'Reset Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRolePerms = async () => {
    try {
      const permissions = permText.split(',').map((s) => s.trim()).filter(Boolean);
      await erpService.updateRolePermissions({ role: selectedRole, permissions });
      addToast({ title: 'Permissions Updated', message: `Saved permissions for ${selectedRole}.`, tone: 'success' });
      await loadData();
    } catch (err) {
      addToast({ title: 'Save Denied', message: err.message, tone: 'error' });
    }
  };

  const openUserActivity = async (u) => {
    setActivityTarget(u);
    try {
      setActivityLogs(await erpService.getStaffActivity(u.id));
    } catch {
      setActivityLogs([]);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-[#2563EB]" />
            User & Account Access Management
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Create staff accounts, assign RBAC roles, filter directory, activate/deactivate access, and reset credentials.
          </p>
        </div>
        <Button icon={Plus} size="sm" onClick={() => setCreateOpen(true)}>
          Provision User Account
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
              placeholder="Search name, email, or username..."
              className="h-10 w-full rounded-lg border border-[#E8EAED] pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Roles</option>
            {Object.values(USER_ROLES).map((r) => (
              <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Statuses</option>
            <option value="true">Active Only</option>
            <option value="false">Inactive Only</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                <th className="py-2.5 pr-3">User / Identity</th>
                <th className="py-2.5 pr-3">Role</th>
                <th className="py-2.5 pr-3">Branch</th>
                <th className="py-2.5 pr-3">Status</th>
                <th className="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={5} className="py-6 text-center text-[#626A73]">Loading hospital accounts...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="py-6 text-center text-[#626A73]">No accounts match the active filters.</td></tr>
              ) : (
                users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-[#171717] dark:text-white">{u.firstName} {u.lastName}</p>
                      <p className="text-[11px] text-[#626A73]">{u.email}{u.username ? ` • @${u.username}` : ''}</p>
                    </td>
                    <td className="py-2.5 pr-3"><Badge tone="teal">{u.role}</Badge></td>
                    <td className="py-2.5 pr-3 text-[#626A73]">{u.branch?.name || 'All Campuses'}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={u.isActive ? 'success' : 'rose'}>
                        {u.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => setEditUser({ ...u })}>Edit</Button>
                        <Button size="sm" variant="outline" icon={Activity} onClick={() => openUserActivity(u)}>Activity</Button>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={KeyRound}
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                          }}
                        >
                          Reset PW
                        </Button>
                        <Button
                          size="sm"
                          variant={u.isActive ? 'outline' : 'primary'}
                          icon={u.isActive ? UserX : UserCheck}
                          onClick={() => handleToggleStatus(u)}
                        >
                          {u.isActive ? 'Deactivate' : 'Activate'}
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

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Provision Hospital User Account">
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
            <div>
              <label className="mb-1 block text-xs font-semibold">Assigned Role</label>
              <select
                value={createForm.role}
                onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))}
                className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                {Object.values(USER_ROLES).map((r) => (
                  <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Branch</label>
              <select
                value={createForm.branchId}
                onChange={(e) => setCreateForm((p) => ({ ...p, branchId: e.target.value }))}
                className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                <option value="">Main Campus / Default</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={createForm.phone} onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))} />
            <Input type="password" label="Initial Password (min 8)" value={createForm.password} onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Create User</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editUser)} onClose={() => setEditUser(null)} title="Update User Details & Role">
        {editUser && (
          <form onSubmit={handleEditSave} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={editUser.firstName} onChange={(e) => setEditUser((p) => ({ ...p, firstName: e.target.value }))} />
              <Input label="Last Name" value={editUser.lastName} onChange={(e) => setEditUser((p) => ({ ...p, lastName: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Username" value={editUser.username || ''} onChange={(e) => setEditUser((p) => ({ ...p, username: e.target.value }))} />
              <Input label="Phone" value={editUser.phone || ''} onChange={(e) => setEditUser((p) => ({ ...p, phone: e.target.value }))} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Role</label>
                <select
                  value={editUser.role}
                  onChange={(e) => setEditUser((p) => ({ ...p, role: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                >
                  {Object.values(USER_ROLES).map((r) => (
                    <option key={r} value={r}>{ROLE_META[r]?.label || r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Branch</label>
                <select
                  value={editUser.branchId || ''}
                  onChange={(e) => setEditUser((p) => ({ ...p, branchId: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                >
                  <option value="">Main Campus / Default</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditUser(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Administrative Password Reset"
        subtitle={resetTarget ? `Sets a new password for ${resetTarget.email} and revokes active sessions.` : ''}
      >
        <form onSubmit={handleAdminResetPassword} className="space-y-3">
          <Input
            type="password"
            label="New Password (min 8 characters)"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            required
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy} icon={KeyRound}>Reset Password</Button>
          </div>
        </form>
      </Modal>

      {rolesMatrix.length > 0 && (
        <Card title="Role & Permission Matrix" subtitle="Configure fine-grained module permissions per role cleanly in PostgreSQL.">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={selectedRole}
              onChange={(e) => {
                const r = rolesMatrix.find((x) => x.role === e.target.value);
                setSelectedRole(e.target.value);
                setPermText((r?.permissions || []).join(', '));
              }}
              className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              {rolesMatrix.map((r) => <option key={r.role} value={r.role}>{r.role}</option>)}
            </select>
            <input
              type="text"
              value={permText}
              onChange={(e) => setPermText(e.target.value)}
              className="h-10 sm:col-span-2 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <Button size="sm" className="mt-3" onClick={handleSaveRolePerms}>Save Role Permissions</Button>
        </Card>
      )}

      <Modal isOpen={Boolean(activityTarget)} onClose={() => setActivityTarget(null)} title={activityTarget ? `Activity: ${activityTarget.email}` : 'User Activity'}>
        <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
          {activityLogs.length === 0 ? (
            <p className="text-[#626A73]">No recent audit logs found for this user.</p>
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
