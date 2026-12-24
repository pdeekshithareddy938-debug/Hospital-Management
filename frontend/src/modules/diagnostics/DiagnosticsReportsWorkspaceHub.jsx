import { useCallback, useEffect, useState } from 'react';
import { Boxes, Download, FileBarChart2, FlaskConical, Printer, RefreshCw, Scan, TestTube2 } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Button, Card, Input } from '../../components/ui';
import { downloadCsv } from '../../utilities/formatters';
import { LabDashboardPanel, LabCatalogModule } from './LabDashboardCatalogModule';
import { LabOrdersSampleResultsModule } from './LabOrdersSampleResultsModule';
import { RadiologyDashboardAndCatalog, RadiologyWorkflowModule } from './RadiologyManagementModule';
import { DepartmentStockPanel } from '../inventory/DeptStockInvoicesAssetsModule';

const REPORT_TYPES = [
  { id: 'daily-lab', label: 'Daily Lab Summary' },
  { id: 'monthly-lab', label: 'Monthly Lab Summary' },
  { id: 'pending-investigations', label: 'Pending Investigations' },
  { id: 'completed-investigations', label: 'Completed Investigations' },
  { id: 'critical-results', label: 'Critical Results Audit' },
  { id: 'radiology-appointments', label: 'Radiology Appointments' },
  { id: 'imaging-utilization', label: 'Imaging Equipment Utilization' },
  { id: 'diagnostics-revenue', label: 'Lab & Radiology Revenue' },
];

export function DiagnosticsReportsPanel() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('daily-lab');
  const [from, setFrom] = useState(() => new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const data = await erpService.getDiagnosticsReport(reportType, { from, to });
      setReport(data);
    } catch (err) {
      addToast(err.message || 'Unable to generate diagnostics report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, from, reportType, to]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = () => {
    if (!report?.rows?.length) {
      addToast('No rows available to export.', 'error');
      return;
    }
    const objects = report.rows.map((row) =>
      Object.fromEntries((report.columns || []).map((col, i) => [col, row[i] ?? '']))
    );
    downloadCsv(`micro360-diagnostics-${reportType}-${from}.csv`, objects);
    addToast('Diagnostics report exported as CSV.', 'success');
  };

  return (
    <Card
      title="Diagnostics & Clinical Analytics Reports"
      subtitle="Live database reports across laboratory processing, critical alerts, imaging utilization, and billing revenue"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" icon={Download} onClick={handleExport}>Export CSV</Button>
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print / PDF</Button>
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            {REPORT_TYPES.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>
        </div>
        <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <div className="flex gap-2 items-end">
          <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} className="flex-1" />
          <Button size="md" variant="navy" icon={RefreshCw} loading={loading} onClick={loadReport}>Run</Button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
              {(report?.columns || []).map((col) => (
                <th key={col} className="py-2 pr-3">{col}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border dark:divide-slate-800">
            {loading ? (
              <tr>
                <td colSpan={(report?.columns?.length || 4)} className="py-6 text-center text-ink-muted">Running analytics query...</td>
              </tr>
            ) : !report?.rows?.length ? (
              <tr>
                <td colSpan={(report?.columns?.length || 4)} className="py-6 text-center text-ink-muted">No diagnostics records for this period.</td>
              </tr>
            ) : (
              report.rows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="py-2 pr-3 font-medium">{String(cell)}</td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

const HUB_TABS = [
  { id: 'lab-dashboard', label: 'Lab Dashboard & Alerts', icon: FlaskConical },
  { id: 'lab-orders', label: 'Lab Orders, Samples & Results', icon: TestTube2 },
  { id: 'lab-catalog', label: 'Lab Test Catalogue', icon: FileBarChart2 },
  { id: 'radiology-workflow', label: 'Radiology Workflow & Scheduling', icon: Scan },
  { id: 'imaging-catalog', label: 'Imaging Catalogue & Stats', icon: Scan },
  { id: 'dept-supplies', label: 'Lab/Radiology Supplies', icon: Boxes },
  { id: 'reports', label: 'Diagnostics Reports', icon: FileBarChart2 },
];

export function DiagnosticsWorkspaceHub({ initialTab = 'lab-dashboard', modalityPreset = '' }) {
  const [tab, setTab] = useState(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-surface-border bg-white p-2 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
        {HUB_TABS.map((t) => {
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

      {tab === 'lab-dashboard' && <LabDashboardPanel />}
      {tab === 'lab-orders' && <LabOrdersSampleResultsModule />}
      {tab === 'lab-catalog' && <LabCatalogModule />}
      {tab === 'radiology-workflow' && <RadiologyWorkflowModule initialModality={modalityPreset} />}
      {tab === 'imaging-catalog' && (
        <div className="space-y-5">
          <RadiologyDashboardAndCatalog mode="dashboard" />
          <RadiologyDashboardAndCatalog mode="catalog" />
        </div>
      )}
      {tab === 'dept-supplies' && <DepartmentStockPanel presetDept="LABORATORY" />}
      {tab === 'reports' && <DiagnosticsReportsPanel />}
    </div>
  );
}
