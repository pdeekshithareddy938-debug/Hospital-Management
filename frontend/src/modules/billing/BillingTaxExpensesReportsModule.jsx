import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, Percent, Printer, Wallet, XCircle } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input } from '../../components/ui';
import { downloadCsv, formatCurrency, formatDateTime } from '../../utilities/formatters';
import { SupplierInvoicesAndAssetsPanel } from '../inventory/DeptStockInvoicesAssetsModule';

export function BillingTaxDiscountsModule() {
  const { addToast } = useToast();
  const [config, setConfig] = useState({
    defaultTaxPct: 5,
    gstRegistration: '',
    requireDiscountApproval: true,
    maxStaffDiscountPct: 10,
    exemptCategories: ['Consultation', 'Laboratory', 'Room & Bed'],
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    erpService
      .getTaxDiscountConfig()
      .then((c) => c && setConfig(c))
      .catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.updateTaxDiscountConfig(config);
      addToast('Tax & discount governance rules saved.', 'success');
    } catch (err) {
      addToast(err.message || 'Unable to update tax configuration.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Discounts, Tax Rates & Exemptions Configuration" subtitle="All invoice tax/discount calculations are enforced server-side according to hospital configuration.">
      <form onSubmit={handleSave} className="max-w-xl space-y-4 text-xs">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input
            label="Default Taxable GST/VAT (%)"
            type="number"
            step="0.5"
            value={config.defaultTaxPct}
            onChange={(e) => setConfig({ ...config, defaultTaxPct: Number(e.target.value) })}
          />
          <Input
            label="GST / Tax Registration Number"
            value={config.gstRegistration || ''}
            onChange={(e) => setConfig({ ...config, gstRegistration: e.target.value })}
          />
          <Input
            label="Max Staff Discount Cap (%)"
            type="number"
            value={config.maxStaffDiscountPct}
            onChange={(e) => setConfig({ ...config, maxStaffDiscountPct: Number(e.target.value) })}
          />
        </div>

        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            checked={config.requireDiscountApproval}
            onChange={(e) => setConfig({ ...config, requireDiscountApproval: e.target.checked })}
          />
          Require Accountant / Administrator authorization for discounts
        </label>

        <Input
          label="Tax-Exempt Service Categories (comma-separated)"
          value={(config.exemptCategories || []).join(', ')}
          onChange={(e) =>
            setConfig({
              ...config,
              exemptCategories: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
            })
          }
        />

        <Button type="submit" loading={saving} icon={Percent}>Save Tax & Discount Policy</Button>
      </form>
    </Card>
  );
}

const EXPENSE_CATEGORIES = [
  'Staff salaries',
  'Medical supplies',
  'Medicines',
  'Equipment',
  'Electricity',
  'Maintenance',
  'Rent',
  'Laboratory supplies',
  'Other operational expenses',
];

export function BillingExpensesModule() {
  const { addToast } = useToast();
  const [expenses, setExpenses] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    category: 'Medical supplies',
    department: 'Nursing & ICU',
    description: '',
    amount: '',
    method: 'BANK_TRANSFER',
    supportingDocRef: '',
  });

  const loadExpenses = useCallback(async () => {
    try {
      setExpenses((await erpService.listExpenses()) || []);
    } catch (err) {
      addToast(err.message || 'Unable to load hospital expenses.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createExpense(form);
      addToast('Hospital expense recorded.', 'success');
      setForm({ ...form, description: '', amount: '', supportingDocRef: '' });
      loadExpenses();
    } catch (err) {
      addToast(err.message || 'Failed to record expense.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (id, status) => {
    try {
      await erpService.decideExpense(id, { status });
      addToast(`Expense marked ${status}.`, 'success');
      loadExpenses();
    } catch (err) {
      addToast(err.message || 'Approval action failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Record Hospital Expense" className="lg:col-span-4">
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Expense Category</label>
            <select className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <Input label="Department" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          <Input label="Expense Description" required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="ICU disposable ventilator circuits batch..." />
          <Input label="Amount" type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <Input label="Supporting Voucher / Bill Ref" value={form.supportingDocRef} onChange={(e) => setForm({ ...form, supportingDocRef: e.target.value })} placeholder="VCH-2026-104" />
          <Button type="submit" loading={saving} icon={Wallet} className="w-full">Save Expense</Button>
        </form>
      </Card>

      <Card title={`Hospital Expenses & Approvals (${expenses.length})`} className="lg:col-span-8">
        {expenses.length === 0 ? (
          <p className="text-xs text-ink-muted">No operational expenses recorded yet.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {expenses.map((exp) => (
              <div key={exp.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div>
                  <div className="font-bold">{exp.category} — {exp.description}</div>
                  <div className="text-[11px] text-ink-muted">
                    {exp.department} • {exp.method} • {exp.recordedBy} • {formatDateTime(exp.incurredAt)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-bold">{formatCurrency(exp.amount)}</span>
                  <Badge tone={exp.approvalStatus === 'APPROVED' ? 'teal' : exp.approvalStatus === 'REJECTED' ? 'rose' : 'amber'}>
                    {exp.approvalStatus || 'PENDING_APPROVAL'}
                  </Badge>
                  {(exp.approvalStatus || 'PENDING_APPROVAL') === 'PENDING_APPROVAL' && (
                    <>
                      <Button size="sm" icon={CheckCircle2} onClick={() => handleDecision(exp.id, 'APPROVED')}>Approve</Button>
                      <Button size="sm" variant="danger" icon={XCircle} onClick={() => handleDecision(exp.id, 'REJECTED')}>Reject</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      </div>
      <SupplierInvoicesAndAssetsPanel />
    </div>
  );
}

const FINANCE_REPORTS = [
  { id: 'daily-revenue', label: 'Daily Revenue' },
  { id: 'weekly-revenue', label: 'Weekly Revenue' },
  { id: 'monthly-revenue', label: 'Monthly Revenue' },
  { id: 'yearly-revenue', label: 'Yearly Revenue' },
  { id: 'department-revenue', label: 'Department-wise Revenue' },
  { id: 'doctor-revenue', label: 'Doctor-wise Consultation Revenue' },
  { id: 'pharmacy-revenue', label: 'Pharmacy Revenue' },
  { id: 'laboratory-revenue', label: 'Laboratory Revenue' },
  { id: 'radiology-revenue', label: 'Radiology Revenue' },
  { id: 'admission-room-revenue', label: 'Admission & Room Revenue' },
  { id: 'pending-payments', label: 'Pending Payments' },
  { id: 'outstanding-balances', label: 'Outstanding Balances' },
  { id: 'insurance-claims', label: 'Insurance Claims Report' },
  { id: 'refund-reports', label: 'Refund Reports' },
  { id: 'expense-reports', label: 'Expense Reports' },
  { id: 'profit-loss', label: 'Profit & Loss Summary' },
];

export function BillingReportsModule() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('daily-revenue');
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [department, setDepartment] = useState('');
  const [report, setReport] = useState({ columns: [], rows: [] });
  const [loading, setLoading] = useState(false);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const res = await erpService.getFinanceReport(reportType, { from, to, department });
      setReport(res || { columns: [], rows: [] });
    } catch (err) {
      addToast(err.message || 'Unable to generate financial report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [reportType, from, to, department, addToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = () => {
    const csvRows = (report.rows || []).map((r) =>
      Object.fromEntries((report.columns || []).map((c, i) => [c, r[i] ?? ''])),
    );
    downloadCsv(`micro360-finance-${reportType}-${to}.csv`, csvRows);
    addToast('Financial report exported in Excel-compatible CSV.', 'success');
  };

  const chartData =
    ['daily-revenue', 'weekly-revenue', 'monthly-revenue', 'yearly-revenue'].includes(reportType)
      ? (report.rows || []).map((r) => ({ label: String(r[0]), amount: Number(r[1] || 0) }))
      : [];

  return (
    <Card
      title="Financial Reports, Profit & Loss & Analytics"
      subtitle="Computed strictly from posted PostgreSQL invoices, payments, refunds, insurance claims, and expenses."
      action={
        <div className="flex gap-2">
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print PDF</Button>
          <Button size="sm" icon={Download} onClick={handleExportCsv} disabled={!report.rows?.length}>Export Excel CSV</Button>
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
        <div>
          <label className="mb-1 block text-xs font-medium">Report Category</label>
          <select className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {FINANCE_REPORTS.map((rf) => <option key={rf.id} value={rf.id}>{rf.label}</option>)}
          </select>
        </div>
        <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Input label="Department Filter" value={department} onChange={(e) => setDepartment(e.target.value)} placeholder="OPD / Laboratory / Pharmacy..." />
      </div>

      {chartData.length > 0 && (
        <div className="mb-6 h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="amount" fill="#B45309" radius={[4, 4, 0, 0]} name="Collections" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-ink-muted">Calculating financial report...</p>
      ) : (report.rows || []).length === 0 ? (
        <p className="text-xs text-ink-muted">No financial records found in selected filter range.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                {report.columns.map((col) => <th key={col} className="py-2 pr-3 font-semibold">{col}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {report.rows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="py-2 pr-3">{String(cell)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
