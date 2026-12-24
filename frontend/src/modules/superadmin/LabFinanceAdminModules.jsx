import { useCallback, useEffect, useState } from 'react';
import { FlaskConical, Plus, Receipt, RefreshCw } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { DiagnosticsPharmacyModule } from '../DiagnosticsPharmacyModule';
import { BillingInsuranceModule } from '../BillingInsuranceModule';
import { DiagnosticsWorkspaceHub } from '../diagnostics/DiagnosticsReportsWorkspaceHub';
import { formatCurrency } from '../../utilities/formatters';

export function LabAdminOverviewModule() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [openCatalog, setOpenCatalog] = useState(false);
  const [catForm, setCatForm] = useState({ code: '', name: '', category: 'Biochemistry', referenceRange: 'Normal', unit: 'mg/dL', price: 450 });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await erpService.getLabOverview());
    } catch (err) {
      addToast({ title: 'Lab Overview Failed', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddTest = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createLabCatalogItem({ ...catForm, price: Number(catForm.price) });
      addToast({ title: 'Test Added', message: `${catForm.name} added to Lab Catalogue.`, tone: 'success' });
      setOpenCatalog(false);
      await load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <FlaskConical className="h-6 w-6 text-[#2563EB]" />
            Laboratory Operations & Test Catalogue Overview
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Test catalogue governance, pending vs completed lab reports, critical values, and departmental activity.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" icon={Plus} onClick={() => setOpenCatalog(true)}>Add Lab Test</Button>
          <Button size="sm" variant="outline" icon={RefreshCw} onClick={load}>Refresh</Button>
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: 'Catalogue Tests', value: s.catalogCount ?? 0 },
          { label: 'Total Lab Orders', value: s.totalOrders ?? 0 },
          { label: 'Pending Tests', value: s.pendingTests ?? 0 },
          { label: 'Completed Reports', value: s.completedTests ?? 0 },
          { label: 'Critical Results', value: s.criticalCount ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#E8EAED] bg-white p-4 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-[#626A73] dark:text-slate-400">{k.label}</p>
            <p className="mt-2 text-2xl font-bold">{k.value}</p>
          </div>
        ))}
      </section>

      <Card title={`Lab Test Catalogue (${data?.catalog?.length || 0})`}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Test Name</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Ref. Range</th>
                <th className="py-2 pr-3">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
              {(data?.catalog || []).map((c) => (
                <tr key={c.id}>
                  <td className="py-2 pr-3 font-mono font-semibold text-[#2563EB]">{c.code}</td>
                  <td className="py-2 pr-3 font-medium">{c.name}</td>
                  <td className="py-2 pr-3">{c.category}</td>
                  <td className="py-2 pr-3">{c.referenceRange} {c.unit}</td>
                  <td className="py-2 pr-3">{formatCurrency(c.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <DiagnosticsWorkspaceHub initialTab="lab-dashboard" />

      <Modal isOpen={openCatalog} onClose={() => setOpenCatalog(false)} title="Add Laboratory Test to Catalogue">
        <form onSubmit={handleAddTest} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code" placeholder="HBA1C" value={catForm.code} onChange={(e) => setCatForm((p) => ({ ...p, code: e.target.value }))} required />
            <Input label="Test Name" placeholder="Glycated Hemoglobin" value={catForm.name} onChange={(e) => setCatForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Category" value={catForm.category} onChange={(e) => setCatForm((p) => ({ ...p, category: e.target.value }))} required />
            <Input type="number" label="Price (INR)" value={catForm.price} onChange={(e) => setCatForm((p) => ({ ...p, price: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Reference Range" value={catForm.referenceRange} onChange={(e) => setCatForm((p) => ({ ...p, referenceRange: e.target.value }))} required />
            <Input label="Unit" value={catForm.unit} onChange={(e) => setCatForm((p) => ({ ...p, unit: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setOpenCatalog(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Test</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function FinanceAdminOverviewModule() {
  const { addToast } = useToast();
  const [data, setData] = useState(null);

  const load = useCallback(async () => {
    try {
      setData(await erpService.getFinanceOverview());
    } catch (err) {
      addToast({ title: 'Finance Load Failed', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const s = data?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Receipt className="h-6 w-6 text-[#B45309]" />
            Hospital Finance, Revenue & Claims Overview
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Live PostgreSQL revenue, expenses, pending invoices, completed payments, refunds, and TPA insurance claims.
          </p>
        </div>
        <Button size="sm" variant="outline" icon={RefreshCw} onClick={load}>Refresh</Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'Total Revenue', value: formatCurrency(s.totalRevenue || 0) },
          { label: 'Daily Revenue', value: formatCurrency(s.dailyRevenue || 0) },
          { label: 'Monthly Revenue', value: formatCurrency(s.monthlyRevenue || 0) },
          { label: 'Total Expenses', value: formatCurrency(s.totalExpenses || 0) },
          { label: 'Pending Bills', value: `${s.pendingBillsCount ?? 0} (${formatCurrency(s.pendingBillsAmount || 0)})` },
          { label: 'Completed Payments', value: s.completedPaymentsCount ?? 0 },
          { label: 'Refund Requests', value: s.refundRequestsCount ?? 0 },
          { label: 'Insurance Claims', value: s.insuranceClaimsCount ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#E8EAED] bg-white p-4 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-[#626A73] dark:text-slate-400">{k.label}</p>
            <p className="mt-2 text-lg font-bold">{k.value}</p>
          </div>
        ))}
      </section>

      <BillingInsuranceModule mode="billing" />
    </div>
  );
}
