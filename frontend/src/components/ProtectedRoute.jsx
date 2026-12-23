import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { hasRoleAccess } from '../utilities/roles';

export function ProtectedRoute({ allowedRoles = [] }) {
  const { isAuthenticated, user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F8FA] text-xs font-medium text-[#626A73] dark:bg-[#0B1320]">
        Verifying MICRO360 session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles.length > 0 && !hasRoleAccess(user?.role, allowedRoles)) {
    return <Navigate to="/erp/unauthorized" replace />;
  }

  return <Outlet />;
}
