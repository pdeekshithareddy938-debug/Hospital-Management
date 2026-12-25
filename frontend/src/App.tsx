import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from './store/useAuthStore';
import { LandingPage } from './pages/LandingPage';
import { PortalHubPage } from './pages/PortalHubPage';
import { PortalAuthPage, PatientSelfRegisterPage } from './pages/PortalAuthPage';
import { PortalShellRouter } from './pages/PortalShellRouter';

export function App() {
  const initSession = useAuthStore((s) => s.initSession);

  useEffect(() => {
    initSession();
  }, [initSession]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/portals" element={<PortalHubPage />} />
        <Route path="/register-patient" element={<PatientSelfRegisterPage />} />
        <Route path="/portal/:portalSlug/login" element={<PortalAuthPage />} />
        <Route path="/portal/:portalSlug/dashboard" element={<PortalShellRouter />} />
        <Route path="/portal/:portalSlug/:tabId" element={<PortalShellRouter />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
export default App;
