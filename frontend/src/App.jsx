import { Suspense, lazy } from 'react';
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
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { SuperAdminLoginPage } from './pages/portals/SuperAdminLoginPage';
import { DoctorLoginPage } from './pages/portals/DoctorLoginPage';
import { NurseLoginPage } from './pages/portals/NurseLoginPage';
import { ReceptionLoginPage } from './pages/portals/ReceptionLoginPage';
import { BillingLoginPage } from './pages/portals/BillingLoginPage';
import { PatientLoginPage } from './pages/portals/PatientLoginPage';
const SubmoduleRouter = lazy(() => import('./modules/SubmoduleRouter').then((m) => ({ default: m.SubmoduleRouter })));
const RoleDashboardView = lazy(() => import('./modules/RoleDashboardView').then((m) => ({ default: m.RoleDashboardView })));
import { ROLE_PORTAL_LIST } from './utilities/rolePortals';
import { getDefaultPortalPath } from './utilities/roles';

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

const PORTAL_LOGIN_COMPONENTS = {
  SUPER_ADMIN: <SuperAdminLoginPage />,
  DOCTOR: <DoctorLoginPage />,
  NURSE: <NurseLoginPage />,
  RECEPTION: <ReceptionLoginPage />,
  BILLING: <BillingLoginPage />,
  PATIENT: <PatientLoginPage />,
};

function DefaultRoleRedirect() {
  const { user } = useAuth();
  return <Navigate to={getDefaultPortalPath(user?.role)} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <SocketProvider>
              <Suspense
                fallback={
                  <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] text-xs font-semibold text-[#626A73] dark:bg-[#0B1320] dark:text-slate-300">
                    Loading MICRO360 Workspace...
                  </div>
                }
              >
                <Routes>
                {/* Public Hospital Website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  {PUBLIC_SUB_ROUTES.map((routePath) => (
                    <Route key={routePath} path={routePath} element={<PublicSectionPage routePath={routePath} />} />
                  ))}
                </Route>

                {/* Central Portal Hub & 6 Separate Role Login Pages */}
                <Route path="/login" element={<LoginPage />} />
                {ROLE_PORTAL_LIST.map((portal) => (
                  <Route
                    key={portal.loginPath}
                    path={portal.loginPath}
                    element={PORTAL_LOGIN_COMPONENTS[portal.key]}
                  />
                ))}
                <Route path="/unauthorized" element={<UnauthorizedPage />} />

                {/* 6 Dedicated Role Portals with Protected Routes, Dashboards & Modules */}
                {ROLE_PORTAL_LIST.map((portal) => (
                  <Route
                    key={portal.key}
                    element={<ProtectedRoute allowedRoles={portal.routeAllowedRoles} />}
                  >
                    <Route element={<ErpLayout />}>
                      <Route
                        path={portal.dashboardPath}
                        element={<RoleDashboardView portalKey={portal.key} />}
                      />
                      <Route
                        path={`/${portal.slug}`}
                        element={<Navigate to={portal.dashboardPath} replace />}
                      />
                      {portal.navItems
                        .filter((item) => item.portalId && item.submoduleSlug)
                        .map((item) => (
                          <Route
                            key={item.path}
                            path={item.path}
                            element={
                              <SubmoduleRouter
                                portalIdOverride={item.portalId}
                                submoduleSlugOverride={item.submoduleSlug}
                              />
                            }
                          />
                        ))}
                    </Route>
                  </Route>
                ))}

                {/* Unified 8-Portal Enterprise ERP (Preserved) */}
                <Route element={<ProtectedRoute />}>
                  <Route path="/erp" element={<ErpLayout />}>
                    <Route index element={<DefaultRoleRedirect />} />
                    <Route path="dashboard" element={<DefaultRoleRedirect />} />
                    <Route path="unauthorized" element={<UnauthorizedPage />} />
                    <Route path="portal/:portalId/:submoduleSlug" element={<SubmoduleRouter />} />
                    <Route path="portal/:portalId" element={<SubmoduleRouter />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Suspense>
            </SocketProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
