import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { PORTAL_BY_ROLE, PORTAL_BY_SLUG, PORTALS } from '../../../shared/portals.js';
import { PORTAL_AUTH_CONFIG } from '../data/portalAuthConfig';
import { smartApi } from '../services/api';
import { isFirebaseClientConfigured, signInWithGooglePopup } from '../services/firebaseClient';
import { useAuthStore } from '../store/useAuthStore';

type AuthMode = 'login' | 'register' | 'forgot';

function PortalAuthShell({ defaultMode = 'login' }: { defaultMode?: AuthMode }) {
  const { portalSlug = 'patient' } = useParams();
  const portal = PORTAL_BY_SLUG[portalSlug] || PORTAL_BY_SLUG.patient;
  const visual = PORTAL_AUTH_CONFIG[portal.key] || PORTAL_AUTH_CONFIG.PATIENT;
  const navigate = useNavigate();
  const { user, setSession } = useAuthStore();

  const [mode, setMode] = useState<AuthMode>(() =>
    defaultMode === 'register' && portal.key === 'PATIENT' ? 'register' : 'login'
  );
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);

  // Patient self-registration form state
  const [regForm, setRegForm] = useState({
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
  const [showRegPw, setShowRegPw] = useState(false);

  // Password recovery state
  const [resetIdentifier, setResetIdentifier] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [devResetHint, setDevResetHint] = useState('');

  useEffect(() => {
    setError('');
    setSuccessMsg('');
    setIdentifier('');
    setPassword('');
    setResetStep('request');
    setDevResetHint('');
    setMode(defaultMode === 'register' && portal.key === 'PATIENT' ? 'register' : 'login');
  }, [portal.key, portalSlug, defaultMode]);

  if (user) {
    const allowedPortal = PORTAL_BY_ROLE[user.role];
    if (user.role === 'SUPER_ADMIN' || allowedPortal?.slug === portal.slug) {
      return <Navigate to={`/portal/${portal.slug}/dashboard`} replace />;
    }
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (!identifier.trim()) {
      setError(`Please enter your ${visual.identifierLabel.toLowerCase()}.`);
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }
    setBusy(true);
    try {
      const res = await smartApi.login({
        identifier: identifier.trim(),
        password,
        portalKey: portal.key,
      });
      setSession(res.accessToken, res.refreshToken, res.user);
      navigate(`/portal/${portal.slug}/dashboard`, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Check your credentials and portal role.');
    } finally {
      setBusy(false);
    }
  };

  const handlePatientRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (regForm.password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (regForm.password !== regForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const regRes = await smartApi.registerPatient(regForm);
      const mrn = regRes?.patient?.mrn;
      const loginRes = await smartApi.login({
        identifier: regForm.email.trim(),
        password: regForm.password,
        portalKey: 'PATIENT',
      });
      setSession(loginRes.accessToken, loginRes.refreshToken, loginRes.user);
      if (mrn) setSuccessMsg(`Registered cleanly with Patient ID ${mrn}.`);
      navigate('/portal/patient/dashboard', { replace: true });
    } catch (err: any) {
      setError(err.message || 'Patient registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    setBusy(true);
    try {
      const res = await smartApi.forgotPassword({
        identifier: resetIdentifier.trim(),
        portalKey: portal.key,
      });
      if (res.devResetCode) {
        setDevResetHint(`Verification code: ${res.devResetCode} (valid ${res.expiresInMinutes} mins)`);
      }
      setSuccessMsg(`Verification code dispatched for ${res.maskedEmail}.`);
      setResetStep('confirm');
    } catch (err: any) {
      setError(err.message || 'Unable to initiate password recovery.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await smartApi.resetPassword({
        identifier: resetIdentifier.trim(),
        code: resetCode.trim(),
        newPassword,
        portalKey: portal.key,
      });
      setSuccessMsg('Password reset complete. Sign in with your new password.');
      setIdentifier(resetIdentifier.trim());
      setPassword('');
      setResetCode('');
      setNewPassword('');
      setConfirmNewPassword('');
      setDevResetHint('');
      setResetStep('request');
      setMode('login');
    } catch (err: any) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = () => {
    setError('');
    setIdentifier(portal.email);
    setPassword(portal.key === 'SUPER_ADMIN' ? 'Micro360@Super1' : 'Micro360@Demo1');
  };

  const handleGoogleLogin = async () => {
    setError('');
    setSuccessMsg('');
    if (!isFirebaseClientConfigured()) {
      setError(
        'Google Sign-In requires VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID in frontend/.env (and Firebase Admin credentials in backend/.env).'
      );
      return;
    }
    setBusy(true);
    try {
      const idToken = await signInWithGooglePopup();
      const res = await smartApi.googleSignIn({ idToken, portalKey: portal.key });
      setSession(res.accessToken, res.refreshToken, res.user);
      navigate(`/portal/${portal.slug}/dashboard`, { replace: true });
    } catch (err: any) {
      setError(err.message || 'Google authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center px-4 py-6 sm:px-6 sm:py-10"
      style={{
        background: 'linear-gradient(135deg, #AEDBFF 0%, #D9EEFF 48%, #BBE0FF 100%)',
      }}
    >
      {/* Top Minimal Workspace Utility Bar */}
      <div className="mb-4 flex w-full max-w-[1120px] flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[13px] font-semibold text-slate-700">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-[#0066FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> 3D Hospital Campus
          </Link>
          <Link
            to="/portals"
            className="inline-flex items-center gap-1.5 rounded-full bg-white/80 px-3.5 py-1.5 shadow-sm backdrop-blur-sm transition hover:bg-white hover:text-[#0066FF]"
          >
            All Portals
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="portal-quick-switch" className="text-[12px] font-semibold text-slate-700">
            Portal:
          </label>
          <select
            id="portal-quick-switch"
            value={portal.slug}
            onChange={(e) => navigate(`/portal/${e.target.value}/login`)}
            className="h-9 rounded-full border border-white/80 bg-white/90 px-3.5 text-[13px] font-semibold text-slate-800 shadow-sm focus:border-[#0066FF] focus:outline-none"
          >
            {PORTALS.map((p) => (
              <option key={p.key} value={p.slug}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split-Screen Card Matching MyHHub Enterprise Reference */}
      <div className="grid w-full max-w-[1120px] grid-cols-1 overflow-hidden rounded-[26px] bg-white shadow-[0_28px_72px_rgba(15,23,42,0.14)] lg:grid-cols-2">
        {/* LEFT SIDE (50%): Light Medical Blue Surface + Healthcare Visual + Floating Badges */}
        <div className="relative flex flex-col justify-between overflow-hidden bg-[#F4F8FF] p-6 sm:p-10 lg:p-11">
          {/* Decorative Topographic Contour Waves & Sparkles */}
          <svg
            className="pointer-events-none absolute -left-8 -top-6 h-52 w-64 text-[#DCE8FA]"
            viewBox="0 0 260 200"
            fill="none"
            aria-hidden="true"
          >
            <path d="M-20 40 C 50 10, 120 80, 210 20" stroke="currentColor" strokeWidth="1.2" />
            <path d="M-20 65 C 55 30, 130 105, 225 40" stroke="currentColor" strokeWidth="1.2" />
            <path d="M-20 90 C 60 55, 140 125, 240 60" stroke="currentColor" strokeWidth="1.2" />
            <path d="M-20 115 C 65 80, 150 145, 250 85" stroke="currentColor" strokeWidth="1.2" />
          </svg>
          <Sparkles className="pointer-events-none absolute right-10 top-12 h-5 w-5 text-[#1D6CF2]" aria-hidden="true" />
          <Sparkles className="pointer-events-none absolute left-10 top-36 h-4 w-4 text-[#1D6CF2]" aria-hidden="true" />

          <div className="relative z-10">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3EEFF] px-3 py-1 text-[12px] font-semibold text-[#0057D9]">
              <ShieldCheck className="h-3.5 w-3.5" /> {portal.name}
            </span>
            <h2 className="mt-3 text-[25px] font-bold leading-[1.2] tracking-tight text-slate-900 sm:text-[30px]">
              {visual.headline}
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600">
              {visual.headlineSubtext}
            </p>
          </div>

          {/* Rounded Royal-Blue Photo Container + Crisp Floating Badges */}
          <div className="relative z-10 mt-6">
            <div className="relative mx-auto overflow-hidden rounded-[22px] bg-gradient-to-br from-[#2E89FF] via-[#1B6FF5] to-[#0B52D4] shadow-[0_18px_40px_rgba(27,111,245,0.22)]">
              <img
                src={visual.imagePath}
                alt={portal.name}
                className="h-[270px] w-full object-cover object-top sm:h-[340px] lg:h-[370px]"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#093EA8]/45 to-transparent" />
            </div>

            {/* Two Floating Information Badges */}
            {visual.badges[0] && (
              <div className="absolute bottom-20 left-2.5 z-20 flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-[12.5px] font-semibold text-slate-800 shadow-[0_10px_26px_rgba(15,23,42,0.16)] sm:-left-2 sm:bottom-24 sm:text-[13px]">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#E6F0FF] text-[#0066FF]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                </span>
                <span>{visual.badges[0].text}</span>
              </div>
            )}
            {visual.badges[1] && (
              <div className="absolute bottom-4 right-2.5 z-20 flex items-center gap-2 rounded-xl bg-white px-3.5 py-2 text-[12.5px] font-semibold text-slate-800 shadow-[0_10px_26px_rgba(15,23,42,0.16)] sm:right-3 sm:bottom-5 sm:text-[13px]">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </span>
                <span>{visual.badges[1].text}</span>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SIDE (50%): Clean White Auth Card */}
        <div className="flex flex-col justify-between bg-white p-6 sm:p-10 lg:p-12">
          <div>
            {/* Brand Logo + Portal Identity */}
            <div className="flex items-center justify-between gap-3">
              <Link to="/" className="inline-flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0066FF] text-white shadow-sm">
                  <Plus className="h-5 w-5 stroke-[3]" />
                </span>
                <span className="text-[20px] font-bold tracking-tight text-slate-900">
                  MICRO360
                </span>
              </Link>
              <span className="rounded-full bg-[#F1F5F9] px-3 py-1 text-[12px] font-semibold text-slate-600">
                {portal.shortName}
              </span>
            </div>

            {/* Segmented Mode Tabs */}
            {portal.key === 'PATIENT' ? (
              <div
                role="tablist"
                aria-label="Patient authentication mode"
                className="mt-7 grid grid-cols-2 rounded-xl bg-[#EEF2F6] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setMode('register');
                  }}
                  className={`rounded-lg py-2.5 text-[14px] font-semibold transition ${
                    mode === 'register'
                      ? 'bg-white text-[#0066FF] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  New Patient
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setMode('login');
                  }}
                  className={`rounded-lg py-2.5 text-[14px] font-semibold transition ${
                    mode === 'login'
                      ? 'bg-white text-[#0066FF] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Existing Patient
                </button>
              </div>
            ) : (
              <div
                role="tablist"
                aria-label="Staff authentication mode"
                className="mt-7 grid grid-cols-2 rounded-xl bg-[#EEF2F6] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setMode('login');
                  }}
                  className={`rounded-lg py-2.5 text-[14px] font-semibold transition ${
                    mode === 'login'
                      ? 'bg-white text-[#0066FF] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Staff Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'forgot'}
                  onClick={() => {
                    setError('');
                    setSuccessMsg('');
                    setResetIdentifier(identifier);
                    setMode('forgot');
                  }}
                  className={`rounded-lg py-2.5 text-[14px] font-semibold transition ${
                    mode === 'forgot'
                      ? 'bg-white text-[#0066FF] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Reset Password
                </button>
              </div>
            )}

            {/* Dynamic Status Messages */}
            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-semibold text-rose-700"
              >
                {error}
              </div>
            )}
            {successMsg && (
              <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-semibold text-emerald-800">
                {successMsg}
              </div>
            )}
            {devResetHint && (
              <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5 text-[12.5px] font-semibold text-sky-800">
                {devResetHint}
              </div>
            )}

            {/* Smooth Form Switching */}
            <AnimatePresence mode="wait">
              {mode === 'login' && (
                <motion.div
                  key={`login-${portal.key}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="mt-7"
                >
                  <h1 className="text-[24px] font-bold tracking-tight text-slate-900 sm:text-[26px]">
                    {visual.loginTitle}
                  </h1>
                  <p className="mt-1 text-[14px] text-slate-500">{visual.loginSubtitle}</p>

                  <form onSubmit={handleLogin} className="mt-6 space-y-4">
                    <div>
                      <label
                        htmlFor="portal-identifier"
                        className="mb-1.5 block text-[13px] font-semibold text-slate-600"
                      >
                        {visual.identifierLabel}
                      </label>
                      <div className="flex h-12 items-center gap-2.5 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 transition focus-within:border-[#0066FF] focus-within:bg-white">
                        <span className="shrink-0 text-[12.5px] font-bold text-[#0066FF]">
                          {visual.identifierBadge}
                        </span>
                        <input
                          id="portal-identifier"
                          type="text"
                          required
                          autoComplete="username"
                          value={identifier}
                          onChange={(e) => setIdentifier(e.target.value)}
                          placeholder={visual.identifierPlaceholder}
                          className="w-full bg-transparent text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="portal-password"
                        className="mb-1.5 block text-[13px] font-semibold text-slate-600"
                      >
                        Password
                      </label>
                      <div className="flex h-12 items-center gap-2.5 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 transition focus-within:border-[#0066FF] focus-within:bg-white">
                        <Lock className="h-4 w-4 shrink-0 text-slate-400" />
                        <input
                          id="portal-password"
                          type={showPw ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="w-full bg-transparent text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          aria-label={showPw ? 'Hide password' : 'Show password'}
                          onClick={() => setShowPw((v) => !v)}
                          className="shrink-0 text-slate-400 hover:text-slate-700"
                        >
                          {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setSuccessMsg('');
                          setResetIdentifier(identifier);
                          setMode('forgot');
                        }}
                        className="text-[13px] font-medium text-slate-600 underline underline-offset-4 transition hover:text-[#0066FF]"
                      >
                        Forgot Password
                      </button>
                      <button
                        type="button"
                        onClick={fillDemo}
                        className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0066FF] hover:underline"
                      >
                        <KeyRound className="h-3.5 w-3.5" /> Fill Demo Account
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] text-[15px] font-semibold text-white shadow-[0_10px_22px_rgba(0,102,255,0.28)] transition hover:bg-[#0052CC] disabled:opacity-60"
                    >
                      {busy ? 'Authenticating...' : 'Login'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleGoogleLogin}
                      className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-200 bg-white text-[14px] font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60"
                    >
                      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                        <path
                          fill="#4285F4"
                          d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                        />
                        <path
                          fill="#34A853"
                          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                        />
                        <path
                          fill="#FBBC05"
                          d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                        />
                        <path
                          fill="#EA4335"
                          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                        />
                      </svg>
                      <span>Continue with Google</span>
                    </button>
                  </form>

                  <div className="mt-5 text-center">
                    {portal.key === 'PATIENT' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setMode('register');
                        }}
                        className="inline-flex items-center gap-1.5 text-[14px] font-semibold text-[#0066FF] hover:underline"
                      >
                        <UserPlus className="h-4 w-4" /> New Patient? Register Online
                      </button>
                    ) : (
                      <p className="text-[12.5px] leading-relaxed text-slate-500">
                        {visual.staffPolicyNote}
                      </p>
                    )}
                  </div>
                </motion.div>
              )}

              {mode === 'register' && portal.key === 'PATIENT' && (
                <motion.div
                  key="patient-register"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="mt-6"
                >
                  <h1 className="text-[22px] font-bold tracking-tight text-slate-900 sm:text-[24px]">
                    Create your Patient Account
                  </h1>
                  <p className="mt-1 text-[13.5px] text-slate-500">
                    Generates your unique MICRO360 MRN Patient ID across Reception & Clinical teams.
                  </p>

                  <form onSubmit={handlePatientRegister} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      required
                      placeholder="First Name"
                      value={regForm.firstName}
                      onChange={(e) => setRegForm({ ...regForm, firstName: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <input
                      required
                      placeholder="Last Name"
                      value={regForm.lastName}
                      onChange={(e) => setRegForm({ ...regForm, lastName: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <input
                      required
                      type="email"
                      placeholder="Email Address"
                      value={regForm.email}
                      onChange={(e) => setRegForm({ ...regForm, email: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <input
                      required
                      placeholder="Mobile Phone"
                      value={regForm.phone}
                      onChange={(e) => setRegForm({ ...regForm, phone: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <input
                      required
                      type="date"
                      aria-label="Date of birth"
                      value={regForm.dateOfBirth}
                      onChange={(e) => setRegForm({ ...regForm, dateOfBirth: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <select
                      aria-label="Gender"
                      value={regForm.gender}
                      onChange={(e) => setRegForm({ ...regForm, gender: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    >
                      <option value="FEMALE">Female</option>
                      <option value="MALE">Male</option>
                      <option value="OTHER">Other</option>
                    </select>
                    <input
                      placeholder="Blood Group (e.g. O+)"
                      value={regForm.bloodGroup}
                      onChange={(e) => setRegForm({ ...regForm, bloodGroup: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <input
                      placeholder="City / Address"
                      value={regForm.address}
                      onChange={(e) => setRegForm({ ...regForm, address: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />
                    <div className="relative">
                      <input
                        required
                        type={showRegPw ? 'text' : 'password'}
                        placeholder="Password (min 8 chars)"
                        value={regForm.password}
                        onChange={(e) => setRegForm({ ...regForm, password: e.target.value })}
                        className="h-11 w-full rounded-xl border border-transparent bg-[#F3F5F8] pl-3.5 pr-9 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowRegPw((v) => !v)}
                        className="absolute right-3 top-3 text-slate-400"
                        aria-label="Toggle registration password"
                      >
                        {showRegPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                    <input
                      required
                      type={showRegPw ? 'text' : 'password'}
                      placeholder="Confirm Password"
                      value={regForm.confirmPassword}
                      onChange={(e) => setRegForm({ ...regForm, confirmPassword: e.target.value })}
                      className="h-11 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[13.5px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                    />

                    <button
                      type="submit"
                      disabled={busy}
                      className="sm:col-span-2 mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#0066FF] text-[15px] font-semibold text-white shadow-[0_10px_22px_rgba(0,102,255,0.28)] transition hover:bg-[#0052CC] disabled:opacity-60"
                    >
                      {busy ? 'Creating Account & MRN...' : 'Register & Open Patient Portal'}
                    </button>
                  </form>
                </motion.div>
              )}

              {mode === 'forgot' && (
                <motion.div
                  key={`forgot-${portal.key}`}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="mt-7"
                >
                  <h1 className="text-[24px] font-bold tracking-tight text-slate-900 sm:text-[26px]">
                    Reset your password
                  </h1>
                  <p className="mt-1 text-[14px] text-slate-500">
                    Recover access for {portal.name} using your registered {visual.identifierLabel.toLowerCase()}.
                  </p>

                  {resetStep === 'request' ? (
                    <form onSubmit={handleForgotRequest} className="mt-6 space-y-4">
                      <div>
                        <label
                          htmlFor="reset-identifier"
                          className="mb-1.5 block text-[13px] font-semibold text-slate-600"
                        >
                          {visual.identifierLabel}
                        </label>
                        <div className="flex h-12 items-center gap-2.5 rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 focus-within:border-[#0066FF] focus-within:bg-white">
                          <span className="shrink-0 text-[12.5px] font-bold text-[#0066FF]">
                            {visual.identifierBadge}
                          </span>
                          <input
                            id="reset-identifier"
                            type="text"
                            required
                            value={resetIdentifier}
                            onChange={(e) => setResetIdentifier(e.target.value)}
                            placeholder={visual.identifierPlaceholder}
                            className="w-full bg-transparent text-[14px] font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0066FF] text-[15px] font-semibold text-white shadow-[0_10px_22px_rgba(0,102,255,0.28)] hover:bg-[#0052CC] disabled:opacity-60"
                      >
                        {busy ? 'Sending Verification Code...' : 'Send Reset Code'}
                      </button>
                    </form>
                  ) : (
                    <form onSubmit={handleResetConfirm} className="mt-6 space-y-3.5">
                      <input
                        required
                        placeholder="6-Digit Verification Code"
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        className="h-11 w-full rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[14px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                      />
                      <input
                        required
                        type="password"
                        placeholder="New Password (min 8 chars)"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="h-11 w-full rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[14px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                      />
                      <input
                        required
                        type="password"
                        placeholder="Confirm New Password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="h-11 w-full rounded-xl border border-transparent bg-[#F3F5F8] px-3.5 text-[14px] font-medium text-slate-900 focus:border-[#0066FF] focus:bg-white focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={busy}
                        className="flex h-12 w-full items-center justify-center rounded-xl bg-[#0066FF] text-[15px] font-semibold text-white shadow-[0_10px_22px_rgba(0,102,255,0.28)] hover:bg-[#0052CC] disabled:opacity-60"
                      >
                        {busy ? 'Updating Password...' : 'Confirm Password Reset'}
                      </button>
                    </form>
                  )}

                  <div className="mt-4 text-center">
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setSuccessMsg('');
                        setMode('login');
                      }}
                      className="text-[14px] font-semibold text-[#0066FF] hover:underline"
                    >
                      Back to Login
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Bottom Clean Role Lock Indicator */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-[12px] text-slate-400">
            <span>Role-Locked: {portal.role}</span>
            <span>MICRO360 Enterprise Security</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function PortalAuthPage() {
  return <PortalAuthShell defaultMode="login" />;
}

export function PatientSelfRegisterPage() {
  return <PortalAuthShell defaultMode="register" />;
}
