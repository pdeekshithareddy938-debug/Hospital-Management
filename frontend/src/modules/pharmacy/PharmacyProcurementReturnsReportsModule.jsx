import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Download, FileBarChart2, PackageCheck, Plus, Printer, RotateCcw, Truck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { downloadCsv, formatCurrency, formatDateOnly } from '../../utilities/formatters';
import { PharmacyDashboardAlertsModule } from './PharmacyDashboardAlertsModule';
import { PharmacyMedicinesCategoriesModule, PharmacyBatchesModule } from './PharmacyMedicinesBatchesModule';
import { PharmacyPrescriptionsDispensingModule } from './PharmacyPrescriptionsDispensingModule';

export function PharmacySuppliersPoModule() {
  const { addToast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [pos, setPos] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [supForm, setSupForm] = useState({ code: '', name: '', contactName: '', phone: '', email: '', taxRegNo: '', suppliedCategories: 'Medicines' });
  const [poForm, setPoForm] = useState({ supplierId: '', itemsSummary: '', totalValue: 15000 });
  const [grnTarget, setGrnTarget] = useState(null);
  const [grnForm, setGrnForm] = useState({ medicineId: '', batchNumber: '', expiryDate: '2027-12-31', receivedQty: 50, damagedQty: 0, shortageQty: 0 });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [sList, pList, mList] = await Promise.all([
        erpService.listPharmacySuppliers(),
        erpService.listPharmacyPOs(),
        erpService.listPharmacyMedicines(),
      ]);
      setSuppliers(sList || []);
      setPos(pList || []);
      setMedicines(mList || []);
      if (sList?.[0]) setPoForm((p) => ({ ...p, supplierId: p.supplierId || sList[0].id }));
      if (mList?.[0]) setGrnForm((g) => ({ ...g, medicineId: g.medicineId || mList[0].id }));
    } catch (err) {
      addToast(err.message || 'Unable to load suppliers & purchase orders.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateSup = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createPharmacySupplier(supForm);
      addToast('Supplier registered.', 'success');
      setSupForm({ ...supForm, code: '', name: '', contactName: '', phone: '', email: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Supplier create failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const sup = suppliers.find((s) => s.id === poForm.supplierId);
      await erpService.createPharmacyPO({
        supplierId: poForm.supplierId || null,
        vendorName: sup?.name || 'Approved Pharma Vendor',
        itemsSummary: poForm.itemsSummary,
        totalValue: Number(poForm.totalValue),
        status: 'PENDING_APPROVAL',
      });
      addToast('Purchase Order submitted for approval.', 'success');
      setPoForm({ ...poForm, itemsSummary: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'PO create failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePoStatus = async (poId, status) => {
    try {
      await erpService.updatePharmacyPOStatus(poId, { status });
      addToast(`PO status updated to ${status}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'PO status update failed.', 'error');
    }
  };

  const handleReceiveGrn = async (e) => {
    e.preventDefault();
    if (!grnTarget) return;
    setSaving(true);
    try {
      await erpService.receivePharmacyPOStock(grnTarget.id, {
        items: [{
          medicineId: grnForm.medicineId,
          batchNumber: grnForm.batchNumber,
          expiryDate: grnForm.expiryDate,
          receivedQty: Number(grnForm.receivedQty),
          damagedQty: Number(grnForm.damagedQty),
          shortageQty: Number(grnForm.shortageQty),
        }],
      });
      addToast('Goods Received Note posted and Pharmacy batch inventory updated.', 'success');
      setGrnTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'GRN receiving failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Register Pharmaceutical Supplier" className="lg:col-span-5">
          <form onSubmit={handleCreateSup} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <Input label="Supplier Code" required value={supForm.code} onChange={(e) => setSupForm({ ...supForm, code: e.target.value })} placeholder="SUP-CIPLA-02" />
              <Input label="Supplier Name" required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} placeholder="Cipla Med Distribution" />
              <Input label="Contact Person" value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} />
              <Input label="Phone" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
              <Input label="Email" type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
              <Input label="GST / Tax Reg" value={supForm.taxRegNo} onChange={(e) => setSupForm({ ...supForm, taxRegNo: e.target.value })} />
            </div>
            <Button type="submit" loading={saving} icon={Plus} className="w-full">Save Supplier</Button>
          </form>
        </Card>

        <Card title="Create Pharmacy Purchase Order" className="lg:col-span-7">
          <form onSubmit={handleCreatePo} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium">Supplier</label>
                <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })}>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
                </select>
              </div>
              <Input label="PO Total Value" type="number" required value={poForm.totalValue} onChange={(e) => setPoForm({ ...poForm, totalValue: e.target.value })} />
            </div>
            <Input label="Ordered Medicines & Quantities" required value={poForm.itemsSummary} onChange={(e) => setPoForm({ ...poForm, itemsSummary: e.target.value })} placeholder="Amoxicillin 500mg x 200 strips, Paracetamol 650mg x 300 strips" />
            <Button type="submit" loading={saving} icon={Truck}>Raise Purchase Order</Button>
          </form>

          <div className="mt-5 space-y-2 text-xs">
            <h4 className="font-bold">Purchase Orders & GRN Receiving ({pos.length})</h4>
            {pos.map((po) => (
              <div key={po.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border p-2.5 dark:border-slate-800">
                <div>
                  <span className="font-mono font-bold">{po.poNumber}</span> · {po.vendorName} · <strong>{formatCurrency(po.totalValue)}</strong>
                  <p className="text-[11px] text-ink-muted">{po.itemsSummary}</p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone={po.status === 'RECEIVED' ? 'teal' : 'amber'}>{po.status}</Badge>
                  {['DRAFT', 'PENDING_APPROVAL', 'REQUESTED'].includes(po.status) && (
                    <Button size="sm" variant="outline" onClick={() => handlePoStatus(po.id, 'APPROVED')}>Approve</Button>
                  )}
                  {['APPROVED', 'ORDERED', 'PARTIALLY_RECEIVED', 'REQUESTED'].includes(po.status) && (
                    <Button size="sm" icon={PackageCheck} onClick={() => setGrnTarget(po)}>Receive GRN</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      <Card title={`Approved Suppliers (${suppliers.length})`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
          {suppliers.map((s) => (
            <div key={s.id} className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
              <div className="flex justify-between font-bold">
                <span>{s.name}</span>
                <Badge tone={s.isActive ? 'teal' : 'rose'}>{s.code}</Badge>
              </div>
              <p className="mt-1 text-ink-muted">{s.contactName || '-'} · {s.phone || '-'}</p>
              <p className="text-[11px] text-ink-muted">Orders: {s.purchaseCount} · Total Value: {formatCurrency(s.totalPurchaseValue)}</p>
            </div>
          ))}
        </div>
      </Card>

      <Modal isOpen={Boolean(grnTarget)} onClose={() => setGrnTarget(null)} title="Receive Goods (GRN) into Batch Stock">
        {grnTarget && (
          <form onSubmit={handleReceiveGrn} className="space-y-3 text-xs">
            <p className="font-bold">{grnTarget.poNumber} — {grnTarget.vendorName}</p>
            <div>
              <label className="mb-1 block font-medium">Medicine Received</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={grnForm.medicineId} onChange={(e) => setGrnForm({ ...grnForm, medicineId: e.target.value })}>
                {medicines.map((m) => <option key={m.id} value={m.id}>{m.sku} — {m.brandName}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input label="Batch Number" required value={grnForm.batchNumber} onChange={(e) => setGrnForm({ ...grnForm, batchNumber: e.target.value })} placeholder="GRN-B2027" />
              <Input label="Expiry Date" type="date" required value={grnForm.expiryDate} onChange={(e) => setGrnForm({ ...grnForm, expiryDate: e.target.value })} />
              <Input label="Received Sellable Qty" type="number" required value={grnForm.receivedQty} onChange={(e) => setGrnForm({ ...grnForm, receivedQty: e.target.value })} />
              <Input label="Damaged / Shortage Qty" type="number" value={grnForm.damagedQty} onChange={(e) => setGrnForm({ ...grnForm, damagedQty: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setGrnTarget(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Post GRN & Update Stock</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function PharmacyReturnsModule() {
  const { addToast } = useToast();
  const [returns, setReturns] = useState([]);
  const [batches, setBatches] = useState([]);
  const [form, setForm] = useState({ batchId: '', returnType: 'PATIENT_RETURN', quantity: 2, reason: '' });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [rList, bList] = await Promise.all([erpService.listPharmacyReturns(), erpService.listPharmacyBatches()]);
      setReturns(rList || []);
      setBatches(bList || []);
      if (bList?.[0]) setForm((f) => ({ ...f, batchId: f.batchId || bList[0].id }));
    } catch (err) {
      addToast(err.message || 'Unable to load pharmacy returns.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleLogReturn = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.returnMedicine({ ...form, quantity: Number(form.quantity) });
      addToast(res.message || 'Return logged for quarantine inspection.', 'info');
      setForm({ ...form, reason: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Return failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleInspect = async (id, decision) => {
    try {
      const res = await erpService.inspectPharmacyReturn(id, { decision });
      addToast(res.message || `Return ${decision}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Inspection failed.', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card title="Log Medicine Return (Quarantine First)" subtitle="Returned units require inspection before returning to sellable stock." className="lg:col-span-5">
        <form onSubmit={handleLogReturn} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Medicine Batch</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={form.batchId} onChange={(e) => setForm({ ...form, batchId: e.target.value })}>
              {batches.map((b) => <option key={b.id} value={b.id}>{b.brandName} · {b.batchNumber} (Exp {formatDateOnly(b.expiryDate)})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block font-medium">Return Category</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={form.returnType} onChange={(e) => setForm({ ...form, returnType: e.target.value })}>
                <option value="PATIENT_RETURN">PATIENT_RETURN</option>
                <option value="SUPPLIER_RETURN">SUPPLIER_RETURN</option>
                <option value="DAMAGED">DAMAGED</option>
                <option value="EXPIRED">EXPIRED</option>
              </select>
            </div>
            <Input label="Quantity" type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          </div>
          <Input label="Return Reason" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Unused sealed blister strips returned post-discharge..." />
          <Button type="submit" loading={saving} icon={RotateCcw} className="w-full">Log Quarantine Return</Button>
        </form>
      </Card>

      <Card title={`Returns & Inspection Clearance Queue (${returns.length})`} className="lg:col-span-7">
        {returns.length === 0 ? (
          <p className="text-xs text-ink-muted">No medicine returns logged yet.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {returns.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div>
                  <span className="font-mono font-bold">{r.referenceNo}</span> · {r.medicineName} ({r.batchNumber}) x{r.quantity}
                  <p className="text-[11px] text-ink-muted">{r.returnType} · {r.reason}</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <Badge tone={r.status === 'RESTOCKED' ? 'teal' : r.status === 'DISCARDED' ? 'rose' : 'amber'}>{r.status}</Badge>
                  {r.status === 'INSPECTION_PENDING' && (
                    <>
                      <Button size="sm" icon={CheckCircle2} onClick={() => handleInspect(r.id, 'RESTOCK')}>Approve Restock</Button>
                      <Button size="sm" variant="danger" onClick={() => handleInspect(r.id, 'DISCARD')}>Discard</Button>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

const PHARMACY_REPORT_TYPES = [
  { id: 'daily-sales', label: 'Daily Medicine Sales' },
  { id: 'monthly-sales', label: 'Monthly Medicine Sales' },
  { id: 'medicine-sales', label: 'Medicine-wise Sales' },
  { id: 'category-sales', label: 'Category-wise Sales' },
  { id: 'current-stock', label: 'Current Pharmacy Stock' },
  { id: 'low-stock', label: 'Low-Stock Medicines' },
  { id: 'out-of-stock', label: 'Out-of-Stock Medicines' },
  { id: 'expiring-medicines', label: 'Expiring Medicines' },
  { id: 'expired-medicines', label: 'Expired Medicines' },
  { id: 'batch-inventory', label: 'Batch-wise Inventory' },
  { id: 'purchase-history', label: 'Purchase History' },
  { id: 'supplier-reports', label: 'Supplier Reports' },
  { id: 'prescription-dispensing', label: 'Prescription Dispensing Log' },
  { id: 'medicine-returns', label: 'Medicine Returns & Quarantine' },
  { id: 'pharmacy-revenue', label: 'Pharmacy Revenue Summary' },
];

export function PharmacyReportsModule() {
  const { addToast } = useToast();
  const [reportType, setReportType] = useState('current-stock');
  const [from, setFrom] = useState(new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10));
  const [to, setTo] = useState(new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState('');
  const [report, setReport] = useState({ columns: [], rows: [] });

  const loadReport = useCallback(async () => {
    try {
      setReport(await erpService.getPharmacyReport(reportType, { from, to, category }));
    } catch (err) {
      addToast(err.message || 'Unable to generate pharmacy report.', 'error');
    }
  }, [reportType, from, to, category, addToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExport = () => {
    const csvRows = (report.rows || []).map((r) => Object.fromEntries((report.columns || []).map((c, i) => [c, r[i] ?? ''])));
    downloadCsv(`micro360-pharmacy-${reportType}-${to}.csv`, csvRows);
    addToast('Pharmacy report exported cleanly.', 'success');
  };

  return (
    <Card
      title="Pharmacy Reports & Stock Analytics"
      action={
        <div className="flex gap-2">
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print PDF</Button>
          <Button size="sm" icon={Download} onClick={handleExport} disabled={!report.rows?.length}>Export CSV</Button>
        </div>
      }
    >
      <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
        <div>
          <label className="mb-1 block font-medium">Report Type</label>
          <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={reportType} onChange={(e) => setReportType(e.target.value)}>
            {PHARMACY_REPORT_TYPES.map((rt) => <option key={rt.id} value={rt.id}>{rt.label}</option>)}
          </select>
        </div>
        <Input label="From Date" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="To Date" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Input label="Category Filter" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Antibiotics / Tablets..." />
      </div>

      {['daily-sales', 'monthly-sales', 'medicine-sales', 'category-sales', 'pharmacy-revenue'].includes(reportType) && report.rows?.length > 0 && (
        <div className="mb-5 h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={report.rows.slice(0, 8).map((r) => ({ name: String(r[0]).slice(0, 14), value: Number(r[r.length - 1] || 0) }))}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} />
              <Tooltip />
              <Bar dataKey="value" fill="#0F766E" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {(report.rows || []).length === 0 ? (
        <p className="text-xs text-ink-muted">No pharmacy records matching filter criteria.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                {report.columns.map((c) => <th key={c} className="py-2 pr-3">{c}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {report.rows.map((r, i) => (
                <tr key={i}>
                  {r.map((cell, ci) => <td key={ci} className="py-2 pr-3">{String(cell)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

const TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'medicines', label: 'Medicines & Categories' },
  { id: 'batches', label: 'Batches & Expiry' },
  { id: 'prescriptions', label: 'Prescriptions & FEFO Dispense' },
  { id: 'stock', label: 'Stock Adjustments' },
  { id: 'suppliers', label: 'Suppliers & POs / GRN' },
  { id: 'alerts', label: 'Alerts Config' },
  { id: 'returns', label: 'Returns & Inspection' },
  { id: 'reports', label: 'Pharmacy Reports' },
];

export function PharmacyWorkspaceHub({ initialTab = 'dashboard' }) {
  const [activeTab, setActiveTab] = useState(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardCheck className="h-6 w-6 text-tealclinical" />
            MICRO360 Pharmacy Management System
          </h1>
          <p className="text-xs text-ink-muted">
            FEFO batch-controlled dispensing, doctor prescription sync, auto-billing, procurement, and audit reporting.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-xl border border-surface-border bg-white p-1.5 dark:border-slate-800 dark:bg-[#0F1E33]">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === t.id
                ? 'bg-tealclinical text-white shadow-subtle'
                : 'text-ink-body hover:bg-surface-section dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'dashboard' && <PharmacyDashboardAlertsModule defaultView="dashboard" />}
      {activeTab === 'alerts' && <PharmacyDashboardAlertsModule defaultView="alerts" />}
      {activeTab === 'medicines' && <PharmacyMedicinesCategoriesModule defaultSection="categories" />}
      {activeTab === 'batches' && <PharmacyBatchesModule />}
      {activeTab === 'prescriptions' && <PharmacyPrescriptionsDispensingModule mode="prescriptions" />}
      {activeTab === 'stock' && <PharmacyPrescriptionsDispensingModule mode="stock" />}
      {activeTab === 'suppliers' && <PharmacySuppliersPoModule />}
      {activeTab === 'returns' && <PharmacyReturnsModule />}
      {activeTab === 'reports' && <PharmacyReportsModule />}
    </div>
  );
}
