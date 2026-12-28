import { useEffect, useState } from 'react';
import { smartApi } from '../services/api';
import { useAuthStore } from '../store/useAuthStore';
import { openRazorpayCheckout } from '../services/razorpayCheckout';

export function LabRadiologyModule({ kind }: { kind: 'lab' | 'radiology' }) {
  const user = useAuthStore((s) => s.user);
  const syncTick = useAuthStore((s) => s.syncTick);
  const [catalog, setCatalog] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [newLab, setNewLab] = useState({ patientId: '', testId: '', priority: 'ROUTINE' });
  const [newRad, setNewRad] = useState({ patientId: '', modality: 'XRAY', studyName: 'Chest X-Ray' });
  const [resVal, setResVal] = useState<Record<string, string>>({});

  const load = () => {
    smartApi.listPatients().then((d) => {
      setPatients(d.patients || []);
      if (d.patients?.[0]) {
        setNewLab((p) => ({ ...p, patientId: p.patientId || d.patients[0].id }));
        setNewRad((p) => ({ ...p, patientId: p.patientId || d.patients[0].id }));
      }
    }).catch(() => {});
    if (kind === 'lab') {
      smartApi.listLabCatalog().then((d) => {
        setCatalog(d.tests || []);
        if (d.tests?.[0]) setNewLab((p) => ({ ...p, testId: p.testId || d.tests[0].id }));
      });
      smartApi.listLabOrders().then((d) => setOrders(d.orders || []));
    } else {
      smartApi.listRadOrders().then((d) => setOrders(d.orders || []));
    }
  };

  useEffect(() => {
    load();
  }, [kind, syncTick]);

  const handleOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = kind === 'lab' ? await smartApi.createLabOrder(newLab) : await smartApi.createRadOrder(newRad);
      setMsg(r?.order?.orderNo ? `Created ${r.order.orderNo} + Invoice.` : 'Order created.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const stepLab = async (orderId: string, status: string) => {
    try {
      await smartApi.progressLabOrder(orderId, { status, ...(resVal[orderId] ? { value: resVal[orderId] } : {}) });
      setMsg(`Lab updated to ${status}`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const stepRad = async (orderId: string, status: string) => {
    try {
      await smartApi.progressRadOrder(orderId, {
        status,
        ...(status === 'RELEASED' ? { findings: resVal[orderId] || 'Normal diagnostic imaging [DEMO]', impression: 'Cleared / Verified' } : {}),
      });
      setMsg(`Radiology updated to ${status}`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const canOrder = user?.role !== 'PATIENT';

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2 font-bold text-sky-900">{msg}</div>}

      {canOrder && (
        <div className="glass-card p-5">
          <h3 className="mb-3 text-sm font-extrabold">{kind === 'lab' ? 'Order Laboratory Test (Auto-Bills)' : 'Order Radiology Scan (Auto-Bills)'}</h3>
          <form onSubmit={handleOrder} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <select value={kind === 'lab' ? newLab.patientId : newRad.patientId} onChange={(e) => (kind === 'lab' ? setNewLab({ ...newLab, patientId: e.target.value }) : setNewRad({ ...newRad, patientId: e.target.value }))} className="h-9 rounded-xl border bg-white px-3">
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
            {kind === 'lab' ? (
              <select value={newLab.testId} onChange={(e) => setNewLab({ ...newLab, testId: e.target.value })} className="h-9 rounded-xl border bg-white px-3 sm:col-span-2">
                {catalog.map((t) => <option key={t.id} value={t.id}>{t.name} (₹{t.price})</option>)}
              </select>
            ) : (
              <>
                <select value={newRad.modality} onChange={(e) => setNewRad({ ...newRad, modality: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                  {['XRAY', 'CT', 'MRI', 'ULTRASOUND'].map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
                <input required placeholder="Study Name" value={newRad.studyName} onChange={(e) => setNewRad({ ...newRad, studyName: e.target.value })} className="h-9 rounded-xl border px-3" />
              </>
            )}
            <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white">Submit Order</button>
          </form>
        </div>
      )}

      <div className="glass-card p-5">
        <h3 className="mb-3 text-sm font-extrabold">{kind === 'lab' ? `Laboratory Queue & Results (${orders.length})` : `Radiology Worklist & Reports (${orders.length})`}</h3>
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.id} className="rounded-xl border border-slate-100 bg-white p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900">{o.orderNo} · {kind === 'lab' ? o.test?.name : `${o.modality}: ${o.studyName}`}</p>
                  <p className="text-[11px] text-slate-500">Patient: {o.patient?.firstName} {o.patient?.lastName} ({o.patient?.mrn}) · Ordered By: {o.orderedBy}</p>
                </div>
                <span className="rounded-full bg-cyan-50 px-2.5 py-0.5 font-bold text-cyan-800">{o.status}</span>
              </div>

              {kind === 'lab' && o.result && (
                <p className="mt-2 font-semibold text-emerald-700">Result: {o.result.value} {o.result.unit} (Ref: {o.test?.referenceRange})</p>
              )}
              {kind === 'radiology' && o.report && (
                <p className="mt-2 font-semibold text-emerald-700">Findings: {o.report.findings} · Impression: {o.report.impression}</p>
              )}

              {canOrder && o.status !== 'RELEASED' && (
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <input placeholder={kind === 'lab' ? 'Enter result value...' : 'Enter findings...'} value={resVal[o.id] || ''} onChange={(e) => setResVal({ ...resVal, [o.id]: e.target.value })} className="h-8 rounded-lg border px-2.5" />
                  {kind === 'lab' ? (
                    <>
                      <button type="button" onClick={() => stepLab(o.id, 'SAMPLE_COLLECTED')} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold">Collect Sample</button>
                      <button type="button" onClick={() => stepLab(o.id, 'VERIFIED')} className="rounded-lg bg-amber-500 px-2.5 py-1 font-bold text-white">Save & Verify</button>
                      <button type="button" onClick={() => stepLab(o.id, 'RELEASED')} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Release Report</button>
                    </>
                  ) : (
                    <>
                      <button type="button" onClick={() => stepRad(o.id, 'IMAGING')} className="rounded-lg bg-slate-200 px-2.5 py-1 font-bold">Start Scan</button>
                      <button type="button" onClick={() => stepRad(o.id, 'RELEASED')} className="rounded-lg bg-emerald-600 px-2.5 py-1 font-bold text-white">Release Report</button>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PharmacyFinanceOpsModule({ mode }: { mode: 'pharmacy' | 'billing' | 'insurance' | 'ot' | 'inventory' }) {
  const user = useAuthStore((s) => s.user);
  const syncTick = useAuthStore((s) => s.syncTick);
  const [state, setState] = useState<any>({});
  const [patients, setPatients] = useState<any[]>([]);
  const [msg, setMsg] = useState('');
  const [invForm, setInvForm] = useState({ patientId: '', description: 'OPD Consultation', unitPrice: 800 });
  const [claimForm, setClaimForm] = useState({ patientId: '', providerId: '', claimedAmount: 15000 });
  const [otForm, setOtForm] = useState({
    otId: '',
    patientId: '',
    procedureName: '',
    surgeonName: 'Dr. Elena Vance',
    anaesthetist: 'Dr. Nair',
    scheduledStart: new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 16),
    checklistOk: true,
  });
  const [itemForm, setItemForm] = useState({ code: '', name: '', category: 'SURGICAL', stockQty: 25, reorderLevel: 10, unitCost: 250, supplierId: '' });
  const [poForm, setPoForm] = useState({ supplierId: '', itemsSummary: '', totalValue: 12000 });
  const [receiveQty, setReceiveQty] = useState<Record<string, number>>({});
  const [receiveItemId, setReceiveItemId] = useState('');

  const load = () => {
    smartApi.listPatients().then((d) => {
      setPatients(d.patients || []);
      if (d.patients?.[0]) {
        const pid = d.patients[0].id;
        setInvForm((f) => ({ ...f, patientId: f.patientId || pid }));
        setClaimForm((f) => ({ ...f, patientId: f.patientId || pid }));
        setOtForm((f) => ({ ...f, patientId: f.patientId || pid }));
      }
    }).catch(() => {});
    if (mode === 'pharmacy') smartApi.listPharmacy().then(setState).catch(() => {});
    if (mode === 'billing') smartApi.listInvoices().then(setState).catch(() => {});
    if (mode === 'insurance') {
      smartApi.listInsurance().then((d) => {
        setState(d);
        if (d.providers?.[0]) setClaimForm((f) => ({ ...f, providerId: f.providerId || d.providers[0].id }));
      }).catch(() => {});
    }
    if (mode === 'ot') {
      smartApi.listOt().then((d) => {
        setState(d);
        if (d.theatres?.[0]) setOtForm((f) => ({ ...f, otId: f.otId || d.theatres[0].id }));
      }).catch(() => {});
    }
    if (mode === 'inventory') {
      smartApi.listInventory().then((d) => {
        setState(d);
        if (d.suppliers?.[0]) {
          const sid = d.suppliers[0].id;
          setItemForm((f) => ({ ...f, supplierId: f.supplierId || sid }));
          setPoForm((f) => ({ ...f, supplierId: f.supplierId || sid }));
        }
        if (d.items?.[0]) setReceiveItemId((id) => id || d.items[0].id);
      }).catch(() => {});
    }
  };

  useEffect(() => {
    load();
  }, [mode, syncTick]);

  const handleDispense = async (rx: any) => {
    const item = rx.items?.[0];
    const med = (state.medicines || []).find((m: any) => m.id === item?.medicineId);
    const batch = med?.batches?.find((b: any) => new Date(b.expiryDate) > new Date() && b.quantity >= (item?.quantity || 1));
    if (!batch) return setMsg('No valid non-expired batch with sufficient stock!');
    try {
      await smartApi.dispenseMedicine({ prescriptionId: rx.id, medicineId: med.id, batchId: batch.id, quantity: item.quantity });
      setMsg(`Dispensed ${rx.rxNumber} from batch ${batch.batchNumber} & created billing invoice.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handlePayInvoice = async (inv: any) => {
    const bal = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
    try {
      if (state.razorpayEnabled) {
        const ord = await smartApi.createRazorpayOrder({ invoiceId: inv.id, amount: bal });
        const checkoutResult = await openRazorpayCheckout({
          order: ord.order,
          description: `Invoice ${inv.invoiceNo} (${inv.category})`,
          prefill: {
            name: `${inv.patient?.firstName || user?.firstName || ''} ${inv.patient?.lastName || user?.lastName || ''}`.trim(),
            email: user?.email,
          },
        });
        const verified = await smartApi.verifyRazorpayPayment({
          invoiceId: inv.id,
          amountInr: bal,
          ...checkoutResult,
        });
        setMsg(verified?.payment?.receiptNo ? `Verified Razorpay receipt ${verified.payment.receiptNo}.` : `Payment verified for ${inv.invoiceNo}.`);
      } else {
        await smartApi.recordPayment({ invoiceId: inv.id, amount: bal, method: 'UPI' });
        setMsg(`Recorded sandbox payment for ${inv.invoiceNo}.`);
      }
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleCreateInv = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.createInvoice({ patientId: invForm.patientId, category: 'OPD', items: [{ description: invForm.description, qty: 1, unitPrice: Number(invForm.unitPrice) }] });
      setMsg('Invoice created.');
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleSubmitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.createClaim({ ...claimForm, claimedAmount: Number(claimForm.claimedAmount) });
      setMsg(`Insurance claim ${res.claim.claimNo} submitted.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleClaimAction = async (claim: any, status: string) => {
    try {
      await smartApi.updateClaim(claim.id, { status, ...(status === 'APPROVED' ? { approvedAmount: Number(claim.claimedAmount) } : {}) });
      setMsg(`Claim ${claim.claimNo} marked ${status}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleScheduleOt = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.scheduleSurgery(otForm);
      setMsg('Surgery scheduled cleanly.');
      setOtForm({ ...otForm, procedureName: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleSurgeryAction = async (s: any, payload: { status: string; checklistOk?: boolean }) => {
    try {
      await smartApi.updateSurgery(s.id, payload);
      setMsg(`Surgery ${s.procedureName} updated to ${payload.status}.`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await smartApi.createInventoryItem({ ...itemForm, stockQty: Number(itemForm.stockQty), reorderLevel: Number(itemForm.reorderLevel), unitCost: Number(itemForm.unitCost) });
      setMsg(`Inventory item ${itemForm.code.toUpperCase()} added.`);
      setItemForm({ ...itemForm, code: '', name: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await smartApi.poAction({ ...poForm, totalValue: Number(poForm.totalValue) });
      setMsg(`Purchase Order ${res.po.poNumber} issued.`);
      setPoForm({ ...poForm, itemsSummary: '' });
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  const handleReceivePo = async (po: any) => {
    try {
      const qty = Number(receiveQty[po.id] || 20);
      const res = await smartApi.poAction({ action: 'RECEIVE', poId: po.id, inventoryItemId: receiveItemId || undefined, acceptedQty: qty });
      setMsg(`GRN ${res.grn.grnNumber} received (+${qty} stock).`);
      load();
    } catch (err: any) {
      setMsg(err.message);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      {msg && <div className="rounded-xl bg-sky-50 px-4 py-2 font-bold text-sky-900">{msg}</div>}

      {mode === 'pharmacy' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Incoming Doctor Prescriptions ({state.prescriptions?.length || 0})</h3>
            <div className="space-y-2.5">
              {(state.prescriptions || []).map((rx: any) => (
                <div key={rx.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                  <div>
                    <p className="font-bold">{rx.rxNumber} — {rx.patient?.firstName} {rx.patient?.lastName} ({rx.patient?.mrn})</p>
                    <p className="text-slate-500">{(rx.items || []).map((i: any) => `${i.medicine?.brandName} (${i.dosage}, qty ${i.quantity})`).join(', ')}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">{rx.status}</span>
                    {rx.status === 'PENDING' && user?.role !== 'PATIENT' && (
                      <button type="button" onClick={() => handleDispense(rx)} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white">Dispense Batch</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card overflow-x-auto p-5">
            <h3 className="mb-3 text-sm font-extrabold">Medicine Catalog & Batch Stock ({state.medicines?.length || 0})</h3>
            <table className="w-full text-left">
              <thead><tr className="border-b text-slate-500"><th className="py-2">SKU</th><th>Medicine</th><th>Category</th><th>Price</th><th>Stock Batches</th></tr></thead>
              <tbody>
                {(state.medicines || []).map((m: any) => (
                  <tr key={m.id} className="border-b border-slate-100">
                    <td className="py-2 font-mono">{m.sku}</td>
                    <td className="font-bold">{m.brandName} ({m.genericName})</td>
                    <td>{m.category}</td>
                    <td>₹{m.unitPrice}</td>
                    <td>{(m.batches || []).map((b: any) => `${b.batchNumber}: ${b.quantity}u`).join(' | ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {mode === 'billing' && (
        <>
          {user?.role !== 'PATIENT' && (
            <div className="glass-card p-5">
              <h3 className="mb-3 text-sm font-extrabold">Generate Patient Invoice</h3>
              <form onSubmit={handleCreateInv} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <select value={invForm.patientId} onChange={(e) => setInvForm({ ...invForm, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                  {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
                </select>
                <input required placeholder="Service Description" value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input required type="number" placeholder="Amount" value={invForm.unitPrice} onChange={(e) => setInvForm({ ...invForm, unitPrice: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
                <button type="submit" className="h-9 rounded-xl bg-sky-600 font-bold text-white">Generate Invoice</button>
              </form>
            </div>
          )}
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Invoices & Sandbox Payment Receipts ({state.invoices?.length || 0})</h3>
            <div className="space-y-2.5">
              {(state.invoices || []).map((inv: any) => {
                const bal = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
                return (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                    <div>
                      <p className="font-bold">{inv.invoiceNo} ({inv.category}) — {inv.patient?.firstName} {inv.patient?.lastName}</p>
                      <p className="text-slate-500">Total ₹{Number(inv.totalAmount)} · Paid ₹{Number(inv.paidAmount)} · Balance <strong>₹{bal}</strong></p>
                      {(inv.payments || []).length > 0 && <p className="text-[11px] text-emerald-700">Receipts: {inv.payments.map((p: any) => p.receiptNo).join(', ')}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-sky-50 px-2.5 py-0.5 font-bold text-sky-700">{inv.status}</span>
                      {bal > 0 && (
                        <button type="button" onClick={() => handlePayInvoice(inv)} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white">
                          {state.razorpayEnabled ? `Pay with Razorpay ₹${bal}` : `Pay ₹${bal}`}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}

      {mode === 'insurance' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Submit Insurance Pre-Authorization / Claim</h3>
            <form onSubmit={handleSubmitClaim} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <select value={claimForm.patientId} onChange={(e) => setClaimForm({ ...claimForm, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
              </select>
              <select value={claimForm.providerId} onChange={(e) => setClaimForm({ ...claimForm, providerId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {(state.providers || []).map((pr: any) => <option key={pr.id} value={pr.id}>{pr.name} ({pr.tpaCode})</option>)}
              </select>
              <input required type="number" placeholder="Claimed ₹" value={claimForm.claimedAmount} onChange={(e) => setClaimForm({ ...claimForm, claimedAmount: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
              <button type="submit" className="h-9 rounded-xl bg-purple-600 font-bold text-white">Submit Claim</button>
            </form>
          </div>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">TPA Providers ({state.providers?.length || 0}), Policies ({state.policies?.length || 0}) & Claims ({state.claims?.length || 0})</h3>
            <div className="space-y-2.5">
              {(state.claims || []).map((c: any) => (
                <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                  <div>
                    <p className="font-bold">{c.claimNo} — {c.patient?.firstName} {c.patient?.lastName}</p>
                    <p className="text-slate-500">{c.provider?.name} · Claimed ₹{Number(c.claimedAmount)}{c.approvedAmount ? ` · Approved ₹${Number(c.approvedAmount)}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-purple-50 px-2.5 py-1 font-bold text-purple-700">{c.status}</span>
                    {c.status === 'SUBMITTED' && (
                      <button type="button" onClick={() => handleClaimAction(c, 'APPROVED')} className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white">Approve</button>
                    )}
                    {c.status === 'APPROVED' && (
                      <button type="button" onClick={() => handleClaimAction(c, 'SETTLED')} className="rounded-lg bg-sky-600 px-3 py-1 font-bold text-white">Settle</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'ot' && (
        <>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Schedule Surgery & WHO Pre-Op Safety Checklist</h3>
            <form onSubmit={handleScheduleOt} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
              <select value={otForm.otId} onChange={(e) => setOtForm({ ...otForm, otId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {(state.theatres || []).map((t: any) => <option key={t.id} value={t.id}>{t.code} — {t.name}</option>)}
              </select>
              <select value={otForm.patientId} onChange={(e) => setOtForm({ ...otForm, patientId: e.target.value })} className="h-9 rounded-xl border bg-white px-3">
                {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
              </select>
              <input required placeholder="Procedure Name" value={otForm.procedureName} onChange={(e) => setOtForm({ ...otForm, procedureName: e.target.value })} className="h-9 rounded-xl border px-3" />
              <input required placeholder="Surgeon Name" value={otForm.surgeonName} onChange={(e) => setOtForm({ ...otForm, surgeonName: e.target.value })} className="h-9 rounded-xl border px-3" />
              <input required type="datetime-local" value={otForm.scheduledStart} onChange={(e) => setOtForm({ ...otForm, scheduledStart: e.target.value })} className="h-9 rounded-xl border px-3" />
              <button type="submit" className="h-9 rounded-xl bg-rose-600 font-bold text-white">Schedule OT</button>
              <label className="col-span-full flex items-center gap-2 text-slate-700">
                <input type="checkbox" checked={otForm.checklistOk} onChange={(e) => setOtForm({ ...otForm, checklistOk: e.target.checked })} />
                Pre-Op WHO Surgical Safety Checklist Verified
              </label>
            </form>
          </div>
          <div className="glass-card p-5">
            <h3 className="mb-3 text-sm font-extrabold">Operation Theatres ({state.theatres?.length || 0}) & Surgeries ({state.surgeries?.length || 0})</h3>
            <div className="space-y-2.5">
              {(state.surgeries || []).map((s: any) => (
                <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                  <div>
                    <p className="font-bold">{s.ot?.code}: {s.procedureName}</p>
                    <p className="text-slate-500">{s.patient?.firstName} {s.patient?.lastName} · {s.surgeonName} · WHO Checklist: {s.checklistOk ? 'PASS' : 'PENDING'}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-rose-50 px-2.5 py-1 font-bold text-rose-700">{s.status}</span>
                    {s.status === 'SCHEDULED' && (
                      <button type="button" onClick={() => handleSurgeryAction(s, { status: 'IN_PROGRESS', checklistOk: true })} className="rounded-lg bg-amber-600 px-3 py-1 font-bold text-white">Verify WHO & Start</button>
                    )}
                    {s.status === 'IN_PROGRESS' && (
                      <button type="button" onClick={() => handleSurgeryAction(s, { status: 'COMPLETED' })} className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white">Complete Surgery</button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      {mode === 'inventory' && (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="glass-card p-5">
              <h3 className="mb-3 text-sm font-extrabold">Add Inventory SKU</h3>
              <form onSubmit={handleCreateItem} className="grid grid-cols-2 gap-2.5">
                <input required placeholder="SKU Code (e.g. SYR-5ML)" value={itemForm.code} onChange={(e) => setItemForm({ ...itemForm, code: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input required placeholder="Item Name" value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input type="number" placeholder="Initial Stock" value={itemForm.stockQty} onChange={(e) => setItemForm({ ...itemForm, stockQty: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
                <input type="number" placeholder="Unit Cost ₹" value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
                <button type="submit" className="col-span-2 h-9 rounded-xl bg-sky-600 font-bold text-white">Add Item</button>
              </form>
            </div>
            <div className="glass-card p-5">
              <h3 className="mb-3 text-sm font-extrabold">Issue Supplier Purchase Order</h3>
              <form onSubmit={handleCreatePo} className="grid grid-cols-2 gap-2.5">
                <select value={poForm.supplierId} onChange={(e) => setPoForm({ ...poForm, supplierId: e.target.value })} className="col-span-2 h-9 rounded-xl border bg-white px-3">
                  {(state.suppliers || []).map((sp: any) => <option key={sp.id} value={sp.id}>{sp.name}</option>)}
                </select>
                <input required placeholder="Items Summary" value={poForm.itemsSummary} onChange={(e) => setPoForm({ ...poForm, itemsSummary: e.target.value })} className="h-9 rounded-xl border px-3" />
                <input required type="number" placeholder="Total Value ₹" value={poForm.totalValue} onChange={(e) => setPoForm({ ...poForm, totalValue: Number(e.target.value) })} className="h-9 rounded-xl border px-3" />
                <button type="submit" className="col-span-2 h-9 rounded-xl bg-amber-600 font-bold text-white">Issue PO</button>
              </form>
            </div>
          </div>
          <div className="glass-card overflow-x-auto p-5">
            <h3 className="mb-3 text-sm font-extrabold">Hospital Inventory ({state.items?.length || 0} SKUs) & Purchase Orders ({state.orders?.length || 0})</h3>
            <table className="w-full text-left">
              <thead><tr className="border-b text-slate-500"><th className="py-2">Code</th><th>Item</th><th>Stock</th><th>Reorder</th><th>Unit Cost</th></tr></thead>
              <tbody>
                {(state.items || []).map((i: any) => (
                  <tr key={i.id} className="border-b border-slate-100">
                    <td className="py-2 font-mono">{i.code}</td>
                    <td className="font-bold">{i.name}</td>
                    <td className={i.stockQty <= i.reorderLevel ? 'font-bold text-rose-600' : 'font-bold text-emerald-700'}>{i.stockQty}</td>
                    <td>{i.reorderLevel}</td>
                    <td>₹{i.unitCost}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 space-y-2 border-t pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-extrabold">Purchase Orders & GRN Receiving</p>
                <select value={receiveItemId} onChange={(e) => setReceiveItemId(e.target.value)} className="h-8 rounded-lg border bg-white px-2">
                  {(state.items || []).map((i: any) => <option key={i.id} value={i.id}>Restock Target: {i.code} ({i.name})</option>)}
                </select>
              </div>
              {(state.orders || []).map((po: any) => (
                <div key={po.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-white p-3">
                  <div><p className="font-bold">{po.poNumber} · {po.supplier?.name}</p><p className="text-slate-500">{po.itemsSummary} · ₹{Number(po.totalValue)}</p></div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">{po.status}</span>
                    {po.status !== 'RECEIVED' && (
                      <>
                        <input type="number" min={1} value={receiveQty[po.id] ?? 20} onChange={(e) => setReceiveQty({ ...receiveQty, [po.id]: Number(e.target.value) })} className="h-8 w-16 rounded-lg border px-2" />
                        <button type="button" onClick={() => handleReceivePo(po)} className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white">Receive GRN</button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
