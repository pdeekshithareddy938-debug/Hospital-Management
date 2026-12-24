import { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  PackageCheck,
  Plus,
  Printer,
  Truck,
  XCircle,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateTime } from '../../utilities/formatters';

export function SuppliersFullModule() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openModal, setOpenModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [profile, setProfile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    contactName: '',
    phone: '',
    email: '',
    address: '',
    category: 'Medical & Surgical Supplies',
    taxRegNo: '',
    paymentTerms: 'Net 30',
    bankReference: '',
    notes: '',
  });

  const canManage = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'INVENTORY_MANAGER', 'PHARMACIST'].includes(user?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setSuppliers((await erpService.listSuppliersFull()) || []);
    } catch (err) {
      addToast(err.message || 'Unable to load suppliers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await erpService.updateSupplierFull(editing.id, form);
        addToast('Supplier profile updated.', 'success');
      } else {
        await erpService.createSupplierFull(form);
        addToast(`Supplier ${form.name} added.`, 'success');
      }
      setOpenModal(false);
      load();
    } catch (err) {
      addToast(err.message || 'Unable to save supplier.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openSupplierProfile = async (id) => {
    try {
      setProfile(await erpService.getSupplierProfile(id));
    } catch (err) {
      addToast(err.message || 'Unable to load supplier profile.', 'error');
    }
  };

  return (
    <Card
      title={`Hospital Suppliers & Vendors (${suppliers.length})`}
      subtitle="Verified medical, surgical, diagnostic, and equipment vendors with payables & delivery history"
      action={
        canManage && (
          <Button
            size="sm"
            icon={Plus}
            onClick={() => {
              setEditing(null);
              setForm({ code: '', name: '', contactName: '', phone: '', email: '', address: '', category: 'Medical & Surgical Supplies', taxRegNo: '', paymentTerms: 'Net 30', bankReference: '', notes: '' });
              setOpenModal(true);
            }}
          >
            Add Supplier
          </Button>
        )
      }
    >
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
              <th className="py-2 pr-3">Code</th>
              <th className="py-2 pr-3">Company</th>
              <th className="py-2 pr-3">Category / Terms</th>
              <th className="py-2 pr-3">Contact</th>
              <th className="py-2 pr-3">Purchased</th>
              <th className="py-2 pr-3">Outstanding</th>
              <th className="py-2 pr-3">Status</th>
              <th className="py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-surface-border dark:divide-slate-800">
            {loading ? (
              <tr><td colSpan={8} className="py-6 text-center text-ink-muted">Loading suppliers...</td></tr>
            ) : (
              suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-brand">{s.code}</td>
                  <td className="py-2.5 pr-3 font-semibold">{s.name}</td>
                  <td className="py-2.5 pr-3">{s.category || '-'} · {s.paymentTerms || 'Net 30'}</td>
                  <td className="py-2.5 pr-3">{s.contactName || '-'} · {s.phone || s.email || '-'}</td>
                  <td className="py-2.5 pr-3">{formatCurrency(s.totalPurchased || 0)}</td>
                  <td className="py-2.5 pr-3 font-semibold text-rose-600">{formatCurrency(s.outstandingBalance || 0)}</td>
                  <td className="py-2.5 pr-3"><Badge tone={s.isActive ? 'teal' : 'neutral'}>{s.isActive ? 'Active' : 'Inactive'}</Badge></td>
                  <td className="py-2.5 text-right space-x-1">
                    <Button size="sm" variant="outline" onClick={() => openSupplierProfile(s.id)}>Profile</Button>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setEditing(s);
                          setForm({ ...s });
                          setOpenModal(true);
                        }}
                      >
                        Edit
                      </Button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={openModal} onClose={() => setOpenModal(false)} title={editing ? `Edit Supplier (${editing.code})` : 'Register New Supplier'}>
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Supplier Code" value={form.code} disabled={Boolean(editing)} onChange={(e) => setForm((p) => ({ ...p, code: e.target.value }))} placeholder="SUP-SURG-02" required />
            <Input label="Company Name" value={form.name} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Contact Person" value={form.contactName} onChange={(e) => setForm((p) => ({ ...p, contactName: e.target.value }))} />
            <Input label="Phone" value={form.phone} onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Email" type="email" value={form.email} onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))} />
            <Input label="Category" value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="GST / Tax ID" value={form.taxRegNo} onChange={(e) => setForm((p) => ({ ...p, taxRegNo: e.target.value }))} />
            <Input label="Payment Terms" value={form.paymentTerms} onChange={(e) => setForm((p) => ({ ...p, paymentTerms: e.target.value }))} />
          </div>
          <Input label="Bank Payment Reference (Masked / Non-Secret)" value={form.bankReference} onChange={(e) => setForm((p) => ({ ...p, bankReference: e.target.value }))} placeholder="HDFC NEFT Ref / Escrow Alias" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={Building2}>Save Supplier</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(profile)} onClose={() => setProfile(null)} title={`Supplier Profile · ${profile?.name || ''}`}>
        {profile && (
          <div className="space-y-3 text-xs">
            <p>Code: <strong className="font-mono">{profile.code}</strong> · GST: <strong>{profile.taxRegNo || 'N/A'}</strong> · Terms: <strong>{profile.paymentTerms}</strong></p>
            <p>Address: {profile.address || 'Not recorded'} · Contact: {profile.contactName} ({profile.phone})</p>
            <div className="border-t border-surface-border pt-2 dark:border-slate-800">
              <p className="font-bold mb-1">Recent Purchase Orders ({profile.purchaseOrders?.length || 0})</p>
              {(profile.purchaseOrders || []).slice(0, 5).map((po) => (
                <p key={po.id} className="text-[11px] text-ink-muted">{po.poNumber} — {formatCurrency(po.totalValue)} ({po.status})</p>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </Card>
  );
}

export function ProcurementGrnModule() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [prs, setPrs] = useState([]);
  const [pos, setPos] = useState([]);
  const [grns, setGrns] = useState([]);
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [saving, setSaving] = useState(false);

  const [openPr, setOpenPr] = useState(false);
  const [prForm, setPrForm] = useState({ departmentCode: 'OT', supplierId: '', inventoryItemId: '', itemName: '', quantity: 30, unitCost: 250, priority: 'URGENT', reason: '' });
  const [rejectPr, setRejectPr] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [openPo, setOpenPo] = useState(false);
  const [poForm, setPoForm] = useState({ purchaseRequestId: '', supplierId: '', itemsSummary: '', quantity: 30, unitPrice: 250, taxPct: 12, deliveryNotes: '' });
  const [grnTarget, setGrnTarget] = useState(null);
  const [grnForm, setGrnForm] = useState({ inventoryItemId: '', itemName: '', batchNumber: '', acceptedQty: 30, damagedQty: 0, missingQty: 0, unitCost: 250, expiryDate: '' });

  const canApprove = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'BRANCH_ADMIN', 'INVENTORY_MANAGER'].includes(user?.role);

  const loadAll = useCallback(async () => {
    try {
      const [rList, oList, gList, iList, sList] = await Promise.all([
        erpService.listPurchaseRequests(),
        erpService.listPurchaseOrdersFull(),
        erpService.listGoodsReceipts(),
        erpService.listInventoryItems(),
        erpService.listSuppliersFull(),
      ]);
      setPrs(rList || []);
      setPos(oList || []);
      setGrns(gList || []);
      setItems(iList || []);
      setSuppliers(sList || []);
      if (iList?.[0]) {
        setPrForm((p) => ({ ...p, inventoryItemId: p.inventoryItemId || iList[0].id, itemName: p.itemName || iList[0].name, unitCost: iList[0].unitCost }));
        setGrnForm((g) => ({ ...g, inventoryItemId: g.inventoryItemId || iList[0].id, itemName: g.itemName || iList[0].name, unitCost: iList[0].unitCost }));
      }
      if (sList?.[0]) {
        setPrForm((p) => ({ ...p, supplierId: p.supplierId || sList[0].id }));
        setPoForm((p) => ({ ...p, supplierId: p.supplierId || sList[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load procurement data.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreatePr = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const chosen = items.find((i) => i.id === prForm.inventoryItemId);
      await erpService.createPurchaseRequest({
        departmentCode: prForm.departmentCode,
        supplierId: prForm.supplierId || null,
        priority: prForm.priority,
        reason: prForm.reason,
        items: [{ inventoryItemId: prForm.inventoryItemId || null, itemCode: chosen?.itemCode, itemName: prForm.itemName || chosen?.name, quantity: Number(prForm.quantity), unitCost: Number(prForm.unitCost) }],
      });
      addToast('Department purchase request submitted.', 'success');
      setOpenPr(false);
      setPrForm((p) => ({ ...p, reason: '' }));
      loadAll();
    } catch (err) {
      addToast(err.message || 'PR creation failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handlePrDecision = async (prId, action, notes = '') => {
    try {
      await erpService.decidePurchaseRequest(prId, { action, rejectionReason: notes });
      addToast(`Purchase Request ${action.toLowerCase()} completed.`, 'success');
      setRejectPr(null);
      setRejectReason('');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Decision blocked by policy.', 'error');
    }
  };

  const handleCreatePo = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createPurchaseOrderFull({
        purchaseRequestId: poForm.purchaseRequestId || null,
        supplierId: poForm.supplierId || null,
        itemsSummary: poForm.itemsSummary,
        taxPct: Number(poForm.taxPct),
        items: [{ itemName: poForm.itemsSummary, quantity: Number(poForm.quantity), unitPrice: Number(poForm.unitPrice) }],
        deliveryNotes: poForm.deliveryNotes,
      });
      addToast('Purchase Order generated.', 'success');
      setOpenPo(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Unable to generate PO.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordGrn = async (e) => {
    e.preventDefault();
    if (!grnTarget) return;
    setSaving(true);
    try {
      const chosen = items.find((i) => i.id === grnForm.inventoryItemId);
      const res = await erpService.createGoodsReceipt({
        purchaseOrderId: grnTarget.id,
        items: [
          {
            inventoryItemId: grnForm.inventoryItemId || null,
            itemName: grnForm.itemName || chosen?.name || grnTarget.itemsSummary,
            batchNumber: grnForm.batchNumber,
            acceptedQty: Number(grnForm.acceptedQty),
            damagedQty: Number(grnForm.damagedQty || 0),
            missingQty: Number(grnForm.missingQty || 0),
            unitCost: Number(grnForm.unitCost),
            expiryDate: grnForm.expiryDate || null,
          },
        ],
      });
      addToast(res?.message || 'GRN recorded & inventory updated.', 'success');
      setGrnTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'GRN entry failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card
        title={`Department Purchase Requests (${prs.length})`}
        subtitle="Dual-control procurement workflow: department requisition → independent manager approval → Purchase Order"
        action={<Button size="sm" icon={Plus} onClick={() => setOpenPr(true)}>New Purchase Request</Button>}
      >
        <div className="space-y-2.5 text-xs">
          {prs.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
              <div>
                <p className="font-bold">
                  <span className="font-mono text-brand">{r.requestNo}</span> · {r.departmentCode} · Est. {formatCurrency(r.totalEstimate)}
                </p>
                <p className="text-ink-muted">
                  By {r.requestedByName} · {r.reason} {r.rejectionReason ? `· Rejected: ${r.rejectionReason}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={r.status === 'APPROVED' || r.status === 'COMPLETED' ? 'teal' : r.status === 'REJECTED' ? 'rose' : 'amber'}>{r.status}</Badge>
                {canApprove && ['SUBMITTED', 'UNDER_REVIEW'].includes(r.status) && r.requestedById !== user?.id && (
                  <>
                    <Button size="sm" variant="primary" icon={CheckCircle2} onClick={() => handlePrDecision(r.id, 'APPROVE')}>Approve</Button>
                    <Button size="sm" variant="danger" icon={XCircle} onClick={() => setRejectPr(r)}>Reject</Button>
                  </>
                )}
                {r.status === 'APPROVED' && !r.purchaseOrder && (
                  <Button
                    size="sm"
                    variant="navy"
                    icon={FileText}
                    onClick={() => {
                      const firstItem = Array.isArray(r.itemsJson) ? r.itemsJson[0] : null;
                      setPoForm({
                        purchaseRequestId: r.id,
                        supplierId: r.supplierId || suppliers[0]?.id || '',
                        itemsSummary: firstItem?.itemName || r.reason,
                        quantity: firstItem?.quantity || 20,
                        unitPrice: firstItem?.unitCost || 100,
                        taxPct: 12,
                        deliveryNotes: `From ${r.requestNo} (${r.departmentCode})`,
                      });
                      setOpenPo(true);
                    }}
                  >
                    Convert to PO
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title={`Purchase Orders & Goods Receipts (GRN: ${grns.length})`}
        action={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print PO</Button>
            <Button size="sm" icon={Truck} onClick={() => setOpenPo(true)}>Direct PO</Button>
          </div>
        }
      >
        <div className="space-y-2.5 text-xs">
          {pos.map((po) => (
            <div key={po.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
              <div>
                <p className="font-bold">
                  <span className="font-mono text-brand">{po.poNumber}</span> · {po.vendorName} · {formatCurrency(po.totalValue)}
                </p>
                <p className="text-ink-muted">{po.itemsSummary} · {formatDateTime(po.createdAt)}</p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone={po.status === 'RECEIVED' ? 'teal' : po.status === 'CANCELLED' ? 'rose' : 'brand'}>{po.status}</Badge>
                {!['RECEIVED', 'CANCELLED', 'CLOSED'].includes(po.status) && (
                  <Button
                    size="sm"
                    variant="outline"
                    icon={PackageCheck}
                    onClick={() => {
                      setGrnTarget(po);
                      setGrnForm((g) => ({ ...g, batchNumber: `GRN-${String(Date.now()).slice(-4)}`, acceptedQty: 20, damagedQty: 0, missingQty: 0 }));
                    }}
                  >
                    Record GRN
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Modals */}
      <Modal isOpen={openPr} onClose={() => setOpenPr(false)} title="Submit Department Purchase Request">
        <form onSubmit={handleCreatePr} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Requesting Department</label>
              <select value={prForm.departmentCode} onChange={(e) => setPrForm((p) => ({ ...p, departmentCode: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['OT', 'EMERGENCY', 'PHARMACY', 'LABORATORY', 'RADIOLOGY', 'ICU', 'GENERAL_WARDS', 'CENTRAL_STORE'].map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <select value={prForm.priority} onChange={(e) => setPrForm((p) => ({ ...p, priority: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="STAT">STAT Emergency</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Catalog Item</label>
            <select
              value={prForm.inventoryItemId}
              onChange={(e) => {
                const it = items.find((x) => x.id === e.target.value);
                setPrForm((p) => ({ ...p, inventoryItemId: e.target.value, itemName: it?.name || '', unitCost: it?.unitCost || 100 }));
              }}
              className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              {items.map((i) => <option key={i.id} value={i.id}>{i.itemCode} — {i.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Requested Qty" type="number" value={prForm.quantity} onChange={(e) => setPrForm((p) => ({ ...p, quantity: e.target.value }))} required />
            <Input label="Est. Unit Cost (INR)" type="number" value={prForm.unitCost} onChange={(e) => setPrForm((p) => ({ ...p, unitCost: e.target.value }))} required />
          </div>
          <Input label="Clinical / Operational Justification" value={prForm.reason} onChange={(e) => setPrForm((p) => ({ ...p, reason: e.target.value }))} required />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenPr(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={ClipboardCheck}>Submit Request</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(rejectPr)} onClose={() => setRejectPr(null)} title={`Reject ${rejectPr?.requestNo || ''}`}>
        <div className="space-y-3">
          <Input label="Rejection Reason (Required)" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setRejectPr(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => handlePrDecision(rejectPr.id, 'REJECT', rejectReason)}>Confirm Rejection</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={openPo} onClose={() => setOpenPo(false)} title="Generate Purchase Order">
        <form onSubmit={handleCreatePo} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Supplier</label>
            <select value={poForm.supplierId} onChange={(e) => setPoForm((p) => ({ ...p, supplierId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.code} — {s.name}</option>)}
            </select>
          </div>
          <Input label="Items Summary" value={poForm.itemsSummary} onChange={(e) => setPoForm((p) => ({ ...p, itemsSummary: e.target.value }))} required />
          <div className="grid grid-cols-3 gap-2">
            <Input label="Qty" type="number" value={poForm.quantity} onChange={(e) => setPoForm((p) => ({ ...p, quantity: e.target.value }))} required />
            <Input label="Unit Price" type="number" value={poForm.unitPrice} onChange={(e) => setPoForm((p) => ({ ...p, unitPrice: e.target.value }))} required />
            <Input label="Tax %" type="number" value={poForm.taxPct} onChange={(e) => setPoForm((p) => ({ ...p, taxPct: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenPo(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Create PO</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(grnTarget)} onClose={() => setGrnTarget(null)} title={`Record Goods Receipt (GRN) · ${grnTarget?.poNumber || ''}`}>
        <form onSubmit={handleRecordGrn} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Receiving Inventory Item</label>
            <select value={grnForm.inventoryItemId} onChange={(e) => setGrnForm((p) => ({ ...p, inventoryItemId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {items.map((i) => <option key={i.id} value={i.id}>{i.itemCode} — {i.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Batch #" value={grnForm.batchNumber} onChange={(e) => setGrnForm((p) => ({ ...p, batchNumber: e.target.value }))} required />
            <Input label="Expiry Date (Optional)" type="date" value={grnForm.expiryDate} onChange={(e) => setGrnForm((p) => ({ ...p, expiryDate: e.target.value }))} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Input label="Accepted Qty" type="number" value={grnForm.acceptedQty} onChange={(e) => setGrnForm((p) => ({ ...p, acceptedQty: e.target.value }))} required />
            <Input label="Damaged Qty" type="number" value={grnForm.damagedQty} onChange={(e) => setGrnForm((p) => ({ ...p, damagedQty: e.target.value }))} />
            <Input label="Missing Qty" type="number" value={grnForm.missingQty} onChange={(e) => setGrnForm((p) => ({ ...p, missingQty: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setGrnTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={PackageCheck}>Post GRN & Update Stock</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
