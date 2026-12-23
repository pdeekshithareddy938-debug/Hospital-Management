import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { erpService } from '../services/erpService';
import {
  clearStoredToken,
  getStoredToken,
  hasCsrfSessionCookie,
  onSessionExpired,
  refreshAccessToken,
  setStoredToken,
} from '../services/apiClient';
import { ROLE_META, USER_ROLES } from '../utilities/roles';

const AuthContext = createContext(null);
const LEGACY_TOKEN_KEY = 'm360_erp_token';
const PREVIEW_KEY = 'm360_erp_preview';

function clearSessionStorage() {
  clearStoredToken();
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  sessionStorage.removeItem(LEGACY_TOKEN_KEY);
  sessionStorage.removeItem(PREVIEW_KEY);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [sessionMode, setSessionMode] = useState(null); // 'api' | 'sample_preview' | null
  const [loading, setLoading] = useState(true);
  const [sessionExpiredMessage, setSessionExpiredMessage] = useState('');

  useEffect(() => {
    return onSessionExpired((err) => {
      clearSessionStorage();
      setUser(null);
      setPermissions([]);
      setSessionMode(null);
      setSessionExpiredMessage(err?.message || 'Your session has expired. Please sign in again.');
    });
  }, []);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const previewRaw = sessionStorage.getItem(PREVIEW_KEY);

      if (previewRaw && !getStoredToken()) {
        try {
          const parsed = JSON.parse(previewRaw);
          if (parsed?.user && active) {
            setUser(parsed.user);
            setPermissions([]);
            setSessionMode('sample_preview');
            setLoading(false);
            return;
          }
        } catch {
          clearSessionStorage();
        }
      }

      if (hasCsrfSessionCookie()) {
        try {
          const data = await refreshAccessToken();
          if (active) {
            setUser(data.user);
            setPermissions(data.permissions || []);
            setSessionMode('api');
          }
        } catch {
          clearSessionStorage();
        }
      } else {
        // Remove any legacy plain-storage token from pre-Phase 3 builds
        localStorage.removeItem(LEGACY_TOKEN_KEY);
        sessionStorage.removeItem(LEGACY_TOKEN_KEY);
      }

      if (active) setLoading(false);
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ identifier, email, password, rememberMe = true, portalKey }) => {
    const loginPayload = {
      identifier: (identifier || email || '').trim(),
      password,
      rememberMe: Boolean(rememberMe),
      ...(portalKey ? { portalKey } : {}),
    };
    const data = await erpService.login(loginPayload);
    clearSessionStorage();
    setStoredToken(data.accessToken);
    setSessionExpiredMessage('');
    setUser(data.user);
    setPermissions(data.permissions || []);
    setSessionMode('api');
    return data.user;
  }, []);

  const registerPatient = useCallback(async (payload) => {
    return erpService.registerPatient(payload);
  }, []);

  const enterPreview = useCallback((role = USER_ROLES.SUPER_ADMIN) => {
    const meta = ROLE_META[role] || ROLE_META[USER_ROLES.SUPER_ADMIN];
    const previewUser = {
      id: `demo-${role.toLowerCase()}`,
      email: `${role.toLowerCase()}@demo.micro360.local`,
      username: `demo.${role.toLowerCase()}`,
      firstName: 'Demo',
      lastName: meta.label,
      role,
    };
    clearSessionStorage();
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify({ user: previewUser }));
    setSessionExpiredMessage('');
    setUser(previewUser);
    setPermissions([]);
    setSessionMode('sample_preview');
    return previewUser;
  }, []);

  const logout = useCallback(async () => {
    if (sessionMode === 'api') await erpService.logout();
    clearSessionStorage();
    setUser(null);
    setPermissions([]);
    setSessionMode(null);
    setSessionExpiredMessage('');
  }, [sessionMode]);

  const value = useMemo(
    () => ({
      user,
      permissions,
      sessionMode,
      isAuthenticated: Boolean(user),
      loading,
      sessionExpiredMessage,
      clearSessionExpiredMessage: () => setSessionExpiredMessage(''),
      login,
      registerPatient,
      enterPreview,
      logout,
    }),
    [user, permissions, sessionMode, loading, sessionExpiredMessage, login, registerPatient, enterPreview, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
