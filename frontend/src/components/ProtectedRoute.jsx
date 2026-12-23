import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getPortalConfigFromPath } from '../utilities/rolePortals';
import { hasRoleAccess } from '../utilities/roles';

export function ProtectedRoute({ allowedRoles = [] }) {
  const { isAuthenticated, user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] text-xs font-medium text-[#626A73] dark:bg-[#0B1320]">
        Verifying MICRO360 session...
      </div>
    );
  }

  if (!isAuthenticated) {
    const portalLogin = getPortalConfigFromPath(location.pathname)?.loginPath || '/login';
    return <Navigate to={portalLogin} replace />;
  }

  if (allowedRoles.length > 0 && !hasRoleAccess(user?.role, allowedRoles)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <Outlet />;
}
