import { useCallback, useEffect, useState } from 'react';
import { Package, Pill, Plus, RefreshCw } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { PharmacyWorkspaceHub } from '../pharmacy/PharmacyProcurementReturnsReportsModule';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function PharmacyInventoryAdminModule({ defaultTab = 'pharmacy' }) {
  const { addToast } = useToast();
  const [tab, setTab] = useState(defaultTab);
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const [itemOpen, setItemOpen] = useState(false);
  const [moveOpen, setMoveOpen] = useState(false);
  const [supOpen, setSupOpen] = useState(false);
  const [poOpen, setPoOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const [itemForm, setItemForm] = useState({ itemCode: '', name: '', category: 'Consumables', stockQty: 50, reorderLevel: 15, unitCost: 120 });
  const [moveForm, setMoveForm] = useState({ inventoryItemId: '', movementType: 'IN', quantity: 10, notes: '' });
  const [supForm, setSupForm] = useState({ code: '', name: '', contactName: '', phone: '', email: '' });
  const [poForm, setPoForm] = useState({ vendorName: '', itemsSummary: '', totalValue: 25000 });

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const data = await erpService.getInventoryOverview();
      setOverview(data);
      if (data.inventoryItems?.[0]) {
        setMoveForm((m) => ({ ...m, inventoryItemId: m.inventoryItemId || data.inventoryItems[0].id }));
      }
    } catch (err) {
      addToast({ title: 'Inventory Load Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleCreateItem = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createInventoryItem({
        ...itemForm,
        stockQty: Number(itemForm.stockQty),
        reorderLevel: Number(itemForm.reorderLevel),
        unitCost: Number(itemForm.unitCost),
      });
      addToast({ title: 'Item Added', message: `${itemForm.name} saved to Inventory.`, tone: 'success' });
      setItemOpen(false);
      await loadOverview();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleMove = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.recordStockMovement({ ...moveForm, quantity: Number(moveForm.quantity) });
      addToast({ title: 'Stock Updated', message: 'Movement committed transactionally.', tone: 'success' });
      setMoveOpen(false);
      await loadOverview();
    } catch (err) {
      addToast({ title: 'Stock Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSupplier = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createSupplier(supForm);
      addToast({ title: 'Supplier Created', message: `${supForm.name} registered.`, tone: 'success' });
      setSupOpen(false);
      await loadOverview();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handlePO = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createPurchaseOrder({ ...poForm, totalValue: Number(poForm.totalValue) });
      addToast({ title: 'PO Created', message: 'Purchase Order saved.', tone: 'success' });
      setPoOpen(false);
      await loadOverview();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const s = overview?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            {tab === 'pharmacy' ? <Pill className="h-6 w-6 text-[#0F766E]" /> : <Package className="h-6 w-6 text-[#2563EB]" />}
            Pharmacy & Hospital Inventory Administration
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Monitor medicine batches, low-stock & expiry alerts, suppliers, purchase orders, and stock movements.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant={tab === 'pharmacy' ? 'primary' : 'outline'} onClick={() => setTab('pharmacy')}>Pharmacy Stock</Button>
          <Button size="sm" variant={tab === 'inventory' ? 'primary' : 'outline'} onClick={() => setTab('inventory')}>Inventory & Procurement</Button>
          <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadOverview}>Refresh</Button>
        </div>
      </div>

      {/* Monitoring Summary Cards */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
        {[
          { label: 'Total Medicines', value: s.totalMedicines ?? 0 },
          { label: 'Medicine Stock', value: s.totalMedicineStock ?? 0 },
          { label: 'Low-Stock Alerts', value: s.lowStockAlerts ?? 0 },
          { label: 'Expiring Soon', value: s.expiringBatchesCount ?? 0 },
          { label: 'Categories', value: s.inventoryCategoriesCount ?? 0 },
          { label: 'Suppliers', value: s.suppliersCount ?? 0 },
          { label: 'Purchase Orders', value: s.purchaseOrdersCount ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-[#E8EAED] bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-[#626A73] dark:text-slate-400">{k.label}</p>
            <p className="mt-1.5 text-xl font-bold">{k.value}</p>
          </div>
        ))}
      </section>

      {tab === 'pharmacy' ? (
        <div className="space-y-6">
          {(overview?.expiringBatches || []).length > 0 && (
            <Card title="Expiring / Soon-to-Expire Medicine Batches">
              <div className="space-y-2 text-xs">
                {overview.expiringBatches.map((b) => (
                  <div key={b.id} className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-900">
                    <span><strong>{b.medicineName}</strong> • Batch {b.batchNumber} ({b.quantity} units)</span>
                    <span>Expires: {formatDateOnly(b.expiryDate)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          <PharmacyWorkspaceHub initialTab="dashboard" />
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" icon={Plus} onClick={() => setItemOpen(true)}>Add Inventory Item</Button>
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setMoveOpen(true)}>Record Stock Movement</Button>
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setSupOpen(true)}>Add Supplier</Button>
            <Button size="sm" variant="outline" icon={Plus} onClick={() => setPoOpen(true)}>Create Purchase Order</Button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <Card title={`Inventory Items (${overview?.inventoryItems?.length || 0})`} className="lg:col-span-7">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                      <th className="py-2 pr-3">Code / Name</th>
                      <th className="py-2 pr-3">Category</th>
                      <th className="py-2 pr-3">Qty</th>
                      <th className="py-2 pr-3">Unit Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                    {(overview?.inventoryItems || []).map((i) => (
                      <tr key={i.id}>
                        <td className="py-2 pr-3 font-semibold">{i.itemCode} — {i.name}</td>
                        <td className="py-2 pr-3">{i.category}</td>
                        <td className="py-2 pr-3">
                          <Badge tone={i.stockQty <= i.reorderLevel ? 'rose' : 'success'}>{i.stockQty}</Badge>
                        </td>
                        <td className="py-2 pr-3">{formatCurrency(i.unitCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>

            <Card title={`Recent Stock Movements (${overview?.stockMovements?.length || 0})`} className="lg:col-span-5">
              {(overview?.stockMovements || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No stock movements logged yet.</p>
              ) : (
                <div className="space-y-2 text-xs">
                  {overview.stockMovements.map((mv) => (
                    <div key={mv.id} className="flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 dark:border-slate-800">
                      <span><Badge tone={mv.movementType === 'IN' ? 'success' : 'amber'}>{mv.movementType}</Badge> {mv.inventoryItem?.name} (x{mv.quantity})</span>
                      <span className="text-[11px] text-[#626A73]">{formatDateTime(mv.movedAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <Card title={`Approved Suppliers (${overview?.suppliers?.length || 0})`}>
              {(overview?.suppliers || []).map((sup) => (
                <div key={sup.id} className="mb-2 flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 text-xs dark:border-slate-800">
                  <span><strong>{sup.name}</strong> ({sup.code})</span>
                  <span className="text-[#626A73]">{sup.phone || sup.email || '-'}</span>
                </div>
              ))}
            </Card>
            <Card title={`Purchase Orders (${overview?.purchaseOrders?.length || 0})`}>
              {(overview?.purchaseOrders || []).length === 0 ? (
                <p className="text-xs text-[#626A73]">No purchase orders logged yet.</p>
              ) : (
                overview.purchaseOrders.map((po) => (
                  <div key={po.id} className="mb-2 flex items-center justify-between rounded-lg border border-[#E8EAED] px-3 py-2 text-xs dark:border-slate-800">
                    <span><strong>{po.poNumber}</strong> • {po.vendorName}</span>
                    <Badge tone="brand">{formatCurrency(po.totalValue)} • {po.status}</Badge>
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      )}

      <Modal isOpen={itemOpen} onClose={() => setItemOpen(false)} title="Add Inventory Item">
        <form onSubmit={handleCreateItem} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Item Code" value={itemForm.itemCode} onChange={(e) => setItemForm((p) => ({ ...p, itemCode: e.target.value }))} required />
            <Input label="Item Name" value={itemForm.name} onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Category" value={itemForm.category} onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))} required />
            <Input type="number" label="Initial Qty" value={itemForm.stockQty} onChange={(e) => setItemForm((p) => ({ ...p, stockQty: e.target.value }))} required />
            <Input type="number" label="Unit Cost" value={itemForm.unitCost} onChange={(e) => setItemForm((p) => ({ ...p, unitCost: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setItemOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Item</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={moveOpen} onClose={() => setMoveOpen(false)} title="Record Stock Movement">
        <form onSubmit={handleMove} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Inventory Item</label>
            <select value={moveForm.inventoryItemId} onChange={(e) => setMoveForm((p) => ({ ...p, inventoryItemId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {(overview?.inventoryItems || []).map((i) => <option key={i.id} value={i.id}>{i.name} (Stock: {i.stockQty})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Type</label>
              <select value={moveForm.movementType} onChange={(e) => setMoveForm((p) => ({ ...p, movementType: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['IN', 'OUT', 'TRANSFER', 'ADJUSTMENT'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <Input type="number" label="Quantity" value={moveForm.quantity} onChange={(e) => setMoveForm((p) => ({ ...p, quantity: e.target.value }))} required />
          </div>
          <Input label="Notes" value={moveForm.notes} onChange={(e) => setMoveForm((p) => ({ ...p, notes: e.target.value }))} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setMoveOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Commit Movement</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={supOpen} onClose={() => setSupOpen(false)} title="Add Supplier">
        <form onSubmit={handleSupplier} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Supplier Code" value={supForm.code} onChange={(e) => setSupForm((p) => ({ ...p, code: e.target.value }))} required />
            <Input label="Supplier Name" value={supForm.name} onChange={(e) => setSupForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Phone" value={supForm.phone} onChange={(e) => setSupForm((p) => ({ ...p, phone: e.target.value }))} />
            <Input type="email" label="Email" value={supForm.email} onChange={(e) => setSupForm((p) => ({ ...p, email: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setSupOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Supplier</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={poOpen} onClose={() => setPoOpen(false)} title="Raise Purchase Order">
        <form onSubmit={handlePO} className="space-y-3">
          <Input label="Vendor Name" value={poForm.vendorName} onChange={(e) => setPoForm((p) => ({ ...p, vendorName: e.target.value }))} required />
          <Input label="Items Summary" value={poForm.itemsSummary} onChange={(e) => setPoForm((p) => ({ ...p, itemsSummary: e.target.value }))} required />
          <Input type="number" label="Total Value (INR)" value={poForm.totalValue} onChange={(e) => setPoForm((p) => ({ ...p, totalValue: e.target.value }))} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setPoOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Submit PO</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
