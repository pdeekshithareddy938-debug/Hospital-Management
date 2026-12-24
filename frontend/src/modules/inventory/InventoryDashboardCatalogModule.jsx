import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Boxes,
  Layers,
  PackagePlus,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function InventoryDashboardPanel() {
  const { addToast } = useToast();
  const [dash, setDash] = useState(null);
  const [alerts, setAlerts] = useState(null);
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [department, setDepartment] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, a] = await Promise.all([
        erpService.getInventoryDashboard({ q, category, department, status }),
        erpService.getInventoryAlerts(),
      ]);
      setDash(d);
      setAlerts(a);
    } catch (err) {
      addToast(err.message || 'Unable to load inventory dashboard.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, category, department, q, status]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const m = dash?.metrics || {};

  const handleAlertAction = async (action, item, batch) => {
    try {
      const res = await erpService.handleInventoryAlertAction({
        action,
        itemId: item?.id || batch?.inventoryItemId || null,
        batchId: batch?.id || null,
        itemName: item?.name || batch?.inventoryItem?.name || 'Stock Item',
        departmentCode: item?.departmentCode || 'CENTRAL_STORE',
        notes: `${action} triggered from Inventory Alert Panel`,
      });
      addToast(res?.message || 'Alert processed.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Alert action failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink-heading dark:text-white">Central Hospital Inventory & Procurement Command</h3>
          <p className="text-xs text-ink-muted">Unified view across Pharmacy medicines, surgical consumables, clinical supplies, and payables</p>
        </div>
        <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadAll}>Refresh</Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {[
          { label: 'Total Items (incl. Meds)', value: m.totalItems ?? 0 },
          { label: 'Total Stock Units', value: m.totalStockQty ?? 0 },
          { label: 'Available Stock', value: m.availableStockQty ?? 0, tone: 'text-tealclinical' },
          { label: 'Low-Stock Items', value: m.lowStockCount ?? 0, tone: 'text-amber-600' },
          { label: 'Out of Stock', value: m.outOfStockCount ?? 0, tone: 'text-rose-600' },
          { label: 'Expiring / Expired', value: `${m.expiringCount ?? 0} / ${m.expiredCount ?? 0}`, tone: 'text-orange-600' },
          { label: 'Inventory Valuation', value: formatCurrency(m.totalInventoryValue ?? 0), tone: 'text-brand' },
          { label: 'Pending POs', value: m.pendingPurchaseOrders ?? 0 },
          { label: 'Received POs', value: m.receivedPurchaseOrders ?? 0, tone: 'text-tealclinical' },
          { label: 'Pending Supplier Payables', value: formatCurrency(m.pendingSupplierPayments ?? 0), tone: 'text-rose-600' },
          { label: 'Store Catalog Items', value: m.storeItemsCount ?? 0 },
          { label: 'Pharmacy Sync Meds', value: m.pharmacyMedicinesCount ?? 0, tone: 'text-brand' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-xl border border-surface-border bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-ink-muted">{kpi.label}</p>
            <p className={`mt-1.5 text-lg font-bold ${kpi.tone || 'text-ink-heading dark:text-white'}`}>{kpi.value}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Valuation by Category (INR)" subtitle="Includes synchronized Pharmacy Medicine stock value">
          {dash?.categoryChart?.length ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dash.categoryChart}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="category" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#0F766E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="py-10 text-center text-xs text-ink-muted">No stock valuation data yet.</p>
          )}
        </Card>

        <Card title="Active Stock & Expiry Alerts" subtitle="Generate Purchase Requests directly or Quarantine expiring stock">
          <div className="max-h-56 space-y-2 overflow-y-auto pr-1 text-xs">
            {(alerts?.lowStock || []).map((it) => (
              <div key={it.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 dark:border-amber-900/40 dark:bg-amber-950/20">
                <div>
                  <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1">
                    <AlertTriangle className="h-3.5 w-3.5" /> LOW STOCK: {it.name} ({it.stockQty} left)
                  </p>
                  <p className="text-[11px] text-ink-muted">Reorder at {it.reorderLevel} · {it.storageLocation}</p>
                </div>
                <div className="flex gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => handleAlertAction('CREATE_PR', it, null)}>Raise PR</Button>
                  <Button size="sm" variant="ghost" onClick={() => handleAlertAction('ACKNOWLEDGE', it, null)}>Ack</Button>
                </div>
              </div>
            ))}
            {(alerts?.expiring || []).map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-900/40 dark:bg-rose-950/20">
                <div>
                  <p className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1">
                    <ShieldAlert className="h-3.5 w-3.5" /> EXPIRING: {b.inventoryItem?.name} · Batch {b.batchNumber}
                  </p>
                  <p className="text-[11px] text-ink-muted">Expires {formatDateOnly(b.expiryDate)} · Qty {b.availableQty}</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => handleAlertAction('QUARANTINE', null, b)}>Quarantine</Button>
              </div>
            ))}
            {!(alerts?.lowStock?.length || alerts?.outOfStock?.length || alerts?.expiring?.length) && (
              <p className="py-10 text-center text-xs text-ink-muted">No pending inventory or expiry alerts.</p>
            )}
          </div>
        </Card>
      </div>

      <Card
        title="Department Stock Filters & Recent Movements"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search code, SKU, item..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-8 rounded-lg border border-surface-border bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-8 rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Categories</option>
              {(dash?.categories || []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className="h-8 rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Departments</option>
              {['CENTRAL_STORE', 'PHARMACY', 'LABORATORY', 'RADIOLOGY', 'EMERGENCY', 'OT', 'GENERAL_WARDS', 'ICU'].map((d) => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-8 rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Status</option>
              <option value="AVAILABLE">Available</option>
              <option value="LOW_STOCK">Low Stock</option>
              <option value="OUT_OF_STOCK">Out of Stock</option>
            </select>
          </div>
        }
      >
        <div className="space-y-2 text-xs">
          {(dash?.recentMovements || []).slice(0, 10).map((mv) => (
            <div key={mv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
              <span>
                <Badge tone={mv.movementType === 'IN' ? 'teal' : ['DAMAGED', 'EXPIRED', 'DISPOSAL'].includes(mv.movementType) ? 'rose' : 'amber'}>
                  {mv.movementType}
                </Badge>{' '}
                <strong>{mv.inventoryItem?.name}</strong> (x{mv.quantity}) · {mv.fromLocation || '-'} → {mv.toLocation || '-'} · {mv.reason || mv.notes || ''}
              </span>
              <span className="text-[11px] text-ink-muted">{mv.performedBy} · {formatDateTime(mv.movedAt)}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function InventoryItemsBatchesPanel() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [batches, setBatches] = useState([]);
  const [categories, setCategories] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openItem, setOpenItem] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [itemForm, setItemForm] = useState({
    itemCode: '',
    name: '',
    category: 'OT Consumables',
    itemType: 'CONSUMABLE',
    unit: 'Box',
    manufacturer: '',
    brand: '',
    stockQty: 50,
    minStockLevel: 10,
    reorderLevel: 20,
    unitCost: 250,
    storageLocation: 'Central Medical Store',
    departmentCode: 'OT',
    supplierId: '',
    batchNumber: '',
    expiryDate: '',
  });

  const [openBatch, setOpenBatch] = useState(false);
  const [batchForm, setBatchForm] = useState({ inventoryItemId: '', batchNumber: '', receivedQty: 25, unitCost: 250, expiryDate: '' });
  const [openTxn, setOpenTxn] = useState(false);
  const [txnForm, setTxnForm] = useState({
    inventoryItemId: '',
    batchId: '',
    movementType: 'OUT',
    quantity: 5,
    fromLocation: 'CENTRAL_STORE',
    toLocation: 'OT',
    departmentCode: 'OT',
    reason: '',
  });

  const canManage = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'INVENTORY_MANAGER', 'PHARMACIST'].includes(user?.role);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [iList, bList, cList, sList] = await Promise.all([
        erpService.listInventoryItems(),
        erpService.listInventoryBatches(),
        erpService.listInventoryCategories(),
        erpService.listSuppliersFull(),
      ]);
      setItems(iList || []);
      setBatches(bList || []);
      setCategories(cList || []);
      setSuppliers(sList || []);
      if (iList?.[0]) {
        setBatchForm((b) => ({ ...b, inventoryItemId: b.inventoryItemId || iList[0].id }));
        setTxnForm((t) => ({ ...t, inventoryItemId: t.inventoryItemId || iList[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load inventory catalogue.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingItem) {
        await erpService.updateInventoryItemFull(editingItem.id, {
          name: itemForm.name,
          category: itemForm.category,
          unit: itemForm.unit,
          manufacturer: itemForm.manufacturer,
          brand: itemForm.brand,
          reorderLevel: Number(itemForm.reorderLevel),
          unitCost: Number(itemForm.unitCost),
          storageLocation: itemForm.storageLocation,
          departmentCode: itemForm.departmentCode,
        });
        addToast('Inventory item updated.', 'success');
      } else {
        await erpService.createInventoryItemFull({
          ...itemForm,
          stockQty: Number(itemForm.stockQty),
          minStockLevel: Number(itemForm.minStockLevel),
          reorderLevel: Number(itemForm.reorderLevel),
          unitCost: Number(itemForm.unitCost),
          supplierId: itemForm.supplierId || null,
          batchNumber: itemForm.batchNumber || null,
          expiryDate: itemForm.expiryDate || null,
        });
        addToast(`Inventory item ${itemForm.name} registered.`, 'success');
      }
      setOpenItem(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to save inventory item.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddBatch = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createInventoryBatch({
        ...batchForm,
        receivedQty: Number(batchForm.receivedQty),
        unitCost: Number(batchForm.unitCost),
        expiryDate: batchForm.expiryDate || null,
      });
      addToast(`Batch ${batchForm.batchNumber} received cleanly.`, 'success');
      setOpenBatch(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Batch save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStockTxn = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.recordInventoryStockTxn({
        ...txnForm,
        quantity: Number(txnForm.quantity),
        batchId: txnForm.batchId || null,
      });
      addToast(res?.message || 'Stock movement logged.', 'success');
      setOpenTxn(false);
      setTxnForm((p) => ({ ...p, reason: '' }));
      loadAll();
    } catch (err) {
      addToast(err.message || 'Stock movement blocked.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchStatus = async (batch, action) => {
    try {
      await erpService.updateInventoryBatch(batch.id, { action, reason: `Batch flagged ${action} during audit` });
      addToast(`Batch ${batch.batchNumber} marked ${action}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Batch update failed.', 'error');
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title={`Hospital Inventory Catalogue (${items.length})`}
        subtitle="Manage surgical, clinical, laboratory, radiology, PPE, and general supplies with FEFO & negative-stock protection"
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" icon={ArrowLeftRight} onClick={() => setOpenTxn(true)}>Stock Issue / Transfer / Disposal</Button>
            {canManage && (
              <>
                <Button size="sm" variant="outline" icon={Layers} onClick={() => setOpenBatch(true)}>Add Batch</Button>
                <Button
                  size="sm"
                  icon={PackagePlus}
                  onClick={() => {
                    setEditingItem(null);
                    setItemForm({
                      itemCode: '',
                      name: '',
                      category: categories[0]?.name || 'OT Consumables',
                      itemType: 'CONSUMABLE',
                      unit: 'Box',
                      manufacturer: '',
                      brand: '',
                      stockQty: 50,
                      minStockLevel: 10,
                      reorderLevel: 20,
                      unitCost: 250,
                      storageLocation: 'Central Medical Store',
                      departmentCode: 'OT',
                      supplierId: suppliers[0]?.id || '',
                      batchNumber: '',
                      expiryDate: '',
                    });
                    setOpenItem(true);
                  }}
                >
                  Add Item
                </Button>
              </>
            )}
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Code / SKU</th>
                <th className="py-2 pr-3">Item Name</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Dept / Location</th>
                <th className="py-2 pr-3">Stock</th>
                <th className="py-2 pr-3">Unit Cost</th>
                <th className="py-2 pr-3">Status</th>
                {canManage && <th className="py-2 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan={8} className="py-6 text-center text-ink-muted">Loading inventory items...</td></tr>
              ) : (
                items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5 pr-3 font-mono font-semibold text-brand">{it.itemCode}</td>
                    <td className="py-2.5 pr-3 font-semibold">{it.name} <span className="text-[11px] font-normal text-ink-muted">({it.unit})</span></td>
                    <td className="py-2.5 pr-3">{it.category}</td>
                    <td className="py-2.5 pr-3">{it.departmentCode || 'CENTRAL'} · {it.storageLocation}</td>
                    <td className="py-2.5 pr-3 font-bold">{it.stockQty}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(it.unitCost)}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={it.stockStatus === 'AVAILABLE' ? 'teal' : it.stockStatus === 'LOW_STOCK' ? 'amber' : 'rose'}>
                        {it.stockStatus}
                      </Badge>
                    </td>
                    {canManage && (
                      <td className="py-2.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setEditingItem(it);
                            setItemForm({ ...it, unitCost: it.unitCost, supplierId: it.supplierId || '' });
                            setOpenItem(true);
                          }}
                        >
                          Edit
                        </Button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title={`Batch-Level Stock & FEFO Locks (${batches.length})`} subtitle="Expired, damaged, and quarantined batches are automatically blocked from clinical issue">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Batch #</th>
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Available Qty</th>
                <th className="py-2 pr-3">Expiry</th>
                <th className="py-2 pr-3">Status</th>
                {canManage && <th className="py-2 text-right">Controls</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2 pr-3 font-mono font-semibold text-brand">{b.batchNumber}</td>
                  <td className="py-2 pr-3">{b.inventoryItem?.name}</td>
                  <td className="py-2 pr-3 font-bold">{b.availableQty}</td>
                  <td className="py-2 pr-3">{b.expiryDate ? formatDateOnly(b.expiryDate) : 'Non-Expiring'}</td>
                  <td className="py-2 pr-3">
                    <Badge tone={b.status === 'ACTIVE' ? 'teal' : 'rose'}>{b.status}</Badge>
                  </td>
                  {canManage && (
                    <td className="py-2 text-right space-x-1">
                      {b.status === 'ACTIVE' ? (
                        <>
                          <Button size="sm" variant="outline" onClick={() => handleBatchStatus(b, 'QUARANTINE')}>Quarantine</Button>
                          <Button size="sm" variant="danger" onClick={() => handleBatchStatus(b, 'DAMAGED')}>Mark Damaged</Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => handleBatchStatus(b, 'ACTIVATE')}>Restore Active</Button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Item Modal */}
      <Modal isOpen={openItem} onClose={() => setOpenItem(false)} title={editingItem ? `Edit ${editingItem.itemCode}` : 'Register Inventory Item'}>
        <form onSubmit={handleSaveItem} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Item Code" value={itemForm.itemCode} disabled={Boolean(editingItem)} onChange={(e) => setItemForm((p) => ({ ...p, itemCode: e.target.value }))} placeholder="ITM-SRG-101" required />
            <Input label="Item Name" value={itemForm.name} onChange={(e) => setItemForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Category</label>
              <select value={itemForm.category} onChange={(e) => setItemForm((p) => ({ ...p, category: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Department</label>
              <select value={itemForm.departmentCode} onChange={(e) => setItemForm((p) => ({ ...p, departmentCode: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['CENTRAL_STORE', 'OT', 'EMERGENCY', 'LABORATORY', 'RADIOLOGY', 'ICU', 'GENERAL_WARDS', 'PHARMACY'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            {!editingItem && <Input label="Opening Qty" type="number" value={itemForm.stockQty} onChange={(e) => setItemForm((p) => ({ ...p, stockQty: e.target.value }))} required />}
            <Input label="Reorder Level" type="number" value={itemForm.reorderLevel} onChange={(e) => setItemForm((p) => ({ ...p, reorderLevel: e.target.value }))} required />
            <Input label="Unit Cost (INR)" type="number" value={itemForm.unitCost} onChange={(e) => setItemForm((p) => ({ ...p, unitCost: e.target.value }))} required />
          </div>
          {!editingItem && (
            <div className="grid grid-cols-2 gap-3">
              <Input label="Initial Batch # (Optional)" value={itemForm.batchNumber} onChange={(e) => setItemForm((p) => ({ ...p, batchNumber: e.target.value }))} placeholder="BAT-2026-01" />
              <Input label="Expiry Date (Optional)" type="date" value={itemForm.expiryDate} onChange={(e) => setItemForm((p) => ({ ...p, expiryDate: e.target.value }))} />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenItem(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={Boxes}>Save Item</Button>
          </div>
        </form>
      </Modal>

      {/* Batch Modal */}
      <Modal isOpen={openBatch} onClose={() => setOpenBatch(false)} title="Receive Stock Batch">
        <form onSubmit={handleAddBatch} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Inventory Item</label>
            <select value={batchForm.inventoryItemId} onChange={(e) => setBatchForm((p) => ({ ...p, inventoryItemId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {items.map((i) => <option key={i.id} value={i.id}>{i.itemCode} — {i.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Batch #" value={batchForm.batchNumber} onChange={(e) => setBatchForm((p) => ({ ...p, batchNumber: e.target.value }))} required />
            <Input label="Qty" type="number" value={batchForm.receivedQty} onChange={(e) => setBatchForm((p) => ({ ...p, receivedQty: e.target.value }))} required />
            <Input label="Expiry" type="date" value={batchForm.expiryDate} onChange={(e) => setBatchForm((p) => ({ ...p, expiryDate: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenBatch(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Batch</Button>
          </div>
        </form>
      </Modal>

      {/* Stock Transaction Modal */}
      <Modal isOpen={openTxn} onClose={() => setOpenTxn(false)} title="Stock Issue, Transfer & Disposal">
        <form onSubmit={handleStockTxn} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Inventory Item</label>
            <select value={txnForm.inventoryItemId} onChange={(e) => setTxnForm((p) => ({ ...p, inventoryItemId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {items.map((i) => <option key={i.id} value={i.id}>{i.name} (Avail: {i.stockQty})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Transaction Type</label>
              <select value={txnForm.movementType} onChange={(e) => setTxnForm((p) => ({ ...p, movementType: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['OUT', 'TRANSFER', 'CONSUMPTION', 'IN', 'ADJUSTMENT', 'RETURN', 'DAMAGED', 'DISPOSAL'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <Input label="Quantity" type="number" value={txnForm.quantity} onChange={(e) => setTxnForm((p) => ({ ...p, quantity: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="From Dept / Location" value={txnForm.fromLocation} onChange={(e) => setTxnForm((p) => ({ ...p, fromLocation: e.target.value }))} />
            <Input label="To Dept (e.g. OT, EMERGENCY)" value={txnForm.departmentCode} onChange={(e) => setTxnForm((p) => ({ ...p, departmentCode: e.target.value, toLocation: e.target.value }))} />
          </div>
          <Input label="Authorized Reason (Required for Audit)" value={txnForm.reason} onChange={(e) => setTxnForm((p) => ({ ...p, reason: e.target.value }))} placeholder="Issued to Modular OT-1 for scheduled surgery" required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenTxn(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Commit Stock Transaction</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
