import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { Button, Input, Modal } from './ui';
import { PortalSwitcher } from './PortalSwitcher';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { erpService } from '../services/erpService';
import { ROLE_PORTAL_LIST } from '../utilities/rolePortals';
import { ROLE_META, getDefaultPortalPath } from '../utilities/roles';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function PortalLoginView({ portal, icon: PortalIcon, placeholderIdentifier = 'email or username' }) {
  const {
    user: currentUser,
    isAuthenticated,
    loading,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
    login,
    registerPatient,
    enterPreview,
    logout,
  } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const identifierRef = useRef(null);
  const passwordRef = useRef(null);
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot & Reset Password modal
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState('request');
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ error: '', success: '' });
  const [forgotBusy, setForgotBusy] = useState(false);

  // Patient self-registration modal (Patient Portal only)
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    phone: '',
    dateOfBirth: '',
    gender: 'MALE',
    bloodGroup: '',
    address: '',
    emergencyContact: '',
    emergencyPhone: '',
    password: '',
    confirmPassword: '',
  });
  const [regError, setRegError] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  const {
    control,
    register,
    handleSubmit,
    setValue,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    mode: 'onSubmit',
    defaultValues: { identifier: '', password: '', rememberMe: true },
  });

  if (!loading && isAuthenticated && portal.loginAllowedRoles.includes(currentUser?.role)) {
    return <Navigate to={portal.dashboardPath} replace />;
  }

  const wrongPortalSessionActive =
    !loading && isAuthenticated && !portal.loginAllowedRoles.includes(currentUser?.role);

  const onFormSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (sessionExpiredMessage) clearSessionExpiredMessage();

    const domIdentifier = identifierRef.current?.value ?? '';
    const domPassword = passwordRef.current?.value ?? '';
    if (domIdentifier) setValue('identifier', domIdentifier, { shouldValidate: false });
    if (domPassword) setValue('password', domPassword, { shouldValidate: false });

    await handleSubmit(async (values) => {
      const identifier = (values.identifier || domIdentifier).trim();
      const password = values.password || domPassword;

      if (!identifier) return setError('identifier', { message: 'Hospital email or username is required.' });
      if (identifier.length < 3) return setError('identifier', { message: 'Enter a valid email or username.' });
      if (!password) return setError('password', { message: 'Password is required.' });
      if (password.length < 8) return setError('password', { message: 'Password must be at least 8 characters.' });

      clearErrors();
      try {
        const user = await login({
          identifier,
          password,
          rememberMe: Boolean(values.rememberMe),
          portalKey: portal.key,
        });
        addToast({
          title: `Signed in to ${portal.name}`,
          message: `Welcome, ${user.firstName} ${user.lastName} (${ROLE_META[user.role]?.label || user.role})`,
          tone: 'success',
        });
        navigate(portal.dashboardPath, { replace: true });
      } catch (err) {
        setAuthError(err.message || 'Authentication failed.');
      }
    })(e);
  };

  const handlePortalPreview = () => {
    const previewRole = portal.loginAllowedRoles[0];
    enterPreview(previewRole);
    addToast({
      title: 'DEMO MODE Activated',
      message: `Previewing ${portal.name} using synthetic sample data.`,
      tone: 'info',
    });
    navigate(portal.dashboardPath, { replace: true });
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setForgotMsg({ error: '', success: '' });
    if (forgotIdentifier.trim().length < 3) {
      setForgotMsg({ error: 'Enter your registered hospital email or username.', success: '' });
      return;
    }
    setForgotBusy(true);
    try {
      const res = await erpService.forgotPassword(forgotIdentifier.trim());
      if (res?.data?.devResetToken) setResetToken(res.data.devResetToken);
      setForgotMsg({ error: '', success: res.message });
      setForgotStep('reset');
    } catch (err) {
      setForgotMsg({ error: err.message, success: '' });
    } finally {
      setForgotBusy(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setForgotMsg({ error: '', success: '' });
    if (resetToken.trim().length < 16) {
      setForgotMsg({ error: 'Enter the valid reset token.', success: '' });
      return;
    }
    if (resetNewPassword.length < 8) {
      setForgotMsg({ error: 'New password must be at least 8 characters.', success: '' });
      return;
    }
    setForgotBusy(true);
    try {
      const res = await erpService.resetPassword({ token: resetToken.trim(), newPassword: resetNewPassword });
      setForgotMsg({ error: '', success: res.message });
      setResetNewPassword('');
    } catch (err) {
      setForgotMsg({ error: err.message, success: '' });
    } finally {
      setForgotBusy(false);
    }
  };

  const handlePatientRegister = async (e) => {
    e.preventDefault();
    setRegError('');
    if (!regForm.firstName.trim() || !regForm.lastName.trim()) {
      return setRegError('First name and last name are required.');
    }
    if (!EMAIL_RE.test(regForm.email.trim())) {
      return setRegError('Valid email address is required.');
    }
    if (regForm.phone.trim().length < 7) {
      return setRegError('Valid phone number is required.');
    }
    if (regForm.password.length < 8) {
      return setRegError('Password must be at least 8 characters.');
    }
    if (regForm.password !== regForm.confirmPassword) {
      return setRegError('Password and confirm password do not match.');
    }
    setRegBusy(true);
    try {
      const res = await registerPatient({
        firstName: regForm.firstName.trim(),
        lastName: regForm.lastName.trim(),
        email: regForm.email.trim(),
        ...(regForm.username.trim() ? { username: regForm.username.trim() } : {}),
        phone: regForm.phone.trim(),
        ...(regForm.dateOfBirth ? { dateOfBirth: regForm.dateOfBirth } : {}),
        gender: regForm.gender,
        ...(regForm.bloodGroup.trim() ? { bloodGroup: regForm.bloodGroup.trim() } : {}),
        ...(regForm.address.trim() ? { address: regForm.address.trim() } : {}),
        ...(regForm.emergencyContact.trim() ? { emergencyContact: regForm.emergencyContact.trim() } : {}),
        ...(regForm.emergencyPhone.trim() ? { emergencyPhone: regForm.emergencyPhone.trim() } : {}),
        password: regForm.password,
      });
      const registeredEmail = regForm.email.trim();
      const registeredPassword = regForm.password;
      const assignedMrn = res?.data?.mrn ? ` (${res.data.mrn})` : '';
      setValue('identifier', registeredEmail);
      setRegisterOpen(false);
      setRegForm({
        firstName: '',
        lastName: '',
        email: '',
        username: '',
        phone: '',
        dateOfBirth: '',
        gender: 'MALE',
        bloodGroup: '',
        address: '',
        emergencyContact: '',
        emergencyPhone: '',
        password: '',
        confirmPassword: '',
      });
      try {
        await login({
          identifier: registeredEmail,
          password: registeredPassword,
          rememberMe: true,
          portalKey: portal.key,
        });
        addToast({
          title: 'Welcome to MICRO360 Patient Portal',
          message: `Account created${assignedMrn} and signed in automatically.`,
          tone: 'success',
        });
        navigate(portal.dashboardPath, { replace: true });
      } catch {
        addToast({
          title: 'Patient Account Created',
          message: `Registered under PATIENT role${assignedMrn}. Please sign in with your new credentials.`,
          tone: 'success',
        });
      }
    } catch (err) {
      setRegError(err.message || 'Registration failed.');
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F7F8FA] px-4 py-10 dark:bg-[#0B1320]">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-4 flex items-center justify-between">
          <Link to="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            Hospital Website
          </Link>
          {portal.key === 'PATIENT' ? (
            <button
              type="button"
              onClick={() => {
                setRegError('');
                setRegisterOpen(true);
              }}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline dark:text-emerald-400"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Patient Sign Up
            </button>
          ) : (
            <Link to="/login" className="text-xs font-semibold text-[#626A73] hover:text-[#2563EB] dark:text-slate-300">
              All Portals
            </Link>
          )}
        </div>

        <div className="mb-6 flex flex-col items-center text-center">
          <div className={`flex h-12 w-12 items-center justify-center rounded-xl text-white shadow-sm ${portal.accentBg}`}>
            <PortalIcon className="h-6 w-6 stroke-[2.2]" />
          </div>
          <span className="mt-3 inline-flex items-center gap-1 rounded-full border border-[#E8EAED] bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#626A73] dark:border-slate-700 dark:bg-[#0F1E33] dark:text-slate-300">
            <ShieldCheck className="h-3 w-3 text-[#0F766E]" />
            MICRO360 Role-Locked Portal
          </span>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-[#171717] dark:text-white">
            {portal.name} Login
          </h1>
          <p className="mt-1 max-w-sm text-xs text-[#626A73] dark:text-slate-400">
            {portal.description}
          </p>
        </div>

        <div className="mb-4">
          <PortalSwitcher variant="card" currentPortalKey={portal.key} />
        </div>

        <div className="rounded-2xl border border-[#E8EAED] bg-white p-6 shadow-elevated sm:p-8 dark:border-slate-800 dark:bg-[#0F1E33]">
          {wrongPortalSessionActive && (
            <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">
                Active session detected as {ROLE_META[currentUser?.role]?.label || currentUser?.role}
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Link
                  to={getDefaultPortalPath(currentUser?.role)}
                  className="font-semibold text-[#2563EB] hover:underline"
                >
                  Open My Dashboard →
                </Link>
                <button
                  type="button"
                  onClick={logout}
                  className="font-semibold text-rose-600 hover:underline"
                >
                  Sign Out to Switch Account
                </button>
              </div>
            </div>
          )}

          {(authError || sessionExpiredMessage) && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{authError || sessionExpiredMessage}</span>
            </div>
          )}

          <form onSubmit={onFormSubmit} className="space-y-4" noValidate>
            <Controller
              name="identifier"
              control={control}
              render={({ field }) => (
                <Input
                  id={`login-identifier-${portal.slug}`}
                  type="text"
                  autoComplete="username"
                  label="Hospital Email or Username"
                  placeholder={placeholderIdentifier}
                  ref={(n) => {
                    identifierRef.current = n;
                    field.ref(n);
                  }}
                  value={field.value}
                  onChange={(e) => {
                    field.onChange(e.target.value);
                    if (errors.identifier) clearErrors('identifier');
                  }}
                  onBlur={field.onBlur}
                  error={errors.identifier?.message}
                />
              )}
            />

            <Controller
              name="password"
              control={control}
              render={({ field }) => (
                <Input
                  id={`login-password-${portal.slug}`}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  label="Password"
                  placeholder="Enter your password"
                  ref={(n) => {
                    passwordRef.current = n;
                    field.ref(n);
                  }}
                  value={field.value}
                  onChange={(e) => {
                    field.onChange(e.target.value);
                    if (errors.password) clearErrors('password');
                  }}
                  onBlur={field.onBlur}
                  error={errors.password?.message}
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      className="rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  }
                />
              )}
            />

            <div className="flex items-center justify-between text-xs">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[#626A73] dark:text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-[#E8EAED] text-[#2563EB]"
                  {...register('rememberMe')}
                />
                <span>Remember me</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  setForgotIdentifier(identifierRef.current?.value || '');
                  setForgotStep('request');
                  setForgotMsg({ error: '', success: '' });
                  setResetNewPassword('');
                  setForgotOpen(true);
                }}
                className="font-semibold text-[#2563EB] hover:underline"
              >
                Forgot password?
              </button>
            </div>

            <Button type="submit" className="w-full" loading={isSubmitting} icon={LogIn}>
              Sign In to {portal.shortName} Portal
            </Button>
          </form>

          {portal.key === 'PATIENT' && (
            <div className="mt-4 rounded-xl border border-tealclinical/30 bg-[#F0FDFA] p-3 text-center dark:border-emerald-900/50 dark:bg-emerald-950/20">
              <p className="text-xs text-[#172B3A] dark:text-slate-200">
                New to MICRO360 Hospital? Create your own online account — no Reception visit required.
              </p>
              <button
                type="button"
                onClick={() => {
                  setRegError('');
                  setRegisterOpen(true);
                }}
                className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0D9488]"
              >
                <UserPlus className="h-4 w-4" />
                New Patient? Register Here
              </button>
            </div>
          )}

          <div className="mt-4 rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3 dark:border-slate-700 dark:bg-[#0B1320]">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#626A73] dark:text-slate-300">
                <Lock className="h-3 w-3 text-[#2563EB]" />
                {portal.shortName} Demo Preview
              </span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                DEMO MODE
              </span>
            </div>
            <Button variant="outline" size="sm" className="w-full" icon={Eye} onClick={handlePortalPreview}>
              Launch {portal.shortName} Sample Preview
            </Button>
          </div>
        </div>

        {/* Cross-portal navigation bar */}
        <div className="mt-5 text-center">
          <p className="mb-2 text-[11px] font-medium text-[#626A73] dark:text-slate-400">
            Switch Portal Login:
          </p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {ROLE_PORTAL_LIST.map((p) => (
              <Link
                key={p.key}
                to={p.loginPath}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  p.key === portal.key
                    ? 'border-[#2563EB] bg-[#2563EB]/10 font-semibold text-[#2563EB]'
                    : 'border-[#E8EAED] bg-white text-[#626A73] hover:text-[#171717] dark:border-slate-800 dark:bg-[#0F1E33] dark:text-slate-300'
                }`}
              >
                {p.shortName}
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Forgot & Reset Password Modal */}
      <Modal
        isOpen={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Account Password"
        subtitle={
          forgotStep === 'request'
            ? 'Request a time-limited password reset token without revealing account existence.'
            : 'Enter your reset token and choose a new password.'
        }
      >
        {forgotStep === 'request' ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {forgotMsg.error && (
              <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{forgotMsg.error}</p>
            )}
            <Input
              id={`fp-id-${portal.slug}`}
              type="text"
              label="Hospital Email or Username"
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder={placeholderIdentifier}
            />
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setForgotMsg({ error: '', success: '' });
                  setForgotStep('reset');
                }}
                className="text-xs font-semibold text-[#2563EB] hover:underline"
              >
                Have a reset token?
              </button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setForgotOpen(false)}>Close</Button>
                <Button type="submit" size="sm" loading={forgotBusy} icon={KeyRound}>Request Reset</Button>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={handleResetSubmit} className="space-y-4">
            {forgotMsg.error && (
              <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{forgotMsg.error}</p>
            )}
            {forgotMsg.success && (
              <div className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{forgotMsg.success}</span>
              </div>
            )}
            <Input
              id={`fp-tok-${portal.slug}`}
              type="text"
              label="Password Reset Token"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
            />
            <Input
              id={`fp-pw-${portal.slug}`}
              type="password"
              label="New Password (min 8 chars)"
              value={resetNewPassword}
              onChange={(e) => setResetNewPassword(e.target.value)}
            />
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => setForgotStep('request')}
                className="text-xs font-semibold text-[#626A73] hover:underline"
              >
                Back
              </button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setForgotOpen(false)}>Close</Button>
                <Button type="submit" size="sm" loading={forgotBusy} icon={KeyRound}>Reset Password</Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Patient Self-Registration Modal */}
      {portal.key === 'PATIENT' && (
        <Modal
          isOpen={registerOpen}
          onClose={() => setRegisterOpen(false)}
          title="Patient Portal Registration"
          subtitle="Self-registration strictly creates a PATIENT account."
        >
          <form onSubmit={handlePatientRegister} className="space-y-3">
            {regError && <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{regError}</p>}
            <div className="grid grid-cols-2 gap-3">
              <Input label="First Name" value={regForm.firstName} onChange={(e) => setRegForm((p) => ({ ...p, firstName: e.target.value }))} />
              <Input label="Last Name" value={regForm.lastName} onChange={(e) => setRegForm((p) => ({ ...p, lastName: e.target.value }))} />
            </div>
            <Input type="email" label="Email Address" value={regForm.email} onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Date of Birth" type="date" value={regForm.dateOfBirth} onChange={(e) => setRegForm((p) => ({ ...p, dateOfBirth: e.target.value }))} />
              <div>
                <label className="mb-1 block text-xs font-medium text-[#172B3A] dark:text-slate-300">Gender</label>
                <select className="h-10 w-full rounded-lg border border-[#E8EAED] bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={regForm.gender} onChange={(e) => setRegForm((p) => ({ ...p, gender: e.target.value }))}>
                  <option value="MALE">Male</option>
                  <option value="FEMALE">Female</option>
                  <option value="OTHER">Other</option>
                  <option value="PREFER_NOT_TO_SAY">Prefer not to say</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Mobile Phone" value={regForm.phone} onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))} />
              <Input label="Blood Group (Optional)" placeholder="O+" value={regForm.bloodGroup} onChange={(e) => setRegForm((p) => ({ ...p, bloodGroup: e.target.value }))} />
            </div>
            <Input label="Address (Optional)" placeholder="Synthetic residential address" value={regForm.address} onChange={(e) => setRegForm((p) => ({ ...p, address: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Emergency Contact Name" value={regForm.emergencyContact} onChange={(e) => setRegForm((p) => ({ ...p, emergencyContact: e.target.value }))} />
              <Input label="Emergency Contact Phone" value={regForm.emergencyPhone} onChange={(e) => setRegForm((p) => ({ ...p, emergencyPhone: e.target.value }))} />
            </div>
            <Input label="Username (Optional)" value={regForm.username} onChange={(e) => setRegForm((p) => ({ ...p, username: e.target.value }))} />
            <div className="grid grid-cols-2 gap-3">
              <Input type="password" label="Password (min 8 chars)" value={regForm.password} onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))} />
              <Input type="password" label="Confirm Password" value={regForm.confirmPassword} onChange={(e) => setRegForm((p) => ({ ...p, confirmPassword: e.target.value }))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setRegisterOpen(false)}>Cancel</Button>
              <Button type="submit" size="sm" loading={regBusy} icon={UserPlus}>Create Patient Account</Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
