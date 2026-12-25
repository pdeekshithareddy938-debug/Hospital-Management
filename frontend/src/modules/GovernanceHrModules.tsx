import { useEffect, useState } from 'react';
import { smartApi } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export function GovernanceUsersDeptsModule({ section }: { section: 'departments' | 'users' | 'roles' | 'audit' }) {
  const syncTick = useAuthStore((s) => s.syncTick);
  const [data, setData] = useState<any>({ departments: [], users: [], roles: [], branches: [], auditLogs: [] });
  const [msg, setMsg] = useState('');
  const [deptForm, setDeptForm] = useState({ code: '', name: '', category: 'CLINICAL', floor: '2nd Floor' });
  const [userForm, setUserForm] = useState({ email: '', firstName: '', lastName: '', role: 'DOCTOR', departmentId: '', designation: '', password: '' });

  const load = () => {
    smartApi.listGovernance().then((res) => {
      setData(res);
      if (res.departments?.[0]) setUserForm((u) => ({ ...u, departmentId: u.departmentId || res.departments[0].id }));
    }).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [syncTick]);

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.createDepartment(deptForm);
      setMsg('Department added cleanly.');
      setDeptForm({ code: '', name: '', category: 'CLINICAL', floor: '2nd Floor' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.createStaffUser(userForm);
      setMsg(`User ${userForm.email} provisioned.`);
      setUserForm({ ...userForm, email: '', firstName: '', lastName: '', designation: '', password: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2.5 font-bold text-sky-900">{msg}</div>}

      {section === 'departments' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Create Hospital Department</h3>
            <form onSubmit={handleAddDept} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
              <input required placeholder="Code (e.g. ENDO)" value={deptForm.code} onChange={(e) => setDeptForm({ ...deptForm, code: e.target.value })} className="h-9 rounded-xl border px-3" />
              <input required placeholder="Department Name" value={deptForm.name} onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })} className="h-9 rounded-xl border px-3 sm:col-span-2" />
              <input placeholder="Floor" value={deptForm.floor} onChange={(e) => setDeptForm({ ...deptForm, floor: e.target.value })} className="h-9 rounded-xl border px-3" />
              <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white">Add Department</button>
            </form>
          </div>
          <div className="glass-card overflow-x-auto p-5">
            <h3 className="mb-3 text-sm font-extrabold">Departments & Branches ({data.branches.length} branches, {data.departments.length} departments)</h3>
            <table className="w-full text-left">
              <thead><tr className="border-b text-slate-500"><th className="py-2">Code</th><th>Name</th><th>Category</th><th>Floor</th></tr></thead>
              <tbody>
                {data.departments.map((d: any) => (
                  <tr key={d.id} className="border-b border-slate-100"><td className="py-2 font-mono font-bold text-sky-700">{d.code}</td><td className="font-bold">{d.name}</td><td>{d.category}</td><td>{d.floor}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {section === 'users' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Provision Staff / Admin Account</h3>
            <form onSubmit={handleAddUser} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input required placeholder="First Name" value={userForm.firstName} onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })} className="h-9 rounded-xl border px-3" />
              <input required placeholder="Last Name" value={userForm.lastName} onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })} className="h-9 rounded-xl border px-3" />
              <input required type="email" placeholder="Email" value={userForm.email} onChange={(e) => setUserForm({ ...userForm, email: e.target.value })} className="h-9 rounded-xl border px-3" />
              <select value={userForm.role} onChange={(e) => setUserForm({ ...userForm, role: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {['HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'RADIOLOGIST', 'PHARMACIST', 'BILLING_OFFICER', 'HR_MANAGER', 'INVENTORY_MANAGER'].map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select value={userForm.departmentId} onChange={(e) => setUserForm({ ...userForm, departmentId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {data.departments.map((d: any) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
              <input required type="password" placeholder="Initial Password (min 8)" value={userForm.password} onChange={(e) => setUserForm({ ...userForm, password: e.target.value })} className="h-9 rounded-xl border px-3" />
              <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white sm:col-span-3">Create Staff Account</button>
            </form>
          </div>
          <div className="glass-card overflow-x-auto p-5">
            <h3 className="mb-3 text-sm font-extrabold">Hospital Directory ({data.users.length} accounts)</h3>
            <table className="w-full text-left">
              <thead><tr className="border-b text-slate-500"><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Status</th></tr></thead>
              <tbody>
                {data.users.map((u: any) => (
                  <tr key={u.id} className="border-b border-slate-100"><td className="py-2 font-bold">{u.firstName} {u.lastName}</td><td>{u.email}</td><td><span className="rounded bg-sky-50 px-2 py-0.5 font-bold text-sky-700">{u.role}</span></td><td>{u.isActive ? 'ACTIVE' : 'DISABLED'}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {section === 'roles' && (
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">RBAC Roles & Portal Mapping ({data.roles.length})</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {data.roles.map((r: any) => (
              <div key={r.id} className="rounded-xl border border-slate-100 bg-white p-3">
                <p className="font-bold text-slate-900">{r.name}</p>
                <p className="font-mono text-[11px] text-sky-700">{r.code} → {r.portalKey}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'audit' && (
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Security & Operational Audit Logs</h3>
          <div className="space-y-2">
            {data.auditLogs.map((l: any) => (
              <div key={l.id} className="flex justify-between rounded-xl border border-slate-100 bg-white p-2.5">
                <span className="font-bold">{l.action} · {l.resource}</span>
                <span className="text-slate-500">{l.user?.firstName || 'System'} ({l.user?.role || '-'})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function HrWorkforceModule() {
  const syncTick = useAuthStore((s) => s.syncTick);
  const [hr, setHr] = useState<any>({ staff: [], attendance: [], leaves: [], payroll: [], training: [] });
  const [staffId, setStaffId] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => {
    smartApi.listHr().then((res) => {
      setHr(res);
      if (res.staff?.[0]) setStaffId((s) => s || res.staff[0].id);
    }).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [syncTick]);

  const markAttendance = async () => {
    try {
      await smartApi.createHrEntry({ type: 'ATTENDANCE', staffId, shift: 'DAY', status: 'PRESENT', notes: 'Biometric Shift Sync' });
      setMsg('Attendance logged.');
      load();
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  const approveLeave = async (leaveId: string, status: string) => {
    try {
      await smartApi.createHrEntry({ type: 'LEAVE_DECISION', leaveId, status });
      setMsg(`Leave marked ${status}.`);
      load();
    } catch (e: any) {
      setMsg(e.message);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2 font-bold text-sky-900">{msg}</div>}
      <div className="glass-card flex flex-wrap items-center gap-3 p-4">
        <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className="h-9 rounded-xl border bg-white px-3">
          {hr.staff.map((s: any) => <option key={s.id} value={s.id}>{s.employeeCode} — {s.user?.firstName} {s.user?.lastName} ({s.department?.name})</option>)}
        </select>
        <button type="button" onClick={markAttendance} className="h-9 rounded-xl bg-sky-600 px-4 font-bold text-white">Log Today Attendance</button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Attendance & Shifts ({hr.attendance.length})</h3>
          <div className="space-y-2">
            {hr.attendance.map((a: any) => (
              <div key={a.id} className="flex justify-between rounded-xl border border-slate-100 bg-white p-2.5">
                <span className="font-bold">{a.staff?.user?.firstName} {a.staff?.user?.lastName} · {a.shift}</span>
                <span className="rounded bg-emerald-50 px-2 py-0.5 font-bold text-emerald-700">{a.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Leave Requests ({hr.leaves.length})</h3>
          <div className="space-y-2">
            {hr.leaves.map((l: any) => (
              <div key={l.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-white p-2.5">
                <span><strong>{l.staff?.user?.firstName}</strong> · {l.leaveType} ({l.reason})</span>
                <div className="flex items-center gap-1.5">
                  <span className="rounded bg-amber-50 px-2 py-0.5 font-bold text-amber-800">{l.status}</span>
                  {l.status === 'PENDING' && (
                    <button type="button" onClick={() => approveLeave(l.id, 'APPROVED')} className="rounded bg-emerald-600 px-2 py-1 text-white font-bold">Approve</button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Payroll Ledger ({hr.payroll.length})</h3>
          <div className="space-y-2">
            {hr.payroll.map((p: any) => (
              <div key={p.id} className="flex justify-between rounded-xl border border-slate-100 bg-white p-2.5">
                <span className="font-bold">{p.staff?.user?.firstName} · Period {p.payPeriod}</span>
                <span className="font-bold text-sky-700">Net ₹{Number(p.netPay).toLocaleString()} ({p.status})</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">Training & Compliance ({hr.training.length})</h3>
          <div className="space-y-2">
            {hr.training.map((t: any) => (
              <div key={t.id} className="flex justify-between rounded-xl border border-slate-100 bg-white p-2.5">
                <span className="font-bold">{t.title}</span>
                <span className="text-emerald-700 font-bold">{t.staff?.user?.firstName} · {t.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
