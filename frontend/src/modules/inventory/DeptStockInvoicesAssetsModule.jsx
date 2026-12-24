import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CreditCard,
  Plus,
  Receipt,
  Wrench,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly } from '../../utilities/formatters';

export function DepartmentStockPanel({ presetDept = '' }) {
  const { addToast } = useToast();
  const [dept, setDept] = useState(presetDept);
  const [data, setData] = useState({ departmentStocks: [], pharmacySyncedCount: 0 });
  const [items, setItems] = useState([]);
  const [openTxn, setOpenTxn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [txn, setTxn] = useState({ inventoryItemId: '', movementType: 'TRANSFER', quantity: 5, fromLocation: 'CENTRAL_STORE', toLocation: presetDept || 'OT', departmentCode: presetDept || 'OT', reason: '' });

  const load = useCallback(async () => {
    try {
      const [ds, it] = await Promise.all([erpService.listDepartmentStocks(dept), erpService.listInventoryItems()]);
      setData(ds || { departmentStocks: [], pharmacySyncedCount: 0 });
      setItems(it || []);
      if (it?.[0]) setTxn((p) => ({ ...p, inventoryItemId: p.inventoryItemId || it[0].id }));
    } catch (err) {
      addToast(err.message || 'Unable to load department stock.', 'error');
    }
  }, [addToast, dept]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.recordInventoryStockTxn({ ...txn, quantity: Number(txn.quantity) });
      addToast(res?.message || 'Department stock updated.', 'success');
      setOpenTxn(false);
      setTxn((p) => ({ ...p, reason: '' }));
      load();
    } catch (err) {
      addToast(err.message || 'Transfer or consumption blocked.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card
      title={`Department-Wise Stock Balances (${data.departmentStocks?.length || 0})`}
      subtitle={`Pharmacy synced SKUs: ${data.pharmacySyncedCount || 0} · Track OT, Emergency, Laboratory, Radiology, ICU, and Ward consumption`}
      action={
        <div className="flex flex-wrap gap-2">
          <select value={dept} onChange={(e) => setDept(e.target.value)} className="h-8 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Departments</option>
            {['CENTRAL_STORE', 'OT', 'EMERGENCY', 'LABORATORY', 'RADIOLOGY', 'ICU', 'GENERAL_WARDS', 'PHARMACY'].map((d) => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <Button size="sm" icon={ArrowLeftRight} onClick={() => setOpenTxn(true)}>Transfer / Consume</Button>
        </div>
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
              <th className="py-2 pr-3">Department</th>
              <th className="py-2 pr-3">Item Code</th>
              <th className="py-2 pr-3">Item Name</th>
              <th className="py-2 pr-3">Category</th>
              <th className="py-2 pr-3">Qty On Hand</th>
              <th className="py-2 pr-3">Est. Value</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border dark:divide-slate-800">
            {(data.departmentStocks || []).map((row) => (
              <tr key={row.id}>
                <td className="py-2 pr-3"><Badge tone="brand">{row.departmentCode}</Badge></td>
                <td className="py-2 pr-3 font-mono">{row.inventoryItem?.itemCode}</td>
                <td className="py-2 pr-3 font-semibold">{row.inventoryItem?.name}</td>
                <td className="py-2 pr-3">{row.inventoryItem?.category}</td>
                <td className="py-2 pr-3 font-bold">{row.quantity} {row.inventoryItem?.unit}</td>
                <td className="py-2 pr-3">{formatCurrency(row.quantity * (row.unitCost || 0))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={openTxn} onClose={() => setOpenTxn(false)} title="Inter-Department Stock Transfer / Issue / Consumption">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Inventory Item</label>
            <select value={txn.inventoryItemId} onChange={(e) => setTxn((p) => ({ ...p, inventoryItemId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {items.map((i) => <option key={i.id} value={i.id}>{i.itemCode} — {i.name} (Avail: {i.stockQty})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Action</label>
              <select value={txn.movementType} onChange={(e) => setTxn((p) => ({ ...p, movementType: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="TRANSFER">Transfer</option>
                <option value="CONSUMPTION">Consume</option>
                <option value="OUT">Direct Issue</option>
              </select>
            </div>
            <Input label="From Dept" value={txn.fromLocation} onChange={(e) => setTxn((p) => ({ ...p, fromLocation: e.target.value }))} />
            <Input label="To Dept" value={txn.departmentCode} onChange={(e) => setTxn((p) => ({ ...p, departmentCode: e.target.value, toLocation: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Quantity" type="number" value={txn.quantity} onChange={(e) => setTxn((p) => ({ ...p, quantity: e.target.value }))} required />
            <Input label="Reason / Procedure" value={txn.reason} onChange={(e) => setTxn((p) => ({ ...p, reason: e.target.value }))} placeholder="Issued for Case OT-01" required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenTxn(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Commit Transfer</Button>
          </div>
        </form>
      </Modal>
    </Card>
  );
}

export function SupplierInvoicesAndAssetsPanel() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [pos, setPos] = useState([]);
  const [assets, setAssets] = useState([]);
  const [saving, setSaving] = useState(false);

  const [openInv, setOpenInv] = useState(false);
  const [invForm, setInvForm] = useState({ invoiceNo: '', supplierId: '', purchaseOrderId: '', taxAmount: 0, totalAmount: 10000 });
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({ amount: 0, paymentMethod: 'NEFT_RTGS', referenceNo: '', notes: '' });
  const [openAsset, setOpenAsset] = useState(false);
  const [assetForm, setAssetForm] = useState({ assetCode: '', name: '', category: 'Patient Monitors', manufacturer: '', model: '', serialNumber: '', purchaseCost: 85000, assignedDepartment: 'ICU', location: 'ICU-Bay-1' });
  const [maintTarget, setMaintTarget] = useState(null);
  const [maintForm, setMaintForm] = useState({ action: 'MAINTENANCE', assignedDepartment: 'ICU', location: '', cost: 2500, notes: '' });

  const canFinance = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'INVENTORY_MANAGER', 'ACCOUNTANT', 'BILLING_STAFF'].includes(user?.role);

  const loadAll = useCallback(async () => {
    try {
      const [supList, poList, astList, invList] = await Promise.all([
        erpService.listSuppliersFull(),
        erpService.listPurchaseOrdersFull(),
        erpService.listAssets(),
        canFinance ? erpService.listSupplierInvoices().catch(() => []) : Promise.resolve([]),
      ]);
      setSuppliers(supList || []);
      setPos(poList || []);
      setAssets(astList || []);
      setInvoices(invList || []);
      if (supList?.[0]) setInvForm((p) => ({ ...p, supplierId: p.supplierId || supList[0].id }));
    } catch (err) {
      addToast(err.message || 'Unable to load supplier invoices and assets.', 'error');
    }
  }, [addToast, canFinance]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createSupplierInvoice({
        ...invForm,
        purchaseOrderId: invForm.purchaseOrderId || null,
        taxAmount: Number(invForm.taxAmount),
        totalAmount: Number(invForm.totalAmount),
      });
      addToast('Supplier invoice logged.', 'success');
      setOpenInv(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Invoice log failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      const res = await erpService.recordSupplierPayment(payTarget.id, { ...payForm, amount: Number(payForm.amount) });
      addToast(res?.message || 'Supplier payment recorded.', 'success');
      setPayTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Payment verification failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAsset = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createAsset({ ...assetForm, purchaseCost: Number(assetForm.purchaseCost) });
      addToast(`Equipment ${assetForm.name} added to registry.`, 'success');
      setOpenAsset(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Asset creation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAssetAction = async (e) => {
    e.preventDefault();
    if (!maintTarget) return;
    setSaving(true);
    try {
      await erpService.performAssetAction(maintTarget.id, { ...maintForm, cost: Number(maintForm.cost) });
      addToast('Asset record & maintenance log updated.', 'success');
      setMaintTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Asset action failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {canFinance && (
        <Card
          title={`Supplier Invoices & Payables (${invoices.length})`}
          subtitle="Verified vendor invoices synced with Hospital Finance Expense ledger"
          action={<Button size="sm" icon={Receipt} onClick={() => setOpenInv(true)}>Log Supplier Invoice</Button>}
        >
          <div className="space-y-2 text-xs">
            {invoices.map((inv) => {
              const bal = Math.max(0, inv.totalAmount - inv.paidAmount);
              return (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <p className="font-bold">
                      <span className="font-mono text-brand">{inv.invoiceNo}</span> · {inv.supplier?.name} · Total {formatCurrency(inv.totalAmount)}
                    </p>
                    <p className="text-ink-muted">Paid: {formatCurrency(inv.paidAmount)} · Balance: {formatCurrency(bal)} · PO: {inv.purchaseOrder?.poNumber || 'Direct'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={inv.status === 'PAID' ? 'teal' : 'amber'}>{inv.status}</Badge>
                    {bal > 0 && (
                      <Button
                        size="sm"
                        variant="navy"
                        icon={CreditCard}
                        onClick={() => {
                          setPayTarget(inv);
                          setPayForm({ amount: bal, paymentMethod: 'NEFT_RTGS', referenceNo: `TXN-${String(Date.now()).slice(-6)}`, notes: 'Verified supplier settlement' });
                        }}
                      >
                        Record Payment
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <Card
        title={`Biomedical Equipment & Hospital Assets (${assets.length})`}
        subtitle="Track monitors, ventilators, imaging scanners, OT suites, preventive maintenance, and transfers"
        action={<Button size="sm" icon={Plus} onClick={() => setOpenAsset(true)}>Register Asset</Button>}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Asset Code</th>
                <th className="py-2 pr-3">Equipment Name</th>
                <th className="py-2 pr-3">Dept / Location</th>
                <th className="py-2 pr-3">Condition / Status</th>
                <th className="py-2 pr-3">Next Service</th>
                <th className="py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {assets.map((a) => (
                <tr key={a.id}>
                  <td className="py-2 pr-3 font-mono font-semibold text-brand">{a.assetCode}</td>
                  <td className="py-2 pr-3 font-semibold">{a.name} <span className="text-[11px] font-normal text-ink-muted">({a.serialNumber})</span></td>
                  <td className="py-2 pr-3">{a.assignedDepartment} · {a.location}</td>
                  <td className="py-2 pr-3"><Badge tone={a.status === 'OPERATIONAL' ? 'teal' : a.status === 'RETIRED' ? 'rose' : 'amber'}>{a.condition} · {a.status}</Badge></td>
                  <td className="py-2 pr-3">{a.nextMaintenanceAt ? formatDateOnly(a.nextMaintenanceAt) : '-'}</td>
                  <td className="py-2 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      icon={Wrench}
                      onClick={() => {
                        setMaintTarget(a);
                        setMaintForm({ action: 'MAINTENANCE', assignedDepartment: a.assignedDepartment, location: a.location, cost: 2500, notes: '' });
                      }}
                    >
                      Maintain / Transfer
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modals */}
      <Modal isOpen={openInv} onClose={() => setOpenInv(false)} title="Log Supplier Invoice">
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Supplier Invoice #" value={invForm.invoiceNo} onChange={(e) => setInvForm((p) => ({ ...p, invoiceNo: e.target.value }))} required />
            <div>
              <label className="mb-1 block text-xs font-medium">Supplier</label>
              <select value={invForm.supplierId} onChange={(e) => setInvForm((p) => ({ ...p, supplierId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Linked PO</label>
              <select value={invForm.purchaseOrderId} onChange={(e) => setInvForm((p) => ({ ...p, purchaseOrderId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="">None / Direct</option>
                {pos.map((o) => <option key={o.id} value={o.id}>{o.poNumber}</option>)}
              </select>
            </div>
            <Input label="Tax (INR)" type="number" value={invForm.taxAmount} onChange={(e) => setInvForm((p) => ({ ...p, taxAmount: e.target.value }))} />
            <Input label="Total Amount" type="number" value={invForm.totalAmount} onChange={(e) => setInvForm((p) => ({ ...p, totalAmount: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenInv(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Invoice</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(payTarget)} onClose={() => setPayTarget(null)} title={`Record Supplier Payment · ${payTarget?.invoiceNo || ''}`}>
        <form onSubmit={handlePay} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Amount (INR)" type="number" value={payForm.amount} onChange={(e) => setPayForm((p) => ({ ...p, amount: e.target.value }))} required />
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Method</label>
              <select value={payForm.paymentMethod} onChange={(e) => setPayForm((p) => ({ ...p, paymentMethod: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="NEFT_RTGS">NEFT / RTGS</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="UPI">UPI</option>
                <option value="CHEQUE">Cheque</option>
              </select>
            </div>
          </div>
          <Input label="Verified Transaction Ref #" value={payForm.referenceNo} onChange={(e) => setPayForm((p) => ({ ...p, referenceNo: e.target.value }))} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={CreditCard}>Confirm Payment & Log Expense</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openAsset} onClose={() => setOpenAsset(false)} title="Register Medical Equipment / Asset">
        <form onSubmit={handleCreateAsset} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Asset Code" value={assetForm.assetCode} onChange={(e) => setAssetForm((p) => ({ ...p, assetCode: e.target.value }))} placeholder="AST-VENT-02" required />
            <Input label="Equipment Name" value={assetForm.name} onChange={(e) => setAssetForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Category" value={assetForm.category} onChange={(e) => setAssetForm((p) => ({ ...p, category: e.target.value }))} required />
            <Input label="Serial Number" value={assetForm.serialNumber} onChange={(e) => setAssetForm((p) => ({ ...p, serialNumber: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Department" value={assetForm.assignedDepartment} onChange={(e) => setAssetForm((p) => ({ ...p, assignedDepartment: e.target.value }))} required />
            <Input label="Location" value={assetForm.location} onChange={(e) => setAssetForm((p) => ({ ...p, location: e.target.value }))} required />
            <Input label="Cost (INR)" type="number" value={assetForm.purchaseCost} onChange={(e) => setAssetForm((p) => ({ ...p, purchaseCost: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenAsset(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Asset</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(maintTarget)} onClose={() => setMaintTarget(null)} title={`Asset Lifecycle Action · ${maintTarget?.assetCode || ''}`}>
        <form onSubmit={handleAssetAction} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Action</label>
              <select value={maintForm.action} onChange={(e) => setMaintForm((p) => ({ ...p, action: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="MAINTENANCE">Log Maintenance</option>
                <option value="CALIBRATION">Log Calibration</option>
                <option value="TRANSFER">Transfer Department</option>
                <option value="RETIRE">Retire Asset</option>
              </select>
            </div>
            <Input label="Cost (INR)" type="number" value={maintForm.cost} onChange={(e) => setMaintForm((p) => ({ ...p, cost: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Department" value={maintForm.assignedDepartment} onChange={(e) => setMaintForm((p) => ({ ...p, assignedDepartment: e.target.value }))} />
            <Input label="Location" value={maintForm.location} onChange={(e) => setMaintForm((p) => ({ ...p, location: e.target.value }))} />
          </div>
          <Input label="Service / Inspection Notes" value={maintForm.notes} onChange={(e) => setMaintForm((p) => ({ ...p, notes: e.target.value }))} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setMaintTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving}>Update Asset</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
