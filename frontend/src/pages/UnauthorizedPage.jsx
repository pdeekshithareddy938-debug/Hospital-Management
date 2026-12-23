import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { ROLE_META, getDefaultPortalPath } from '../utilities/roles';
import { Button } from '../components/ui';

export function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const homePath = user ? getDefaultPortalPath(user.role) : '/login';
  const roleLabel = user ? ROLE_META[user.role]?.label || user.role : 'Guest';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] px-4 py-12 dark:bg-[#0B1320]">
      <div className="w-full max-w-md rounded-2xl border border-[#E8EAED] bg-white p-8 text-center shadow-elevated dark:border-slate-800 dark:bg-[#0F1E33]">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
          <ShieldAlert className="h-7 w-7" />
        </div>
        <p className="mt-4 text-xs font-bold uppercase tracking-wider text-rose-600 dark:text-rose-400">
          403 • Unauthorized Access
        </p>
        <h1 className="mt-1 text-xl font-bold text-[#171717] dark:text-white">
          Restricted Hospital Portal
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-[#626A73] dark:text-slate-300">
          Your signed-in role (<span className="font-semibold text-[#171717] dark:text-white">{roleLabel}</span>) does
          not have permission to open this portal or clinical workflow. All unauthorized access attempts are recorded in
          the hospital audit log.
        </p>
        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
          <Link to={homePath}>
            <Button icon={ArrowLeft} className="w-full sm:w-auto">
              Return to My Dashboard
            </Button>
          </Link>
          {user && (
            <Button variant="outline" icon={LogOut} onClick={handleLogout}>
              Sign Out
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
