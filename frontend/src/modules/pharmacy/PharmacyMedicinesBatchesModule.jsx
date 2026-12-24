import { useCallback, useEffect, useState } from 'react';
import { History, Layers, PackagePlus, Pill, Plus, Search, ShieldOff } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly } from '../../utilities/formatters';

export function PharmacyMedicinesCategoriesModule({ defaultSection = 'medicines' }) {
  const { addToast } = useToast();
  const [medicines, setMedicines] = useState([]);
  const [categories, setCategories] = useState([]);
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [saving, setSaving] = useState(false);

  const [openAddMed, setOpenAddMed] = useState(false);
  const [editMed, setEditMed] = useState(null);
  const [historyData, setHistoryData] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [medForm, setMedForm] = useState({
    sku: '',
    genericName: '',
    brandName: '',
    category: 'Tablets',
    manufacturer: '',
    dosageForm: 'Tablet',
    strength: '500mg',
    unit: 'Strip of 10',
    purchasePrice: 10,
    unitPrice: 15,
    taxPct: 5,
    reorderLevel: 30,
    storageInstructions: 'Store below 25°C',
    prescriptionRequired: true,
    description: '',
    batchNumber: '',
    expiryDate: '2027-12-31',
    quantity: 100,
  });

  const loadAll = useCallback(async () => {
    try {
      const [medList, catList] = await Promise.all([
        erpService.listPharmacyMedicines({ q, category: catFilter }),
        erpService.listMedicineCategories(),
      ]);
      setMedicines(medList || []);
      setCategories(catList || []);
    } catch (err) {
      addToast(err.message || 'Unable to load medicine catalogue.', 'error');
    }
  }, [q, catFilter, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddMed = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.addMedicine(medForm);
      addToast('Medicine added to catalogue.', 'success');
      setOpenAddMed(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to add medicine.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditMed = async (e) => {
    e.preventDefault();
    if (!editMed) return;
    setSaving(true);
    try {
      await erpService.updateMedicine(editMed.id, {
        brandName: editMed.brandName,
        genericName: editMed.genericName,
        category: editMed.category,
        manufacturer: editMed.manufacturer,
        unitPrice: Number(editMed.unitPrice),
        purchasePrice: Number(editMed.purchasePrice),
        reorderLevel: Number(editMed.reorderLevel),
        taxPct: Number(editMed.taxPct),
        storageInstructions: editMed.storageInstructions,
        isActive: editMed.isActive,
      });
      addToast('Medicine updated.', 'success');
      setEditMed(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddCat = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createMedicineCategory({ name: catName, description: catDesc });
      addToast('Medicine category created.', 'success');
      setCatName('');
      setCatDesc('');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Category creation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openHistory = async (id) => {
    try {
      setHistoryData(await erpService.getMedicineHistory(id));
    } catch (err) {
      addToast(err.message || 'Unable to load medicine history.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {defaultSection === 'categories' && (
        <Card title="Medicine Categories Management">
          <form onSubmit={handleAddCat} className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <Input label="Category Name" required value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="Cardiac / Antidiabetic" />
            <Input label="Description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} placeholder="Oral & parenteral cardiac medications" />
            <div className="flex items-end">
              <Button type="submit" loading={saving} icon={Plus} className="w-full">Add Category</Button>
            </div>
          </form>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 text-xs">
            {categories.map((c) => (
              <div key={c.id} className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span>{c.name}</span>
                  <Badge tone="teal">{c.medicineCount} meds</Badge>
                </div>
                <p className="mt-1 text-[11px] text-ink-muted">{c.description || c.code}</p>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card
        title={`Medicine Catalogue (${medicines.length})`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search SKU, generic, brand..." className="h-9 w-48 rounded-lg border border-surface-border bg-white pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            </div>
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)} className="h-9 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Categories</option>
              {categories.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
            </select>
            <Button size="sm" icon={Pill} onClick={() => setOpenAddMed(true)}>Add Medicine</Button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">SKU</th>
                <th className="py-2 pr-3">Brand / Generic</th>
                <th className="py-2 pr-3">Category / Form</th>
                <th className="py-2 pr-3">Manufacturer</th>
                <th className="py-2 pr-3">Buy / Sell (Tax)</th>
                <th className="py-2 pr-3">Sellable Stock</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {medicines.map((med) => (
                <tr key={med.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold">{med.sku}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-bold">{med.brandName} ({med.strength})</div>
                    <div className="text-[11px] text-ink-muted">{med.genericName}</div>
                  </td>
                  <td className="py-2.5 pr-3">{med.category} · {med.dosageForm}</td>
                  <td className="py-2.5 pr-3">{med.manufacturer}</td>
                  <td className="py-2.5 pr-3">{formatCurrency(med.purchasePrice)} / <strong>{formatCurrency(med.unitPrice)}</strong> ({med.taxPct}%)</td>
                  <td className="py-2.5 pr-3 font-bold">{med.sellableQty} {med.unit}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={med.stockStatus === 'AVAILABLE' ? 'teal' : med.stockStatus === 'LOW_STOCK' ? 'amber' : 'rose'}>
                      {med.isActive ? med.stockStatus : 'INACTIVE'}
                    </Badge>
                  </td>
                  <td className="py-2.5">
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" onClick={() => setEditMed({ ...med })}>Edit</Button>
                      <Button size="sm" variant="ghost" icon={History} onClick={() => openHistory(med.id)}>History</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={openAddMed} onClose={() => setOpenAddMed(false)} title="Add Medicine & Initial Batch">
        <form onSubmit={handleAddMed} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-2">
            <Input label="Medicine SKU / Code" required value={medForm.sku} onChange={(e) => setMedForm({ ...medForm, sku: e.target.value })} placeholder="MED-PARA-650" />
            <Input label="Brand Name" required value={medForm.brandName} onChange={(e) => setMedForm({ ...medForm, brandName: e.target.value })} placeholder="Dolo 650" />
            <Input label="Generic Name" required value={medForm.genericName} onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })} placeholder="Paracetamol" />
            <Input label="Manufacturer" value={medForm.manufacturer} onChange={(e) => setMedForm({ ...medForm, manufacturer: e.target.value })} placeholder="Micro Labs" />
            <div>
              <label className="mb-1 block font-medium">Category</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={medForm.category} onChange={(e) => setMedForm({ ...medForm, category: e.target.value })}>
                {(categories.length ? categories : [{ name: 'Tablets' }, { name: 'Antibiotics' }, { name: 'Pain relief' }, { name: 'Injections' }]).map((c) => (
                  <option key={c.name} value={c.name}>{c.name}</option>
                ))}
              </select>
            </div>
            <Input label="Dosage Form & Strength" value={medForm.strength} onChange={(e) => setMedForm({ ...medForm, strength: e.target.value })} />
            <Input label="Purchase Price" type="number" step="0.01" value={medForm.purchasePrice} onChange={(e) => setMedForm({ ...medForm, purchasePrice: e.target.value })} />
            <Input label="Selling Price" type="number" step="0.01" required value={medForm.unitPrice} onChange={(e) => setMedForm({ ...medForm, unitPrice: e.target.value })} />
            <Input label="Tax %" type="number" value={medForm.taxPct} onChange={(e) => setMedForm({ ...medForm, taxPct: e.target.value })} />
            <Input label="Minimum Stock Level" type="number" value={medForm.reorderLevel} onChange={(e) => setMedForm({ ...medForm, reorderLevel: e.target.value })} />
          </div>
          <Input label="Storage Instructions" value={medForm.storageInstructions} onChange={(e) => setMedForm({ ...medForm, storageInstructions: e.target.value })} />
          <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-section p-2.5 dark:bg-slate-800">
            <Input label="Initial Batch #" value={medForm.batchNumber} onChange={(e) => setMedForm({ ...medForm, batchNumber: e.target.value })} placeholder="B2027-01" />
            <Input label="Expiry Date" type="date" value={medForm.expiryDate} onChange={(e) => setMedForm({ ...medForm, expiryDate: e.target.value })} />
            <Input label="Qty" type="number" value={medForm.quantity} onChange={(e) => setMedForm({ ...medForm, quantity: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenAddMed(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Medicine</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editMed)} onClose={() => setEditMed(null)} title="Edit Medicine & Status">
        {editMed && (
          <form onSubmit={handleEditMed} className="space-y-3 text-xs">
            <Input label="Brand Name" required value={editMed.brandName} onChange={(e) => setEditMed({ ...editMed, brandName: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <Input label="Purchase Price" type="number" step="0.01" value={editMed.purchasePrice} onChange={(e) => setEditMed({ ...editMed, purchasePrice: e.target.value })} />
              <Input label="Selling Price" type="number" step="0.01" value={editMed.unitPrice} onChange={(e) => setEditMed({ ...editMed, unitPrice: e.target.value })} />
              <Input label="Reorder Level" type="number" value={editMed.reorderLevel} onChange={(e) => setEditMed({ ...editMed, reorderLevel: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={editMed.isActive} onChange={(e) => setEditMed({ ...editMed, isActive: e.target.checked })} />
              Active in Pharmacy Dispensing Catalogue
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditMed(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(historyData)} onClose={() => setHistoryData(null)} title="Medicine Batch & Audit History">
        {historyData && (
          <div className="space-y-3 text-xs">
            <p className="font-bold">{historyData.medicine?.brandName} ({historyData.medicine?.sku})</p>
            {(historyData.medicine?.batches || []).map((b) => (
              <div key={b.id} className="rounded-lg border border-surface-border p-2.5 dark:border-slate-800">
                <p className="font-mono font-bold">{b.batchNumber} · Qty: {b.quantity} · Exp: {formatDateOnly(b.expiryDate)}</p>
                <p className="text-[11px] text-ink-muted">Dispenses logged: {b.dispenses?.length || 0}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function PharmacyBatchesModule() {
  const { addToast } = useToast();
  const [batches, setBatches] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('');
  const [openAdd, setOpenAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    medicineId: '',
    supplierId: '',
    batchNumber: '',
    manufacturer: '',
    mfgDate: '2026-01-01',
    expiryDate: '2027-12-31',
    quantity: 100,
    purchasePrice: 10,
    sellingPrice: 15,
  });

  const loadAll = useCallback(async () => {
    try {
      const [bList, mList, sList] = await Promise.all([
        erpService.listPharmacyBatches({ q, status: filter }),
        erpService.listPharmacyMedicines(),
        erpService.listPharmacySuppliers(),
      ]);
      setBatches(bList || []);
      setMedicines(mList || []);
      setSuppliers(sList || []);
      setForm((prev) => ({
        ...prev,
        medicineId: prev.medicineId || mList?.[0]?.id || '',
        supplierId: prev.supplierId || sList?.[0]?.id || '',
      }));
    } catch (err) {
      addToast(err.message || 'Unable to load batches.', 'error');
    }
  }, [q, filter, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateBatch = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createPharmacyBatch({
        ...form,
        supplierId: form.supplierId || null,
        quantity: Number(form.quantity),
        purchasePrice: Number(form.purchasePrice),
        sellingPrice: Number(form.sellingPrice),
      });
      addToast('Medicine batch added cleanly.', 'success');
      setOpenAdd(false);
      setForm({ ...form, batchNumber: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to add batch.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBatchStatus = async (batchId, nextStatus) => {
    try {
      await erpService.updatePharmacyBatch(batchId, { status: nextStatus });
      addToast(`Batch marked ${nextStatus}.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to update batch status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <Card
        title={`Batch-Wise Inventory & Expiry Control (${batches.length})`}
        subtitle="FEFO Dispensing automatically ignores EXPIRED, QUARANTINED, and RECALLED lots."
        action={
          <div className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search batch # or medicine..." className="h-9 w-48 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            <select value={filter} onChange={(e) => setFilter(e.target.value)} className="h-9 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Batches</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="EXPIRING_SOON">EXPIRING_SOON</option>
              <option value="EXPIRED">EXPIRED</option>
              <option value="QUARANTINED">QUARANTINED</option>
              <option value="RECALLED">RECALLED</option>
            </select>
            <Button size="sm" icon={PackagePlus} onClick={() => setOpenAdd(true)}>Add Batch</Button>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Batch #</th>
                <th className="py-2 pr-3">Medicine</th>
                <th className="py-2 pr-3">Supplier / Mfg</th>
                <th className="py-2 pr-3">Expiry Date</th>
                <th className="py-2 pr-3">Available Qty</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Safety Controls</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 pr-3 font-mono font-bold"><Layers className="mr-1 inline h-3.5 w-3.5 text-brand" />{b.batchNumber}</td>
                  <td className="py-2.5 pr-3">{b.brandName} ({b.sku})</td>
                  <td className="py-2.5 pr-3">{b.supplier?.name || b.manufacturer}</td>
                  <td className="py-2.5 pr-3">{formatDateOnly(b.expiryDate)}</td>
                  <td className="py-2.5 pr-3 font-bold">{b.quantity}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={b.status === 'ACTIVE' ? 'teal' : 'rose'}>{b.status}</Badge>
                  </td>
                  <td className="py-2.5">
                    {!b.isExpired && b.status === 'ACTIVE' && (
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => handleBatchStatus(b.id, 'QUARANTINED')}>Quarantine</Button>
                        <Button size="sm" variant="danger" icon={ShieldOff} onClick={() => handleBatchStatus(b.id, 'RECALLED')}>Recall</Button>
                      </div>
                    )}
                    {!b.isExpired && ['QUARANTINED', 'RECALLED'].includes(b.status) && (
                      <Button size="sm" onClick={() => handleBatchStatus(b.id, 'ACTIVE')}>Release Hold</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal isOpen={openAdd} onClose={() => setOpenAdd(false)} title="Add Medicine Batch">
        <form onSubmit={handleCreateBatch} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Medicine</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={form.medicineId} onChange={(e) => setForm({ ...form, medicineId: e.target.value })}>
              {medicines.map((m) => <option key={m.id} value={m.id}>{m.sku} — {m.brandName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Supplier</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={form.supplierId} onChange={(e) => setForm({ ...form, supplierId: e.target.value })}>
              <option value="">Direct Purchase / Unassigned</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.code})</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Input label="Batch Number" required value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} placeholder="B2027-99" />
            <Input label="Received Quantity" type="number" required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <Input label="Mfg Date" type="date" value={form.mfgDate} onChange={(e) => setForm({ ...form, mfgDate: e.target.value })} />
            <Input label="Expiry Date" type="date" required value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenAdd(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Batch</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
