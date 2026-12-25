import { ReactNode, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, HeartPulse, LogOut, Menu, RefreshCw, ShieldCheck, Wifi, WifiOff, X } from 'lucide-react';
import { PortalMeta } from '../types';
import { useAuthStore } from '../store/useAuthStore';
import { smartApi } from '../services/api';

interface NavTab {
  id: string;
  label: string;
  section?: string;
  locked?: boolean;
}

interface ShellProps {
  portal: PortalMeta;
  navTabs: NavTab[];
  activeTab: string;
  onSelectTab: (id: string) => void;
  children: ReactNode;
}

export function PortalWorkspaceShell({ portal, navTabs, activeTab, onSelectTab, children }: ShellProps) {
  const { user, logout, socketConnected, bumpSync } = useAuthStore();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifs, setNotifs] = useState<any[]>([]);
  const [showNotif, setShowNotif] = useState(false);

  useEffect(() => {
    smartApi.getNotifications().then((d) => setNotifs(d.notifications || [])).catch(() => {});
  }, [portal.key]);

  const unread = notifs.filter((n) => !n.isRead).length;

  const handleLogout = async () => {
    await logout();
    navigate(`/portal/${portal.slug}/login`, { replace: true });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-sky-50/40 to-purple-50/30 flex">
      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-40 w-64 border-r border-slate-200/80 bg-white/90 backdrop-blur-xl transition-transform lg:static lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <Link to="/" className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-600 to-cyan-500 text-white">
              <HeartPulse className="h-5 w-5" />
            </div>
            <div>
              <span className="text-sm font-extrabold text-slate-900">MICRO360</span>
              <p className="text-[10px] font-bold text-sky-700">{portal.shortName}</p>
            </div>
          </Link>
          <button type="button" onClick={() => setSidebarOpen(false)} className="lg:hidden text-slate-500">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1 p-3">
          {navTabs.map((tab, idx) => {
            const showHeader = tab.section && (idx === 0 || navTabs[idx - 1].section !== tab.section);
            return (
              <div key={tab.id}>
                {showHeader && (
                  <p className="px-3 pt-2.5 pb-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                    {tab.section}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(tab.id);
                    setSidebarOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition ${
                    activeTab === tab.id
                      ? 'bg-gradient-to-r from-sky-600 to-cyan-600 text-white shadow-sm'
                      : tab.locked
                      ? 'text-slate-400 hover:bg-slate-50'
                      : 'text-slate-600 hover:bg-sky-50 hover:text-sky-800'
                  }`}
                >
                  <span>{tab.label}</span>
                  {tab.locked && <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="mt-auto border-t border-slate-100 p-4 text-[11px] text-slate-500">
          <Link to="/portals" className="block font-bold text-sky-700 hover:underline">Switch Portal (11 Portals) →</Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-200/70 bg-white/80 px-4 py-3 backdrop-blur-xl sm:px-6">
          <div className="flex items-center gap-3">
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded-lg border p-1.5 lg:hidden">
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900">{portal.name}</h2>
              <p className="text-[11px] text-slate-500">
                {user?.firstName} {user?.lastName} · <span className="font-semibold text-sky-700">{user?.role}</span>
                {user?.patient?.mrn ? ` · ${user.patient.mrn}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${socketConnected ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
              {socketConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {socketConnected ? 'Live Sync' : 'HTTP Sync'}
            </span>
            <button type="button" onClick={bumpSync} title="Refresh Portal Data" className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50">
              <RefreshCw className="h-4 w-4" />
            </button>
            <div className="relative">
              <button type="button" onClick={() => setShowNotif(!showNotif)} className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50">
                <Bell className="h-4 w-4" />
                {unread > 0 && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-500 text-[9px] font-bold text-white">{unread}</span>}
              </button>
              {showNotif && (
                <div className="absolute right-0 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
                  <p className="mb-2 text-xs font-extrabold text-slate-900">Notifications ({unread} unread)</p>
                  <div className="max-h-60 space-y-2 overflow-y-auto text-xs">
                    {notifs.length === 0 ? <p className="text-slate-400">No alerts.</p> : notifs.slice(0, 6).map((n) => (
                      <div key={n.id} className="rounded-lg border border-slate-100 p-2">
                        <p className="font-bold text-slate-800">{n.title}</p>
                        <p className="text-[11px] text-slate-500">{n.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <button type="button" onClick={handleLogout} className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-bold text-white hover:bg-slate-800">
              <LogOut className="h-3.5 w-3.5" /> Logout
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-sky-100 bg-white/75 px-3.5 py-2 text-[11px] font-semibold text-sky-900">
            <ShieldCheck className="h-4 w-4 text-cyan-600" />
            <span>Connected to live PostgreSQL database (`micro360_smart_hms`) with real-time Socket.IO cross-portal updates.</span>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
