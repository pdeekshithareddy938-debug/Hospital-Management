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
import { SubmoduleRouter } from './modules/SubmoduleRouter';
import { PortalDashboardView } from './modules/PortalDashboardView';
import { getPortalById } from './utilities/portalRegistry';
import { USER_ROLES, getDefaultPortalPath } from './utilities/roles';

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

                {/* Single Centralized Login & Unauthorized Access */}
                <Route path="/login" element={<LoginPage />} />
                <Route path="/unauthorized" element={<UnauthorizedPage />} />

                {/* 6 Core Role-Based Protected Portals */}
                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/super-admin/dashboard" element={<PortalDashboardView portal={getPortalById('administration')} />} />
                  </Route>
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.DOCTOR]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/doctor/dashboard" element={<PortalDashboardView portal={getPortalById('patient-doctor-services')} />} />
                  </Route>
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.NURSE]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/nurse/dashboard" element={<PortalDashboardView portal={getPortalById('patient-care')} />} />
                  </Route>
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.RECEPTIONIST]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/reception/dashboard" element={<PortalDashboardView portal={getPortalById('patient-care')} />} />
                  </Route>
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.BILLING_STAFF, USER_ROLES.ACCOUNTANT, USER_ROLES.INSURANCE_MANAGER]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/billing/dashboard" element={<PortalDashboardView portal={getPortalById('finance-insurance')} />} />
                  </Route>
                </Route>

                <Route element={<ProtectedRoute allowedRoles={[USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT]} />}>
                  <Route element={<ErpLayout />}>
                    <Route path="/patient/dashboard" element={<PortalDashboardView portal={getPortalById('patient-doctor-services')} />} />
                  </Route>
                </Route>

                {/* Unified 8-Portal Enterprise ERP */}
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
            </SocketProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
