import { useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { LEGACY_PORTAL_REDIRECTS, PORTAL_BY_ROLE, PORTAL_BY_SLUG, PORTALS } from '../../../shared/portals.js';
import { smartApi } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';

export function PortalAuthPage() {
  const { portalSlug = 'patient' } = useParams();
  const mappedSlug = (LEGACY_PORTAL_REDIRECTS as Record<string, string>)[portalSlug];
  if (mappedSlug) return <Navigate to={`/portal/${mappedSlug}/login`} replace />;

  const portal = (PORTAL_BY_SLUG as Record<string, any>)[portalSlug] || PORTAL_BY_SLUG.patient;
  const navigate = useNavigate();
  const { user, setSession } = useAuthStore();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) {
    const allowedRoles = portal.allowedRoles || [portal.role];
    const allowedPortal = (PORTAL_BY_ROLE as Record<string, any>)[user.role];
    if (user.role === 'SUPER_ADMIN' || allowedRoles.includes(user.role) || allowedPortal?.slug === portal.slug) {
      return <Navigate to={`/portal/${portal.slug}/dashboard`} replace />;
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const res = await smartApi.login({ identifier, password, portalKey: portal.key });
      setSession(res.accessToken, res.refreshToken, res.user);
      navigate(`/portal/${portal.slug}/dashboard`, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  const fillDemoAccount = (email: string) => {
    setIdentifier(email);
    setPassword(portal.key === 'SUPER_ADMIN' ? 'Micro360@Super1' : 'Micro360@Demo1');
  };

  const accounts = portal.demoAccounts || [{ role: portal.role, email: portal.email, label: portal.shortName }];

  return (
    <div className="flex min-h-screen flex-col justify-center bg-gradient-to-br from-slate-50 via-sky-50/50 to-purple-50/50 px-4 py-10">
      <div className="mx-auto w-full max-w-md space-y-5">
        <div className="flex items-center justify-between text-xs font-bold">
          <Link to="/portals" className="inline-flex items-center gap-1.5 text-sky-700 hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" /> All 11 Portals
          </Link>
          {portal.key === 'PATIENT' && (
            <Link to="/register-patient" className="inline-flex items-center gap-1 text-cyan-700 hover:underline">
              <UserPlus className="h-3.5 w-3.5" /> Register New Patient
            </Link>
          )}
        </div>

        <div className="glass-card p-7">
          <div className="text-center">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-white"
              style={{ backgroundColor: portal.accent }}
            >
              <ShieldCheck className="h-3.5 w-3.5" /> {accounts.length > 1 ? `${portal.category} · Multi-Role Lock` : `${portal.role} Portal Lock`}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900">{portal.name} Login</h1>
            <p className="mt-1 text-xs text-slate-500">{portal.description}</p>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <form onSubmit={handleLogin} className="mt-5 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Email or Username</label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={portal.email}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-xs focus:border-sky-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">Password</label>
              <div className="relative">
                <input
                  type={showPw ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-3 pr-10 text-xs focus:border-sky-500 focus:outline-none"
                />
                <button type="button" onClick={() => setShowPw(!showPw)} className="absolute right-3 top-2.5 text-slate-400">
                  {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 text-xs font-extrabold text-white shadow-md hover:opacity-95 disabled:opacity-60"
            >
              <Lock className="h-3.5 w-3.5" /> {busy ? 'Authenticating...' : `Sign In to ${portal.shortName}`}
            </button>
          </form>

          <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50/60 p-3 text-center space-y-1.5">
            <p className="text-[11px] font-bold text-slate-600">Development Role Accounts:</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {accounts.map((acc: any) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => fillDemoAccount(acc.email)}
                  className="inline-flex items-center gap-1 rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-[11px] font-bold text-sky-800 hover:bg-sky-50"
                >
                  <KeyRound className="h-3 w-3" /> {acc.label} ({acc.email})
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap justify-center gap-1.5">
          {PORTALS.map((p) => (
            <Link key={p.key} to={`/portal/${p.slug}/login`} className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[10px] font-bold text-slate-600 hover:border-sky-400">
              {p.shortName}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PatientSelfRegisterPage() {
  const navigate = useNavigate();
  const { setSession } = useAuthStore();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    dateOfBirth: '1994-05-15',
    gender: 'FEMALE',
    bloodGroup: 'O+',
    address: '',
    emergencyContact: '',
    emergencyPhone: '',
    password: '',
    confirmPassword: '',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (form.password.length < 8) return setError('Password must be at least 8 characters.');
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.');
    setBusy(true);
    try {
      await smartApi.registerPatient(form);
      const loginRes = await smartApi.login({ identifier: form.email, password: form.password, portalKey: 'PATIENT' });
      setSession(loginRes.accessToken, loginRes.refreshToken, loginRes.user);
      navigate('/portal/patient/dashboard', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-cyan-50/40 to-purple-50/40 px-4 py-10">
      <div className="glass-card w-full max-w-xl p-7">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-xs font-bold text-sky-700 hover:underline">← Back Home</Link>
          <Link to="/portal/patient/login" className="text-xs font-bold text-cyan-700 hover:underline">Already registered? Sign In</Link>
        </div>
        <h1 className="mt-3 text-2xl font-extrabold text-slate-900">Patient Self-Registration</h1>
        <p className="text-xs text-slate-500">Generates your unique MICRO360 MRN ID immediately across Reception & Clinical portals.</p>

        {error && <div className="mt-3 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</div>}

        <form onSubmit={handleSubmit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
          <input required placeholder="First Name" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required placeholder="Last Name" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required type="email" placeholder="Email Address" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required placeholder="Mobile Phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required type="date" value={form.dateOfBirth} onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })} className="h-10 rounded-xl border px-3" />
          <select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })} className="h-10 rounded-xl border bg-white px-3">
            <option value="FEMALE">Female</option>
            <option value="MALE">Male</option>
            <option value="OTHER">Other</option>
          </select>
          <input placeholder="Blood Group (e.g. O+)" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input placeholder="Address" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input placeholder="Emergency Contact Name" value={form.emergencyContact} onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input placeholder="Emergency Phone" value={form.emergencyPhone} onChange={(e) => setForm({ ...form, emergencyPhone: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required type="password" placeholder="Password (min 8 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="h-10 rounded-xl border px-3" />
          <input required type="password" placeholder="Confirm Password" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} className="h-10 rounded-xl border px-3" />
          <button type="submit" disabled={busy} className="sm:col-span-2 h-11 rounded-xl bg-gradient-to-r from-sky-600 to-cyan-600 font-extrabold text-white shadow-md">
            {busy ? 'Creating Account & MRN...' : 'Create Patient Account & Open Dashboard'}
          </button>
        </form>
      </div>
    </div>
  );
}
