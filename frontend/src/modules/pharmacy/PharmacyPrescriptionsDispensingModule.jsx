import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, ClipboardList, MessageSquare, PackageCheck, Sliders, Syringe } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function PharmacyPrescriptionsDispensingModule({ mode = 'prescriptions' }) {
  const { addToast } = useToast();
  const [prescriptions, setPrescriptions] = useState([]);
  const [batches, setBatches] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [adjustments, setAdjustments] = useState([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [clarifyTarget, setClarifyTarget] = useState(null);
  const [clarifyNotes, setClarifyNotes] = useState('');

  const [dispenseRx, setDispenseRx] = useState(null);
  const [rxDispenseLines, setRxDispenseLines] = useState([]);
  const [autoBill, setAutoBill] = useState(true);
  const [saving, setSaving] = useState(false);

  const [directForm, setDirectForm] = useState({ batchId: '', quantity: 5, createInvoice: false });
  const [adjForm, setAdjForm] = useState({ batchId: '', adjustmentType: 'STOCK_RECEIVED', quantity: 10, reason: '' });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [rxList, batchList, medList, adjList] = await Promise.all([
        erpService.listPharmacyPrescriptions({ q, status: statusFilter }),
        erpService.listPharmacyBatches(),
        erpService.listPharmacyMedicines(),
        erpService.listPharmacyStockAdjustments(),
      ]);
      setPrescriptions(rxList || []);
      setBatches(batchList || []);
      setMedicines(medList || []);
      setAdjustments(adjList || []);
      if (batchList?.[0]) {
        setDirectForm((d) => ({ ...d, batchId: d.batchId || batchList[0].id }));
        setAdjForm((a) => ({ ...a, batchId: a.batchId || batchList[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load pharmacy dispensing workspace.', 'error');
    } finally {
      setLoading(false);
    }
  }, [q, statusFilter, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleStatusChange = async (rxId, status, notes = '') => {
    try {
      await erpService.updatePharmacyRxStatus(rxId, { status, notes });
      addToast(`Prescription workflow marked ${status}.`, 'success');
      setClarifyTarget(null);
      setClarifyNotes('');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to update prescription status.', 'error');
    }
  };

  const openDispenseModal = (rx) => {
    const prefilled = (rx.items || []).map((item) => {
      const matchedMed =
        item.medicine ||
        medicines.find(
          (m) =>
            m.brandName.toLowerCase() === item.medicineName.toLowerCase() ||
            m.genericName.toLowerCase() === item.medicineName.toLowerCase(),
        );
      return {
        prescriptionItemId: item.id,
        medicineName: item.medicineName,
        dosage: item.dosage,
        orderedQty: item.quantity,
        medicineId: matchedMed?.id || medicines[0]?.id || '',
        batchId: '',
        quantity: Math.min(item.quantity, rx.remainingQty || item.quantity),
      };
    });
    setRxDispenseLines(prefilled);
    setDispenseRx(rx);
  };

  const handleDispenseRx = async (e) => {
    e.preventDefault();
    if (!dispenseRx || !rxDispenseLines.length) return;
    setSaving(true);
    try {
      const res = await erpService.dispenseMedicine({
        prescriptionId: dispenseRx.id,
        patientId: dispenseRx.patientId,
        createInvoice: autoBill,
        idempotencyKey: `rx-${dispenseRx.id}-${Date.now()}`,
        items: rxDispenseLines.map((l) => ({
          prescriptionItemId: l.prescriptionItemId,
          medicineId: l.batchId ? null : l.medicineId,
          batchId: l.batchId || null,
          quantity: Number(l.quantity),
        })),
      });
      addToast(res.message || 'Prescription dispensed cleanly via FEFO.', 'success');
      setDispenseRx(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Dispensing blocked.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDirectDispense = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.dispenseMedicine({
        batchId: directForm.batchId,
        quantity: Number(directForm.quantity),
        createInvoice: directForm.createInvoice,
        idempotencyKey: `dir-${Date.now()}`,
      });
      addToast(res.message || 'Batch dispensed cleanly.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Dispense blocked by safety lock.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAdjustStock = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.adjustPharmacyStock({ ...adjForm, quantity: Number(adjForm.quantity) });
      addToast(res.message || 'Stock adjustment logged.', 'success');
      setAdjForm({ ...adjForm, reason: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Stock adjustment failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'stock') {
    return (
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Authorized Pharmacy Stock Adjustment" subtitle="Every adjustment requires a documented reason and creates an immutable audit log." className="lg:col-span-5">
          <form onSubmit={handleAdjustStock} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium">Medicine Batch</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={adjForm.batchId} onChange={(e) => setAdjForm({ ...adjForm, batchId: e.target.value })}>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.brandName} · {b.batchNumber} (Qty: {b.quantity} · {b.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block font-medium">Adjustment Type</label>
                <select className="h-10 w-full rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]" value={adjForm.adjustmentType} onChange={(e) => setAdjForm({ ...adjForm, adjustmentType: e.target.value })}>
                  <option value="STOCK_RECEIVED">STOCK_RECEIVED (+)</option>
                  <option value="CORRECTION">CORRECTION (+)</option>
                  <option value="STOCK_ISSUED">STOCK_ISSUED (-)</option>
                  <option value="DAMAGED">DAMAGED (-)</option>
                  <option value="EXPIRED_WRITE_OFF">EXPIRED_WRITE_OFF (-)</option>
                  <option value="TRANSFER">TRANSFER (-)</option>
                  <option value="QUARANTINE">QUARANTINE (Hold)</option>
                </select>
              </div>
              <Input label="Quantity" type="number" min={1} required value={adjForm.quantity} onChange={(e) => setAdjForm({ ...adjForm, quantity: e.target.value })} />
            </div>
            <Input label="Audit Reason (Required)" required value={adjForm.reason} onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })} placeholder="Cycle count reconciliation / Cold-chain failure..." />
            <Button type="submit" loading={saving} icon={Sliders} className="w-full">Apply Stock Adjustment</Button>
          </form>
        </Card>

        <Card title={`Stock Movement & Adjustment Audit Log (${adjustments.length})`} className="lg:col-span-7">
          {adjustments.length === 0 ? (
            <p className="text-xs text-ink-muted">No stock adjustments logged yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {adjustments.map((adj) => (
                <div key={adj.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                  <div>
                    <p className="font-bold">{adj.title}</p>
                    <p className="text-[11px] text-ink-muted">Qty: {adj.quantity} • Reason: {adj.reason} • By {adj.createdBy}</p>
                  </div>
                  <span className="text-[11px] text-ink-muted">{formatDateTime(adj.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Card
        title="Doctor Prescriptions Queue & FEFO Dispensing"
        subtitle="Prescriptions are synchronized from Doctor Portal. Pharmacists verify, request clarification if needed, and dispense via FEFO."
        action={
          <div className="flex flex-wrap gap-2">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search Rx#, patient, doctor..." className="h-9 w-48 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">All Prescriptions</option>
              <option value="PENDING">Pending / Partial</option>
              <option value="DISPENSED">Completed / Dispensed</option>
            </select>
          </div>
        }
      >
        {loading ? (
          <p className="text-xs text-ink-muted">Loading doctor prescriptions...</p>
        ) : prescriptions.length === 0 ? (
          <p className="text-xs text-ink-muted">No prescriptions found.</p>
        ) : (
          <div className="space-y-3 text-xs">
            {prescriptions.map((rx) => (
              <div key={rx.id} className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-mono font-bold text-brand">{rx.rxNumber}</span>
                    <span className="ml-2 font-bold">{rx.patient?.firstName} {rx.patient?.lastName} ({rx.patient?.mrn})</span>
                    <span className="ml-2 text-ink-muted">· Dr. {rx.prescriber?.user?.firstName} {rx.prescriber?.user?.lastName}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="brand">{rx.workflowStatus}</Badge>
                    <Badge tone={rx.status === 'DISPENSED' ? 'teal' : 'amber'}>{rx.status}</Badge>
                    {rx.status !== 'DISPENSED' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleStatusChange(rx.id, 'READY_FOR_DISPENSING')}>Mark Ready</Button>
                        <Button size="sm" variant="ghost" icon={MessageSquare} onClick={() => setClarifyTarget(rx)}>Clarify</Button>
                        <Button size="sm" icon={Syringe} onClick={() => openDispenseModal(rx)}>Dispense (FEFO)</Button>
                      </>
                    )}
                  </div>
                </div>

                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {(rx.items || []).map((item) => (
                    <div key={item.id} className="rounded-lg bg-surface-section px-3 py-2 dark:bg-slate-800">
                      <div className="font-semibold">{item.medicineName} — {item.dosage} ({item.frequency})</div>
                      <div className="text-[11px] text-ink-muted">Qty: {item.quantity} • Duration: {item.durationDays}d</div>
                    </div>
                  ))}
                </div>
                <div className="mt-2 text-[11px] text-ink-muted">
                  Ordered: {rx.totalOrderedQty} • Dispensed: {rx.totalDispensedQty} • Remaining: {rx.remainingQty}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Direct Batch Safety Check & Counter Dispense" subtitle="Expired, quarantined, and recalled batches are hard-blocked on the backend.">
        <form onSubmit={handleDirectDispense} className="grid grid-cols-1 gap-3 sm:grid-cols-4 text-xs">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-medium">Select Batch (Includes Expired Test Lock Check)</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={directForm.batchId} onChange={(e) => setDirectForm({ ...directForm, batchId: e.target.value })}>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.brandName} · {b.batchNumber} (Qty: {b.quantity} · Exp {formatDateOnly(b.expiryDate)} · {b.status})
                </option>
              ))}
            </select>
          </div>
          <Input label="Quantity" type="number" min={1} required value={directForm.quantity} onChange={(e) => setDirectForm({ ...directForm, quantity: e.target.value })} />
          <div className="flex items-end">
            <Button type="submit" loading={saving} icon={PackageCheck} className="w-full">Dispense Batch</Button>
          </div>
        </form>
      </Card>

      <Modal isOpen={Boolean(dispenseRx)} onClose={() => setDispenseRx(null)} title="FEFO Prescription Dispensing">
        {dispenseRx && (
          <form onSubmit={handleDispenseRx} className="space-y-3 text-xs">
            <div className="rounded-lg bg-surface-section p-3 dark:bg-slate-800">
              <p className="font-bold">{dispenseRx.rxNumber} — {dispenseRx.patient?.firstName} {dispenseRx.patient?.lastName}</p>
              <p className="text-ink-muted">Remaining authorized qty: {dispenseRx.remainingQty}</p>
            </div>
            {rxDispenseLines.map((line, idx) => (
              <div key={line.prescriptionItemId || idx} className="space-y-2 rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <p className="font-bold">{line.medicineName} (Ordered: {line.orderedQty})</p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="mb-1 block">Catalog Medicine (FEFO)</label>
                    <select
                      className="h-9 w-full rounded-lg border border-surface-border px-2 dark:border-slate-700 dark:bg-[#0B1320]"
                      value={line.medicineId}
                      onChange={(e) => {
                        const next = rxDispenseLines.map((l, i) => (i === idx ? { ...l, medicineId: e.target.value, batchId: '' } : l));
                        setRxDispenseLines(next);
                      }}
                    >
                      {medicines.map((m) => <option key={m.id} value={m.id}>{m.brandName} ({m.sellableQty} avail)</option>)}
                    </select>
                  </div>
                  <Input
                    label="Qty to Dispense"
                    type="number"
                    min={1}
                    max={line.orderedQty}
                    value={line.quantity}
                    onChange={(e) => {
                      const next = rxDispenseLines.map((l, i) => (i === idx ? { ...l, quantity: Number(e.target.value) } : l));
                      setRxDispenseLines(next);
                    }}
                  />
                </div>
              </div>
            ))}
            <label className="flex items-center gap-2 font-medium">
              <input type="checkbox" checked={autoBill} onChange={(e) => setAutoBill(e.target.checked)} />
              Automatically generate Pharmacy Invoice & sync with Billing Portal
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setDispenseRx(null)}>Cancel</Button>
              <Button type="submit" loading={saving} icon={CheckCircle2}>Confirm FEFO Dispense</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(clarifyTarget)} onClose={() => setClarifyTarget(null)} title="Request Doctor Prescription Clarification">
        {clarifyTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleStatusChange(clarifyTarget.id, 'CLARIFICATION_REQUESTED', clarifyNotes);
            }}
            className="space-y-3 text-xs"
          >
            <p className="text-ink-muted">Pharmacists cannot modify doctor orders directly. Send clarification request to the prescribing doctor.</p>
            <Input label="Clarification Question" required value={clarifyNotes} onChange={(e) => setClarifyNotes(e.target.value)} placeholder="Verify pediatric strength or duration..." />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setClarifyTarget(null)}>Cancel</Button>
              <Button type="submit" icon={AlertCircle}>Notify Prescribing Doctor</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
