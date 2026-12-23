import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { erpService } from '../services/erpService';
import { getStoredToken } from '../services/apiClient';
import { ROLE_META, USER_ROLES } from '../utilities/roles';

const AuthContext = createContext(null);
const TOKEN_KEY = 'm360_erp_token';
const PREVIEW_KEY = 'm360_erp_preview';

function clearStorage() {
  localStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(TOKEN_KEY);
  sessionStorage.removeItem(PREVIEW_KEY);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [sessionMode, setSessionMode] = useState(null); // 'api' | 'sample_preview' | null
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function hydrate() {
      const previewRaw = sessionStorage.getItem(PREVIEW_KEY);
      const token = getStoredToken();

      if (previewRaw && !token) {
        try {
          const parsed = JSON.parse(previewRaw);
          if (parsed?.user && active) {
            setUser(parsed.user);
            setSessionMode('sample_preview');
            setLoading(false);
            return;
          }
        } catch {
          clearStorage();
        }
      }

      if (token) {
        try {
          const data = await erpService.me();
          if (active) {
            setUser(data.user);
            setSessionMode('api');
          }
        } catch {
          clearStorage();
        }
      }

      if (active) setLoading(false);
    }
    hydrate();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ email, password, rememberMe = true }) => {
    const data = await erpService.login({ email, password, rememberMe });
    clearStorage();
    (rememberMe ? localStorage : sessionStorage).setItem(TOKEN_KEY, data.accessToken);
    setUser(data.user);
    setSessionMode('api');
    return data.user;
  }, []);

  const enterPreview = useCallback((role = USER_ROLES.SUPER_ADMIN) => {
    const meta = ROLE_META[role] || ROLE_META[USER_ROLES.SUPER_ADMIN];
    const previewUser = {
      id: `demo-${role.toLowerCase()}`,
      email: `${role.toLowerCase()}@demo.micro360.local`,
      firstName: 'Demo',
      lastName: meta.label,
      role,
    };
    clearStorage();
    sessionStorage.setItem(PREVIEW_KEY, JSON.stringify({ user: previewUser }));
    setUser(previewUser);
    setSessionMode('sample_preview');
    return previewUser;
  }, []);

  const logout = useCallback(async () => {
    if (sessionMode === 'api') await erpService.logout();
    clearStorage();
    setUser(null);
    setSessionMode(null);
  }, [sessionMode]);

  const value = useMemo(
    () => ({
      user,
      sessionMode,
      isAuthenticated: Boolean(user),
      loading,
      login,
      enterPreview,
      logout,
    }),
    [user, sessionMode, loading, login, enterPreview, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
