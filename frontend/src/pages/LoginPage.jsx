import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cross,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { Button, Input, Modal } from '../components/ui';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../context/ToastContext';
import { erpService } from '../services/erpService';
import { ROLE_META, USER_ROLES, getDefaultPortalPath } from '../utilities/roles';
import { ROLE_PORTAL_LIST } from '../utilities/rolePortals';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function LoginPage() {
  const {
    user: currentUser,
    isAuthenticated,
    loading,
    sessionExpiredMessage,
    clearSessionExpiredMessage,
    login,
    registerPatient,
    enterPreview,
  } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const identifierRef = useRef(null);
  const passwordRef = useRef(null);
  const [authError, setAuthError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [previewRole, setPreviewRole] = useState(USER_ROLES.SUPER_ADMIN);

  // Forgot & Reset Password modal state
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotStep, setForgotStep] = useState('request'); // 'request' | 'reset'
  const [forgotIdentifier, setForgotIdentifier] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [forgotMsg, setForgotMsg] = useState({ error: '', success: '' });
  const [forgotBusy, setForgotBusy] = useState(false);

  // Patient self-registration modal state
  const [registerOpen, setRegisterOpen] = useState(false);
  const [regForm, setRegForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    username: '',
    phone: '',
    password: '',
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

  if (!loading && isAuthenticated) {
    return <Navigate to={getDefaultPortalPath(currentUser?.role)} replace />;
  }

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
        const user = await login({ identifier, password, rememberMe: Boolean(values.rememberMe) });
        addToast({
          title: 'Signed in to MICRO360 ERP',
          message: `Welcome, ${user.firstName} ${user.lastName} (${ROLE_META[user.role]?.label || user.role})`,
          tone: 'success',
        });
        navigate(getDefaultPortalPath(user.role), { replace: true });
      } catch (err) {
        setAuthError(err.message || 'Authentication failed.');
      }
    })(e);
  };

  const handleSamplePreview = () => {
    enterPreview(previewRole);
    addToast({
      title: 'DEMO MODE Activated',
      message: `Previewing ${ROLE_META[previewRole]?.label || previewRole} using synthetic sample data.`,
      tone: 'info',
    });
    navigate(getDefaultPortalPath(previewRole), { replace: true });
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
      if (res?.data?.devResetToken) {
        setResetToken(res.data.devResetToken);
      }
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
      setForgotMsg({ error: 'Enter the valid reset token provided by MICRO360.', success: '' });
      return;
    }
    if (resetNewPassword.length < 8) {
      setForgotMsg({ error: 'New password must be at least 8 characters.', success: '' });
      return;
    }
    setForgotBusy(true);
    try {
      const res = await erpService.resetPassword({
        token: resetToken.trim(),
        newPassword: resetNewPassword,
      });
      setForgotMsg({ error: '', success: res.message });
      addToast({ title: 'Password Reset', message: 'You may now sign in with your new password.', tone: 'success' });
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
      return setRegError('Valid mobile phone number is required.');
    }
    if (regForm.password.length < 8) {
      return setRegError('Password must be at least 8 characters.');
    }
    setRegBusy(true);
    try {
      await registerPatient({
        firstName: regForm.firstName.trim(),
        lastName: regForm.lastName.trim(),
        email: regForm.email.trim(),
        ...(regForm.username.trim() ? { username: regForm.username.trim() } : {}),
        phone: regForm.phone.trim(),
        password: regForm.password,
      });
      addToast({
        title: 'Patient Account Created',
        message: 'Registered securely under PATIENT role. Please sign in.',
        tone: 'success',
      });
      setValue('identifier', regForm.email.trim());
      setRegisterOpen(false);
      setRegForm({ firstName: '', lastName: '', email: '', username: '', phone: '', password: '' });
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
            Back to Hospital Website
          </Link>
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
        </div>

        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2563EB]/20 bg-[#2563EB]/10 text-[#2563EB]">
            <Cross className="h-6 w-6 stroke-[2.5]" />
          </div>
          <h1 className="mt-3 text-2xl font-bold tracking-tight text-[#171717] dark:text-white">
            MICRO360 Portal Login
          </h1>
          <p className="mt-1 text-xs font-medium text-[#0F766E] dark:text-emerald-400">
            ONE HOSPITAL. EVERY DEPARTMENT. ONE SMART PLATFORM.
          </p>
        </div>

        <div className="mb-5 rounded-2xl border border-[#E8EAED] bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-[#626A73] dark:text-slate-400">
            Dedicated Role Portals
          </p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {ROLE_PORTAL_LIST.map((p) => (
              <Link
                key={p.key}
                to={p.loginPath}
                className="rounded-lg border border-[#E8EAED] bg-[#F7F8FA] px-2.5 py-1.5 text-center text-[11px] font-semibold text-[#171717] transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-700 dark:bg-[#0B1320] dark:text-slate-200"
              >
                {p.shortName} Login
              </Link>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-[#E8EAED] bg-white p-6 shadow-elevated sm:p-8 dark:border-slate-800 dark:bg-[#0F1E33]">
          {(authError || sessionExpiredMessage) && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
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
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  label="Hospital Email or Username"
                  placeholder="superadmin@micro360.local or superadmin"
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
                  id="login-password"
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
              Sign In to MICRO360 ERP
            </Button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E8EAED] dark:bg-slate-700" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#8898AA]">
              Or Role Demo Preview
            </span>
            <div className="h-px flex-1 bg-[#E8EAED] dark:bg-slate-700" />
          </div>

          <div className="space-y-3 rounded-xl border border-[#E8EAED] bg-[#F7F8FA] p-3.5 dark:border-slate-700 dark:bg-[#0B1320]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold">
                <Lock className="h-3.5 w-3.5 text-[#2563EB]" />
                Local Sample Preview Mode
              </span>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                DEMO MODE
              </span>
            </div>
            <select
              aria-label="Select Preview Role"
              value={previewRole}
              onChange={(e) => setPreviewRole(e.target.value)}
              className="h-10 w-full rounded-lg border border-[#E8EAED] bg-white px-3 text-xs font-medium dark:border-slate-700 dark:bg-[#0F1E33]"
            >
              {Object.values(USER_ROLES).map((r) => (
                <option key={r} value={r}>
                  {ROLE_META[r]?.label || r}
                </option>
              ))}
            </select>
            <Button variant="outline" className="w-full" icon={Eye} onClick={handleSamplePreview}>
              Launch Role Preview
            </Button>
          </div>
        </div>
      </div>

      <Modal
        isOpen={forgotOpen}
        onClose={() => setForgotOpen(false)}
        title="Reset Account Password"
        subtitle={
          forgotStep === 'request'
            ? 'Request a time-limited password reset token without revealing account existence.'
            : 'Enter your reset token and choose a strong new password.'
        }
      >
        {forgotStep === 'request' ? (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            {forgotMsg.error && (
              <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{forgotMsg.error}</p>
            )}
            <Input
              id="fp-identifier"
              type="text"
              label="Hospital Email or Username"
              value={forgotIdentifier}
              onChange={(e) => setForgotIdentifier(e.target.value)}
              placeholder="name@micro360.local or username"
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
                Already have a reset token?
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
              id="fp-token"
              type="text"
              label="Password Reset Token"
              value={resetToken}
              onChange={(e) => setResetToken(e.target.value)}
              placeholder="Paste reset token"
            />
            <Input
              id="fp-new-pw"
              type="password"
              label="New Password (min 8 chars)"
              value={resetNewPassword}
              onChange={(e) => setResetNewPassword(e.target.value)}
              placeholder="Enter new password"
            />
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setForgotMsg({ error: '', success: '' });
                  setForgotStep('request');
                }}
                className="text-xs font-semibold text-[#626A73] hover:underline"
              >
                Back to request
              </button>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setForgotOpen(false)}>Close</Button>
                <Button type="submit" size="sm" loading={forgotBusy} icon={KeyRound}>Reset Password</Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      <Modal
        isOpen={registerOpen}
        onClose={() => setRegisterOpen(false)}
        title="Patient Portal Registration"
        subtitle="Self-registration strictly creates a PATIENT account. Staff accounts are provisioned by Super Admin."
      >
        <form onSubmit={handlePatientRegister} className="space-y-3">
          {regError && (
            <p className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{regError}</p>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="reg-first"
              label="First Name"
              value={regForm.firstName}
              onChange={(e) => setRegForm((p) => ({ ...p, firstName: e.target.value }))}
            />
            <Input
              id="reg-last"
              label="Last Name"
              value={regForm.lastName}
              onChange={(e) => setRegForm((p) => ({ ...p, lastName: e.target.value }))}
            />
          </div>
          <Input
            id="reg-email"
            type="email"
            label="Email Address"
            value={regForm.email}
            onChange={(e) => setRegForm((p) => ({ ...p, email: e.target.value }))}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              id="reg-username"
              label="Username (Optional)"
              value={regForm.username}
              onChange={(e) => setRegForm((p) => ({ ...p, username: e.target.value }))}
            />
            <Input
              id="reg-phone"
              label="Mobile Phone"
              value={regForm.phone}
              onChange={(e) => setRegForm((p) => ({ ...p, phone: e.target.value }))}
            />
          </div>
          <Input
            id="reg-password"
            type="password"
            label="Password (min 8 characters)"
            value={regForm.password}
            onChange={(e) => setRegForm((p) => ({ ...p, password: e.target.value }))}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setRegisterOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={regBusy} icon={UserPlus}>Create Patient Account</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
