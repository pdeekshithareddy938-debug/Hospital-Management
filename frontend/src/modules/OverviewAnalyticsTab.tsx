import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { smartApi } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import { PortalMeta } from '../types';

export function OverviewAnalyticsTab({ portal, onQuickTab }: { portal: PortalMeta; onQuickTab: (tab: string) => void }) {
  const syncTick = useAuthStore((s) => s.syncTick);
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    smartApi
      .getDashboard(portal.key)
      .then(setData)
      .catch((err) => setError(err.message));
  }, [portal.key, syncTick]);

  if (error) return <div className="glass-card p-5 text-xs font-semibold text-rose-600">{error}</div>;
  if (!data) return <div className="glass-card p-5 text-xs text-slate-500">Loading real-time PostgreSQL metrics for {portal.name}...</div>;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {(data.cards || []).map((c: any) => (
          <div key={c.label} className="glass-card p-4">
            <p className="text-[11px] font-bold text-slate-500">{c.label}</p>
            <p className="mt-1.5 text-2xl font-extrabold text-slate-900">{c.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-card p-5 lg:col-span-7">
          <h3 className="mb-3 text-sm font-extrabold text-slate-900">Department Activity & Staffing</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.chartData || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="staff" name="Staff" fill="#0284C7" radius={[6, 6, 0, 0]} />
                <Bar dataKey="appointments" name="Appointments" fill="#06B6D4" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">Recent Synchronized Appointments</h3>
            <button type="button" onClick={() => onQuickTab('appointments')} className="text-xs font-bold text-sky-700 hover:underline">
              Open →
            </button>
          </div>
          <div className="space-y-2 text-xs">
            {(data.recentAppointments || []).slice(0, 6).map((a: any) => (
              <div key={a.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
                <div>
                  <p className="font-bold text-slate-800">{a.appointmentNo} · Token #{a.tokenNumber}</p>
                  <p className="text-[11px] text-slate-500">
                    {a.patient?.firstName} {a.patient?.lastName} · Dr. {a.doctor?.user?.firstName}
                  </p>
                </div>
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-[10px] font-bold text-sky-700">{a.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold text-slate-900">Recent Invoices & Collections</h3>
          <div className="space-y-2 text-xs">
            {(data.recentInvoices || []).slice(0, 5).map((inv: any) => (
              <div key={inv.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
                <span className="font-bold">{inv.invoiceNo} · {inv.patient?.firstName} ({inv.category})</span>
                <span className="font-bold text-emerald-700">₹{Number(inv.totalAmount).toLocaleString()} · {inv.status}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold text-slate-900">Live Audit Trail</h3>
          <div className="space-y-2 text-xs">
            {(data.recentAudit || []).slice(0, 5).map((log: any) => (
              <div key={log.id} className="flex items-center justify-between rounded-xl border border-slate-100 bg-white/90 px-3 py-2">
                <span className="font-bold text-slate-800">{log.action}</span>
                <span className="text-[11px] text-slate-500">{log.user ? `${log.user.firstName} (${log.user.role})` : 'System'}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
