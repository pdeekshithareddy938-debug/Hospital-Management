import { useCallback, useEffect, useState } from 'react';
import {
  Boxes,
  Building2,
  ClipboardCheck,
  Download,
  FileBarChart2,
  Layers,
  Printer,
  Receipt,
  RefreshCw,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Button, Card, Input } from '../../components/ui';
import { downloadCsv } from '../../utilities/formatters';
import { InventoryDashboardPanel, InventoryItemsBatchesPanel } from './InventoryDashboardCatalogModule';
import { SuppliersFullModule, ProcurementGrnModule } from './SuppliersProcurementGrnModule';
import { DepartmentStockPanel, SupplierInvoicesAndAssetsPanel } from './DeptStockInvoicesAssetsModule';

const INV_REPORT_TYPES = [
  { id: 'current-stock', label: 'Current Stock Report' },
  { id: 'low-stock', label: 'Low-Stock Report' },
  { id: 'out-of-stock', label: 'Out-of-Stock Report' },
  { id: 'expiry', label: 'Expiry & Near-Expiry Report' },
  { id: 'stock-movements', label: 'Stock Movement Ledger' },
  { id: 'department-stock', label: 'Department-Wise Stock' },
  { id: 'purchase-requests', label: 'Purchase Requests Report' },
  { id: 'purchase-orders', label: 'Purchase Orders Report' },
  { id: 'grn', label: 'Goods Received Notes (GRN)' },
  { id: 'supplier-performance', label: 'Supplier Performance Report' },
  { id: 'purchase-expenditure', label: 'Purchase Expenditure Report' },
  { id: 'inventory-valuation', label: 'Inventory Valuation by Category' },
  { id: 'stock-consumption', label: 'Stock Consumption Report' },
  { id: 'damaged-disposed', label: 'Damaged & Disposed Stock' },
  { id: 'equipment-maintenance', label: 'Equipment Maintenance & Assets' },
];

export function InventoryReportsPanel() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('current-stock');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setReport(await erpService.getInventoryReport(reportType, { from, to }));
    } catch (err) {
      addToast(err.message || 'Unable to run inventory report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, from, reportType, to]);

  useEffect(() => {
    load();
  }, [load]);

  const handleExport = () => {
    if (!report?.rows?.length) {
      addToast('No rows available to export.', 'error');
      return;
    }
    const objects = report.rows.map((r) => Object.fromEntries((report.columns || []).map((c, idx) => [c, r[idx] ?? ''])));
    downloadCsv(`micro360-inventory-${reportType}-${from}.csv`, objects);
    addToast('Inventory report CSV exported.', 'success');
  };

  return (
    <Card
      title="Inventory, Procurement & Asset Reports"
      subtitle="15 real-time hospital store, procurement, supplier, and biomedical maintenance analytics reports"
      action={
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={Download} onClick={handleExport}>Export CSV</Button>
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print / PDF</Button>
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium">Report Category</label>
          <select value={reportType} onChange={(e) => setReportType(e.target.value)} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            {INV_REPORT_TYPES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
        </div>
        <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <div className="flex gap-2 items-end">
          <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="flex-1" />
          <Button size="md" variant="navy" icon={RefreshCw} loading={loading} onClick={load}>Run</Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
              {(report?.columns || []).map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={report?.columns?.length || 4} className="py-6 text-center text-ink-muted">Generating report...</td></tr>
            ) : !report?.rows?.length ? (
              <tr><td colSpan={report?.columns?.length || 4} className="py-6 text-center text-ink-muted">No rows found for selected filter.</td></tr>
            ) : (
              report.rows.map((row, i) => (
                <tr key={i}>{row.map((cell, ci) => <td key={ci} className="py-2 pr-3">{String(cell)}</td>)}</tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const INV_TABS = [
  { id: 'dashboard', label: 'Inventory Dashboard & Alerts', icon: Boxes },
  { id: 'items-batches', label: 'Items, Batches & Movements', icon: Layers },
  { id: 'suppliers', label: 'Suppliers & Vendors', icon: Building2 },
  { id: 'procurement-grn', label: 'PR Approvals, PO & GRN', icon: ClipboardCheck },
  { id: 'dept-stock', label: 'Department Stock & Transfers', icon: Boxes },
  { id: 'invoices-assets', label: 'Supplier Invoices & Assets', icon: Receipt },
  { id: 'reports', label: 'Inventory Reports (15)', icon: FileBarChart2 },
];

export function InventoryWorkspaceHub({ initialTab = 'dashboard', deptPreset = '' }) {
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-surface-border bg-white p-2 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
        {INV_TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                active
                  ? 'bg-brand text-white shadow-subtle'
                  : 'text-ink-body hover:bg-surface-section dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'dashboard' && <InventoryDashboardPanel />}
      {tab === 'items-batches' && <InventoryItemsBatchesPanel />}
      {tab === 'suppliers' && <SuppliersFullModule />}
      {tab === 'procurement-grn' && <ProcurementGrnModule />}
      {tab === 'dept-stock' && <DepartmentStockPanel presetDept={deptPreset} />}
      {tab === 'invoices-assets' && <SupplierInvoicesAndAssetsPanel />}
      {tab === 'reports' && <InventoryReportsPanel />}
    </div>
  );
}
