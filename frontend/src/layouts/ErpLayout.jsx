import { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cross,
  History,
  KeyRound,
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  Star,
  Sun,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import {
  MAIN_PORTALS,
  getAllSearchableSubmodules,
  getPortalById,
  getSubmodule,
} from '../utilities/portalRegistry';
import { getPortalConfigFromPath } from '../utilities/rolePortals';
import { ROLE_META, USER_ROLES, getPortalLoginPath, hasRoleAccess } from '../utilities/roles';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useSocket } from '../context/SocketContext';
import { useToast } from '../context/ToastContext';
import { erpService } from '../services/erpService';
import { Badge, Button, Input, Modal } from '../components/ui';
import { PortalSwitcher } from '../components/PortalSwitcher';
import { formatDateTime } from '../utilities/formatters';

const RECENTS_KEY = 'm360_recent_pages';
const FAVORITES_KEY = 'm360_favorite_pages';

export function ErpLayout() {
  const { user, sessionMode, enterPreview, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { connected, events } = useSocket();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const { portalId, submoduleSlug } = useParams();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedPortal, setExpandedPortal] = useState(portalId || 'administration');

  // Global search, recents, favorites, notifications, profile menu
  const [searchQuery, setSearchQuery] = useState('');
  const [recents, setRecents] = useState(() => {
    try { return JSON.parse(localStorage.getItem(RECENTS_KEY) || '[]'); } catch { return []; }
  });
  const [favorites, setFavorites] = useState(() => {
    try { return JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]'); } catch { return []; }
  });
  const [showNotif, setShowNotif] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [showQuickBar, setShowQuickBar] = useState(false);

  // Modals: Change Password & Activity History
  const [pwModal, setPwModal] = useState(false);
  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [activityModal, setActivityModal] = useState(false);
  const [activityLogs, setActivityLogs] = useState([]);

  const rolePortal = useMemo(() => getPortalConfigFromPath(location.pathname), [location.pathname]);
  const activeRoleNavItem = useMemo(
    () => rolePortal?.navItems?.find((n) => location.pathname === n.path) || rolePortal?.navItems?.[0] || null,
    [rolePortal, location.pathname]
  );

  const visiblePortals = useMemo(
    () => MAIN_PORTALS.filter((p) => hasRoleAccess(user?.role, p.allowedRoles)),
    [user?.role]
  );

  const routePortalHint = useMemo(() => {
    if (portalId) return portalId;
    if (location.pathname.startsWith('/super-admin')) return 'administration';
    if (location.pathname.startsWith('/nurse') || location.pathname.startsWith('/reception')) return 'patient-care';
    if (location.pathname.startsWith('/billing')) return 'finance-insurance';
    if (location.pathname.startsWith('/doctor') || location.pathname.startsWith('/patient')) return 'patient-doctor-services';
    return null;
  }, [portalId, location.pathname]);

  const activePortal = routePortalHint ? getPortalById(routePortalHint) : visiblePortals[0] || MAIN_PORTALS[0];
  const { submodule: activeSubmodule } = routePortalHint
    ? getSubmodule(routePortalHint, submoduleSlug)
    : { submodule: activePortal.submodules[0] };

  useEffect(() => {
    if (routePortalHint) setExpandedPortal(routePortalHint);
  }, [routePortalHint]);

  // Track Recently Visited Pages
  useEffect(() => {
    if (!portalId && !rolePortal) return;
    const entry = rolePortal && activeRoleNavItem
      ? {
          path: location.pathname,
          name: activeRoleNavItem.label,
          portalName: rolePortal.shortName,
        }
      : {
          path: location.pathname,
          name: activeSubmodule.name,
          portalName: activePortal.shortName,
        };
    setRecents((prev) => {
      const next = [entry, ...prev.filter((r) => r.path !== entry.path)].slice(0, 8);
      localStorage.setItem(RECENTS_KEY, JSON.stringify(next));
      return next;
    });
  }, [location.pathname, portalId, rolePortal, activeRoleNavItem, activeSubmodule?.slug]);

  const isFavorited = favorites.some((f) => f.path === location.pathname);

  const toggleFavorite = () => {
    const entry = rolePortal && activeRoleNavItem
      ? {
          path: location.pathname,
          name: activeRoleNavItem.label,
          portalName: rolePortal.shortName,
        }
      : {
          path: location.pathname,
          name: activeSubmodule?.name || 'Dashboard',
          portalName: activePortal?.shortName || 'Portal',
        };
    setFavorites((prev) => {
      const exists = prev.some((f) => f.path === entry.path);
      const next = exists ? prev.filter((f) => f.path !== entry.path) : [entry, ...prev].slice(0, 10);
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
      return next;
    });
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    if (rolePortal) {
      return rolePortal.navItems
        .filter((item) => item.label.toLowerCase().includes(q) || item.slug.toLowerCase().includes(q))
        .map((item) => ({
          portalId: rolePortal.key,
          portalName: rolePortal.name,
          slug: item.slug,
          name: item.label,
          path: item.path,
        }))
        .slice(0, 8);
    }
    return getAllSearchableSubmodules(user?.role)
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.portalName.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [searchQuery, user?.role, rolePortal]);

  const roleMeta = ROLE_META[user?.role] || { label: user?.role || 'User', tone: 'neutral' };

  const handlePortalClick = (portal) => {
    if (collapsed) {
      setCollapsed(false);
      setExpandedPortal(portal.id);
      navigate(`/erp/portal/${portal.id}/${portal.submodules[0].slug}`);
      return;
    }
    const nextExpanded = expandedPortal === portal.id ? null : portal.id;
    setExpandedPortal(nextExpanded);
    if (portalId !== portal.id) {
      navigate(`/erp/portal/${portal.id}/${portal.submodules[0].slug}`);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      addToast({ title: 'Validation Error', message: 'New passwords do not match.', tone: 'error' });
      return;
    }
    setPwBusy(true);
    try {
      await erpService.changePassword({
        currentPassword: pwForm.currentPassword,
        newPassword: pwForm.newPassword,
      });
      addToast({ title: 'Password Updated', message: 'Your password was changed in PostgreSQL.', tone: 'success' });
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setPwModal(false);
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setPwBusy(false);
    }
  };

  const openActivityHistory = async () => {
    setShowProfileMenu(false);
    setActivityModal(true);
    try {
      const logs = await erpService.getMyActivity();
      setActivityLogs(logs);
    } catch {
      setActivityLogs([]);
    }
  };

  const handleLogout = async () => {
    const loginDest = rolePortal?.loginPath || getPortalLoginPath(user?.role);
    await logout();
    navigate(loginDest);
  };

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col border-r border-[#E8EAED] bg-white dark:border-slate-800 dark:bg-[#0F1E33]">
      {/* Brand Header */}
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-[#E8EAED] px-4 dark:border-slate-800">
        <Link
          to={
            rolePortal
              ? rolePortal.dashboardPath
              : `/erp/portal/${visiblePortals[0]?.id || 'administration'}/${visiblePortals[0]?.submodules[0]?.slug || 'hospital-dashboard'}`
          }
          className="flex items-center gap-2.5 overflow-hidden"
        >
          <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white ${rolePortal?.accentBg || 'bg-[#2563EB]'}`}>
            <Cross className="h-5 w-5 stroke-[2.5]" />
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="text-sm font-bold leading-none text-[#171717] dark:text-white">MICRO360</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#0F766E] dark:text-emerald-400">
                {rolePortal ? rolePortal.name : '8-Portal Unified ERP'}
              </p>
            </div>
          )}
        </Link>

        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#E8EAED] text-[#626A73] hover:bg-[#F7F8FA] dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        )}
      </div>

      {/* Role-Specific Dedicated Navigation vs 8-Portal Unified Sidebar */}
      {rolePortal ? (
        <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label={`${rolePortal.name} navigation`}>
          {(!collapsed || isMobile) && (
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8898AA]">
              {rolePortal.shortName} Navigation
            </p>
          )}
          {rolePortal.navItems.map((item) => {
            const NavIcon = item.icon;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => isMobile && setMobileOpen(false)}
                title={collapsed && !isMobile ? item.label : undefined}
                className={({ isActive }) =>
                  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors ${
                    collapsed && !isMobile ? 'justify-center px-2' : ''
                  } ${
                    isActive
                      ? 'bg-[#183B56] text-white shadow-subtle dark:bg-[#2563EB]'
                      : 'text-[#172B3A] hover:bg-[#F7F8FA] dark:text-slate-200 dark:hover:bg-slate-800'
                  }`
                }
              >
                <NavIcon className="h-4 w-4 shrink-0" />
                {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}
        </nav>
      ) : (
        <nav className="flex-1 space-y-1.5 overflow-y-auto px-2.5 py-4" aria-label="8 Main Portals">
        {(!collapsed || isMobile) && (
          <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#8898AA]">
            Main Portals ({visiblePortals.length})
          </p>
        )}

        {visiblePortals.map((portal) => {
          const Icon = portal.icon;
          const isOpen = expandedPortal === portal.id;
          const isCurrentPortal = portalId === portal.id;

          return (
            <div key={portal.id} className="rounded-xl">
              <button
                type="button"
                onClick={() => handlePortalClick(portal)}
                title={collapsed && !isMobile ? portal.name : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                  collapsed && !isMobile ? 'justify-center px-2' : ''
                } ${
                  isCurrentPortal
                    ? 'bg-[#183B56] text-white shadow-subtle dark:bg-[#2563EB]'
                    : 'text-[#172B3A] hover:bg-[#F7F8FA] dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  {(!collapsed || isMobile) && <span className="truncate">{portal.name}</span>}
                </span>
                {(!collapsed || isMobile) && (
                  <ChevronDown
                    className={`h-3.5 w-3.5 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : 'rotate-0'
                    }`}
                  />
                )}
              </button>

              {/* Expand ONLY clicked portal's submodules */}
              {(!collapsed || isMobile) && isOpen && (
                <ul className="mt-1 ml-3 space-y-0.5 border-l border-[#E8EAED] pl-2.5 dark:border-slate-700">
                  {portal.submodules.map((sub) => (
                    <li key={sub.slug}>
                      <NavLink
                        to={`/erp/portal/${portal.id}/${sub.slug}`}
                        onClick={() => isMobile && setMobileOpen(false)}
                        className={({ isActive }) =>
                          `block rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                            isActive
                              ? 'bg-[#2563EB]/10 font-semibold text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-300'
                              : 'text-[#626A73] hover:bg-[#F7F8FA] hover:text-[#171717] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'
                          }`
                        }
                      >
                        {sub.name}
                      </NavLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        </nav>
      )}

      {(!collapsed || isMobile) && (
        <div className="border-t border-[#E8EAED] p-3 text-[11px] dark:border-slate-800">
          <Link to="/" className="font-semibold text-[#2563EB] hover:underline">
            ← Public Hospital Website
          </Link>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex min-h-screen bg-[#F7F8FA] text-[#171717] dark:bg-[#0B1320] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className={`hidden lg:block shrink-0 transition-all duration-200 ${collapsed ? 'w-20' : 'w-72'}`}>
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-[1200] flex lg:hidden">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-72 max-w-[85vw]">
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute right-3 top-4 rounded p-1 text-slate-400"
              aria-label="Close navigation menu"
            >
              <X className="h-5 w-5" />
            </button>
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#E8EAED] bg-white/95 px-3 backdrop-blur sm:px-4 lg:px-6 dark:border-slate-800 dark:bg-[#0F1E33]/95">
          <div className="flex h-16 items-center justify-between gap-2">
            {/* Mobile trigger + Global Search */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#E8EAED] lg:hidden dark:border-slate-700"
                aria-label="Open navigation menu"
              >
                <Menu className="h-5 w-5" />
              </button>

              <div className="relative hidden sm:block w-full max-w-md">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Global search across 8 portals & submodules..."
                  className="h-9 w-full rounded-lg border border-[#E8EAED] bg-[#F7F8FA] pl-9 pr-3 text-xs focus:border-[#2563EB] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-[#0B1320]"
                />
                {searchResults.length > 0 && (
                  <div className="absolute left-0 right-0 top-10 z-50 rounded-xl border border-[#E8EAED] bg-white p-1.5 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33]">
                    {searchResults.map((res) => (
                      <button
                        key={res.path}
                        type="button"
                        onClick={() => {
                          navigate(res.path);
                          setSearchQuery('');
                        }}
                        className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs hover:bg-[#F7F8FA] dark:hover:bg-slate-800"
                      >
                        <span className="font-semibold">{res.name}</span>
                        <span className="text-[11px] text-[#626A73] dark:text-slate-400">{res.portalName}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Controls */}
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="shrink-0">
                <PortalSwitcher variant="compact" currentPortalKey={rolePortal?.key || null} />
              </div>

              {sessionMode === 'sample_preview' ? (
                <div className="hidden md:flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 dark:border-amber-800 dark:bg-amber-950/40">
                  <Badge tone="amber">DEMO MODE</Badge>
                  <select
                    aria-label="Switch Demo Role"
                    value={user?.role}
                    onChange={(e) => enterPreview(e.target.value)}
                    className="rounded border border-amber-300 bg-white px-2 py-0.5 text-xs dark:border-amber-700 dark:bg-[#0B1320]"
                  >
                    {Object.values(USER_ROLES).map((r) => (
                      <option key={r} value={r}>
                        {ROLE_META[r]?.label || r}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-1.5 rounded-full border border-[#E8EAED] px-2.5 py-1 text-xs dark:border-slate-700">
                  {connected ? (
                    <>
                      <Wifi className="h-3.5 w-3.5 text-emerald-600" />
                      <span className="text-emerald-700 dark:text-emerald-400">Live</span>
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-3.5 w-3.5 text-slate-400" />
                      <span className="text-slate-500">Sync</span>
                    </>
                  )}
                </div>
              )}

              {/* Recently Visited / Favorites Popover */}
              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => {
                    setShowQuickBar((p) => !p);
                    setShowNotif(false);
                    setShowProfileMenu(false);
                  }}
                  className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#E8EAED] px-2.5 text-xs font-medium hover:bg-[#F7F8FA] dark:border-slate-700 dark:hover:bg-slate-800"
                  title="Favorites & Recently Visited"
                >
                  <Clock className="h-3.5 w-3.5 text-[#2563EB]" />
                  <span className="hidden xl:inline">Quick Access</span>
                </button>

                {showQuickBar && (
                  <div className="absolute right-0 top-11 z-50 w-72 rounded-2xl border border-[#E8EAED] bg-white p-3 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33]">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8898AA]">Favorites</p>
                    {favorites.length === 0 ? (
                      <p className="mt-1 text-xs text-[#626A73]">Click the star next to breadcrumbs to pin pages.</p>
                    ) : (
                      <ul className="mt-1.5 space-y-1">
                        {favorites.map((f) => (
                          <li key={f.path}>
                            <Link to={f.path} onClick={() => setShowQuickBar(false)} className="block rounded-lg px-2 py-1.5 text-xs font-medium hover:bg-[#F7F8FA] dark:hover:bg-slate-800">
                              ★ {f.name} <span className="text-[10px] text-[#626A73]">({f.portalName})</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                    <p className="mt-3 border-t border-[#E8EAED] pt-2 text-[11px] font-bold uppercase tracking-wider text-[#8898AA] dark:border-slate-700">
                      Recently Visited
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {recents.map((r) => (
                        <li key={r.path}>
                          <Link to={r.path} onClick={() => setShowQuickBar(false)} className="block rounded-lg px-2 py-1.5 text-xs hover:bg-[#F7F8FA] dark:hover:bg-slate-800">
                            {r.name} <span className="text-[10px] text-[#626A73]">({r.portalName})</span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Notifications Center */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowNotif((p) => !p);
                    setShowQuickBar(false);
                    setShowProfileMenu(false);
                  }}
                  className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8EAED] hover:bg-[#F7F8FA] dark:border-slate-700 dark:hover:bg-slate-800"
                  aria-label="Notification center"
                >
                  <Bell className="h-4 w-4" />
                  {events.length > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                      {events.length}
                    </span>
                  )}
                </button>
                {showNotif && (
                  <div className="absolute right-0 top-11 z-50 w-80 rounded-2xl border border-[#E8EAED] bg-white p-3 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33]">
                    <p className="text-xs font-bold">Real-Time Notification Center</p>
                    {events.length === 0 ? (
                      <p className="mt-2 text-xs text-[#626A73]">No new real-time alerts in this session.</p>
                    ) : (
                      <ul className="mt-2 max-h-60 space-y-1.5 overflow-y-auto">
                        {events.map((ev) => (
                          <li key={ev.id} className="rounded-lg border border-[#E8EAED] p-2 text-xs dark:border-slate-700">
                            <p className="font-semibold">{ev.type}</p>
                            <p className="text-[11px] text-[#626A73]">{JSON.stringify(ev)}</p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E8EAED] hover:bg-[#F7F8FA] dark:border-slate-700 dark:hover:bg-slate-800"
                aria-label="Toggle theme"
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              {/* User Profile Menu */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setShowProfileMenu((p) => !p);
                    setShowNotif(false);
                    setShowQuickBar(false);
                  }}
                  className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#E8EAED] px-2.5 text-xs font-semibold hover:bg-[#F7F8FA] dark:border-slate-700 dark:hover:bg-slate-800"
                >
                  <User className="h-4 w-4 text-[#2563EB]" />
                  <span className="hidden md:inline">{user?.firstName} {user?.lastName}</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {showProfileMenu && (
                  <div className="absolute right-0 top-11 z-50 w-64 rounded-2xl border border-[#E8EAED] bg-white p-3 shadow-elevated dark:border-slate-700 dark:bg-[#0F1E33]">
                    <div className="border-b border-[#E8EAED] pb-2.5 dark:border-slate-700">
                      <p className="text-xs font-bold">{user?.firstName} {user?.lastName}</p>
                      <p className="text-[11px] text-[#626A73]">{user?.email}</p>
                      <Badge tone={roleMeta.tone} className="mt-1.5">
                        <Shield className="h-2.5 w-2.5" /> {roleMeta.label}
                      </Badge>
                    </div>
                    <div className="mt-2 space-y-1 text-xs">
                      {sessionMode === 'api' && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setShowProfileMenu(false);
                              setPwModal(true);
                            }}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-[#F7F8FA] dark:hover:bg-slate-800"
                          >
                            <KeyRound className="h-3.5 w-3.5 text-[#2563EB]" />
                            Change Password
                          </button>
                          <button
                            type="button"
                            onClick={openActivityHistory}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 hover:bg-[#F7F8FA] dark:hover:bg-slate-800"
                          >
                            <History className="h-3.5 w-3.5 text-[#2563EB]" />
                            My Activity History
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        Sign Out
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Breadcrumb Bar + Favorite Pin */}
          <div className="flex items-center justify-between border-t border-[#E8EAED] py-2 text-[11px] dark:border-slate-800">
            <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[#626A73] dark:text-slate-400">
              <span className="font-semibold text-[#171717] dark:text-white">MICRO360</span>
              <span>/</span>
              <span>{rolePortal ? rolePortal.name : activePortal?.name}</span>
              {(rolePortal ? activeRoleNavItem : activeSubmodule) && (
                <>
                  <span>/</span>
                  <span className="font-semibold text-[#2563EB] dark:text-blue-400">
                    {rolePortal ? activeRoleNavItem?.label : activeSubmodule?.name}
                  </span>
                </>
              )}
            </nav>
            <button
              type="button"
              onClick={toggleFavorite}
              className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium ${
                isFavorited ? 'bg-amber-50 text-amber-700' : 'text-[#626A73] hover:bg-[#F7F8FA] dark:hover:bg-slate-800'
              }`}
            >
              <Star className={`h-3 w-3 ${isFavorited ? 'fill-amber-500 text-amber-500' : ''}`} />
              {isFavorited ? 'Pinned' : 'Pin Favorite'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1440px]">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Change Password Modal */}
      <Modal isOpen={pwModal} onClose={() => setPwModal(false)} title="Change Account Password">
        <form onSubmit={handleChangePassword} className="space-y-3">
          <Input id="cp-cur" type="password" label="Current Password" required value={pwForm.currentPassword} onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })} />
          <Input id="cp-new" type="password" label="New Password (min 8 chars)" required minLength={8} value={pwForm.newPassword} onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })} />
          <Input id="cp-cfm" type="password" label="Confirm New Password" required minLength={8} value={pwForm.confirmPassword} onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setPwModal(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={pwBusy}>Update Password</Button>
          </div>
        </form>
      </Modal>

      {/* My Activity History Modal */}
      <Modal isOpen={activityModal} onClose={() => setActivityModal(false)} title="My Security & Activity History">
        <div className="space-y-2 text-xs">
          {activityLogs.length === 0 ? (
            <p className="text-[#626A73]">No audit events recorded for this account yet.</p>
          ) : (
            activityLogs.map((l) => (
              <div key={l.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-700">
                <span><strong className="text-[#2563EB]">{l.action}</strong> ({l.resource})</span>
                <span className="text-[11px] text-[#626A73]">{formatDateTime(l.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </Modal>
    </div>
  );
}
