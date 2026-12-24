import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Pill, RefreshCw, ShieldAlert } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function PharmacyDashboardAlertsModule({ defaultView = 'dashboard' }) {
  const { addToast } = useToast();
  const [dash, setDash] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cfg, setCfg] = useState({ expiryAlertDays: 60, lowStockDefault: 30 });
  const [savingCfg, setSavingCfg] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [dRes, aRes] = await Promise.all([erpService.getPharmacyDashboard(), erpService.getPharmacyAlerts()]);
      setDash(dRes);
      setAlerts(aRes);
      if (aRes?.thresholds) setCfg(aRes.thresholds);
    } catch (err) {
      addToast(err.message || 'Unable to load pharmacy telemetry.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveCfg = async (e) => {
    e.preventDefault();
    setSavingCfg(true);
    try {
      await erpService.updatePharmacyAlertsConfig(cfg);
      addToast('Pharmacy alert thresholds saved.', 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to save alert thresholds.', 'error');
    } finally {
      setSavingCfg(false);
    }
  };

  if (loading && !dash) return <p className="text-sm text-ink-muted">Loading Pharmacy Management telemetry...</p>;
  const m = dash?.metrics || {};

  if (defaultView === 'alerts') {
    return (
      <div className="space-y-6">
        <Card title="Configurable Low-Stock & Expiry Alert Thresholds">
          <form onSubmit={handleSaveCfg} className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <Input
              label="Expiry Alert Window (Days)"
              type="number"
              min={7}
              max={365}
              value={cfg.expiryAlertDays}
              onChange={(e) => setCfg({ ...cfg, expiryAlertDays: Number(e.target.value) })}
            />
            <Input
              label="Default Low-Stock Level"
              type="number"
              min={1}
              value={cfg.lowStockDefault}
              onChange={(e) => setCfg({ ...cfg, lowStockDefault: Number(e.target.value) })}
            />
            <div className="flex items-end">
              <Button type="submit" loading={savingCfg} className="w-full">Save Alert Thresholds</Button>
            </div>
          </form>
        </Card>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card title={`Low-Stock & Out-of-Stock Medicines (${(alerts?.lowStock?.length || 0) + (alerts?.outOfStock?.length || 0)})`}>
            <div className="space-y-2 text-xs">
              {[...(alerts?.outOfStock || []), ...(alerts?.lowStock || [])].map((med) => (
                <div key={med.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <div>
                    <p className="font-bold">{med.brandName} ({med.sku})</p>
                    <p className="text-[11px] text-ink-muted">Sellable Qty: {med.sellableQty} · Reorder Level: {med.reorderLevel}</p>
                  </div>
                  <Badge tone={med.stockStatus === 'OUT_OF_STOCK' ? 'rose' : 'amber'}>{med.stockStatus}</Badge>
                </div>
              ))}
              {!alerts?.lowStock?.length && !alerts?.outOfStock?.length && <p className="text-ink-muted">All active medicines are adequately stocked.</p>}
            </div>
          </Card>

          <Card title={`Expiry, Expired & Quarantined Batches (${(alerts?.expiring?.length || 0) + (alerts?.expired?.length || 0) + (alerts?.recalled?.length || 0)})`}>
            <div className="space-y-2 text-xs">
              {(alerts?.expired || []).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/50 px-3 py-2 dark:border-rose-900/40 dark:bg-rose-950/20">
                  <span><strong>{b.brandName}</strong> • {b.batchNumber} (Qty {b.quantity}) · Expired {formatDateOnly(b.expiryDate)}</span>
                  <Badge tone="rose">EXPIRED (LOCKED)</Badge>
                </div>
              ))}
              {(alerts?.expiring || []).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/50 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
                  <span><strong>{b.brandName}</strong> • {b.batchNumber} (Qty {b.quantity}) · Exp {formatDateOnly(b.expiryDate)}</span>
                  <Badge tone="amber">EXPIRING SOON</Badge>
                </div>
              ))}
              {(alerts?.recalled || []).map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-lg border border-rose-200 px-3 py-2 dark:border-rose-900/40">
                  <span><strong>{b.brandName}</strong> • {b.batchNumber} (Qty {b.quantity})</span>
                  <Badge tone="rose">{b.status}</Badge>
                </div>
              ))}
              {!alerts?.expired?.length && !alerts?.expiring?.length && !alerts?.recalled?.length && <p className="text-ink-muted">No expiring, expired, or recalled batches flagged.</p>}
            </div>
          </Card>
        </div>
      </div>
    );
  }

  const kpis = [
    { label: 'Total Medicines', value: m.totalMedicines ?? 0 },
    { label: 'Available Medicines', value: m.availableMedicines ?? 0 },
    { label: 'Low-Stock', value: m.lowStockMedicines ?? 0 },
    { label: 'Out-of-Stock', value: m.outOfStockMedicines ?? 0 },
    { label: 'Expiring Soon', value: m.expiringMedicines ?? 0 },
    { label: 'Expired Batches', value: m.expiredMedicines ?? 0 },
    { label: 'Rx Received', value: m.totalPrescriptionsReceived ?? 0 },
    { label: 'Pending Rx', value: m.pendingPrescriptions ?? 0 },
    { label: 'Completed Dispenses', value: m.completedDispensingOrders ?? 0 },
    { label: "Today's Sales", value: formatCurrency(m.todaysPharmacySales || 0) },
    { label: 'Monthly Revenue', value: formatCurrency(m.monthlyPharmacyRevenue || 0) },
    { label: 'Pending POs', value: m.pendingPurchaseOrders ?? 0 },
  ];

  const stockChartData = (dash?.medicineStockOverview || []).slice(0, 8).map((med) => ({
    name: med.brandName.slice(0, 12),
    Sellable: med.sellableQty,
    Reorder: med.reorderLevel,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-ink-muted">
          <Pill className="h-4 w-4 text-tealclinical" />
          <span>Live FEFO Pharmacy Control · Strictly blocks expired, quarantined, and recalled batches from dispensing.</span>
        </div>
        <Button size="sm" variant="outline" icon={RefreshCw} onClick={loadData}>Refresh Dashboard</Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-surface-border bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-ink-muted">{k.label}</p>
            <p className="mt-1.5 text-xl font-bold">{k.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Medicine Stock vs Reorder Thresholds" className="lg:col-span-7">
          {stockChartData.length === 0 ? (
            <p className="text-xs text-ink-muted">Add medicines to visualize stock vs reorder thresholds.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stockChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="Sellable" fill="#0F766E" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Reorder" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        <Card title="Low-Stock & Expiry Alerts" className="lg:col-span-5">
          <div className="space-y-2 text-xs">
            {(dash?.expiryAlerts?.expiredBatches || []).slice(0, 3).map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/40 px-3 py-2 dark:border-rose-900/40 dark:bg-rose-950/20">
                <span className="flex items-center gap-1.5"><ShieldAlert className="h-3.5 w-3.5 text-rose-600" /> {b.medicineName} ({b.batchNumber})</span>
                <Badge tone="rose">EXPIRED</Badge>
              </div>
            ))}
            {(dash?.expiryAlerts?.expiringBatches || []).slice(0, 3).map((b) => (
              <div key={b.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 px-3 py-2 dark:border-amber-900/40 dark:bg-amber-950/20">
                <span className="flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5 text-amber-600" /> {b.medicineName} ({b.batchNumber})</span>
                <Badge tone="amber">{formatDateOnly(b.expiryDate)}</Badge>
              </div>
            ))}
            {(dash?.lowStockAlerts || []).slice(0, 4).map((med) => (
              <div key={med.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <span>{med.brandName} ({med.sellableQty} left)</span>
                <Badge tone={med.stockStatus === 'OUT_OF_STOCK' ? 'rose' : 'amber'}>{med.stockStatus}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Recent Doctor Prescriptions Queue">
          <div className="space-y-2 text-xs">
            {(dash?.recentPrescriptions || []).map((rx) => (
              <div key={rx.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <div>
                  <p className="font-mono font-bold">{rx.rxNumber}</p>
                  <p className="text-[11px] text-ink-muted">{rx.patient?.firstName} {rx.patient?.lastName} ({rx.patient?.mrn}) · Dr. {rx.prescriber?.user?.firstName}</p>
                </div>
                <Badge tone={rx.status === 'DISPENSED' ? 'teal' : 'amber'}>{rx.status}</Badge>
              </div>
            ))}
            {!dash?.recentPrescriptions?.length && <p className="text-xs text-ink-muted">No prescriptions received yet.</p>}
          </div>
        </Card>

        <Card title="Recent Pharmacy Sales & Audit Activity">
          <div className="space-y-2 text-xs">
            {(dash?.recentSales || []).slice(0, 6).map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <span>{s.batch?.medicine?.brandName} ({s.batch?.batchNumber}) x{s.quantity}</span>
                <Badge tone="teal">{formatCurrency(s.totalCharge)}</Badge>
              </div>
            ))}
            {(dash?.pharmacyActivity || []).slice(0, 4).map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 text-[11px] dark:border-slate-800">
                <span className="font-semibold text-brand">{a.action}</span>
                <span className="text-ink-muted">{formatDateTime(a.createdAt)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
