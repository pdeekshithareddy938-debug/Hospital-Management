import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { PublicLayout } from './layouts/PublicLayout';
import { ErpLayout } from './layouts/ErpLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { HomePage } from './pages/public/HomePage';
import { PublicSectionPage } from './pages/public/PublicSectionPage';
import { LoginPage } from './pages/LoginPage';
import { SubmoduleRouter } from './modules/SubmoduleRouter';
import { getDefaultPortalPath } from './utilities/roles';
import { Card } from './components/ui';

const PUBLIC_SUB_ROUTES = [
  '/about',
  '/leadership',
  '/departments',
  '/doctors',
  '/specialities',
  '/facilities',
  '/services',
  '/appointments/book',
  '/patient-portal',
  '/health-packages',
  '/insurance',
  '/emergency-services',
  '/blood-bank',
  '/health-checkups',
  '/feedback',
  '/careers',
  '/news',
  '/contact',
];

function DefaultRoleRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDefaultPortalPath(user?.role)} replace />;
}

function UnauthorizedScreen() {
  return (
    <Card title="Restricted Clinical / Administrative Route">
      <p className="text-xs text-[#626A73]">
        Your current role does not have permission to access this portal or submodule.
      </p>
    </Card>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SocketProvider>
              <Routes>
                {/* Public Hospital Website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  {PUBLIC_SUB_ROUTES.map((routePath) => (
                    <Route key={routePath} path={routePath} element={<PublicSectionPage routePath={routePath} />} />
                  ))}
                </Route>

                {/* Single Centralized Login */}
                <Route path="/login" element={<LoginPage />} />

                {/* Unified 8-Portal Enterprise ERP */}
                <Route element={<ProtectedRoute />}>
                  <Route path="/erp" element={<ErpLayout />}>
                    <Route index element={<DefaultRoleRedirect />} />
                    <Route path="dashboard" element={<DefaultRoleRedirect />} />
                    <Route path="unauthorized" element={<UnauthorizedScreen />} />
                    <Route path="portal/:portalId/:submoduleSlug" element={<SubmoduleRouter />} />
                    <Route path="portal/:portalId" element={<SubmoduleRouter />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </SocketProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
