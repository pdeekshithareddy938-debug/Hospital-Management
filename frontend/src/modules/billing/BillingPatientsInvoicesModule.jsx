import { useCallback, useEffect, useState } from 'react';
import { Ban, CheckCircle2, Edit3, FileText, Plus, Printer, Receipt, Search, Tag } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function BillingPatientLookupModule() {
  const { addToast } = useToast();
  const [query, setQuery] = useState('');
  const [patients, setPatients] = useState([]);
  const [profile, setProfile] = useState(null);
  const [selectedRefs, setSelectedRefs] = useState([]);
  const [taxPct, setTaxPct] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadPatients = useCallback(async () => {
    setLoading(true);
    try {
      const list = await erpService.searchBillingPatients(query);
      setPatients(list || []);
      if (!profile && list?.length) {
        const prof = await erpService.getPatientBillingProfile(list[0].id);
        setProfile(prof);
      }
    } catch (err) {
      addToast(err.message || 'Unable to load patient billing directory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [query, addToast]);

  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const openPatient = async (patientId) => {
    try {
      const prof = await erpService.getPatientBillingProfile(patientId);
      setProfile(prof);
      setSelectedRefs([]);
    } catch (err) {
      addToast(err.message || 'Unable to load patient billing profile.', 'error');
    }
  };

  const unbilledServices = (profile?.chargeableServices || []).filter((s) => !s.alreadyBilled);
  const selectedItems = unbilledServices.filter((s) => selectedRefs.includes(s.serviceRef));

  const handleGenerateFromServices = async () => {
    if (!profile || selectedItems.length === 0) return;
    setSaving(true);
    try {
      await erpService.createInvoice({
        patientId: profile.patient.id,
        category: selectedItems[0].category,
        department: selectedItems[0].department,
        taxPct: Number(taxPct || 0),
        discountAmount: Number(discountAmount || 0),
        serviceRefs: selectedItems.map((s) => s.serviceRef),
        lineItems: selectedItems.map((s) => ({
          description: s.description,
          amount: Number(s.unitPrice),
          qty: Number(s.qty || 1),
          category: s.category,
          serviceRef: s.serviceRef,
        })),
      });
      addToast('Invoice generated cleanly from selected hospital services.', 'success');
      setSelectedRefs([]);
      await openPatient(profile.patient.id);
      await loadPatients();
    } catch (err) {
      addToast(err.message || 'Failed to generate invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card
          title="Patient Billing Directory"
          subtitle="Search by Patient MRN, name, or phone"
          className="lg:col-span-4"
          action={
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search patient..."
                className="h-8 w-44 rounded-lg border border-surface-border bg-white pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
          }
        >
          {loading ? (
            <p className="text-xs text-ink-muted">Searching patients...</p>
          ) : patients.length === 0 ? (
            <p className="text-xs text-ink-muted">No matching patients found.</p>
          ) : (
            <div className="max-h-[480px] space-y-2 overflow-y-auto text-xs">
              {patients.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => openPatient(p.id)}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    profile?.patient?.id === p.id
                      ? 'border-brand bg-blue-50/40 dark:border-brand dark:bg-blue-950/20'
                      : 'border-surface-border hover:bg-surface-section dark:border-slate-800 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{p.firstName} {p.lastName}</span>
                    <Badge tone={p.outstandingBalance > 0 ? 'amber' : 'teal'}>
                      Due {formatCurrency(p.outstandingBalance)}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">{p.mrn} • {p.phone}</div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card title="Linked Departmental Services & Billing Ledger" className="lg:col-span-8">
          {!profile ? (
            <p className="text-xs text-ink-muted">Select a patient to view hospital charges and billing history.</p>
          ) : (
            <div className="space-y-5 text-xs">
              <div className="grid grid-cols-1 gap-3 rounded-xl bg-surface-section p-3.5 dark:bg-slate-800 sm:grid-cols-4">
                <div>
                  <p className="text-[11px] text-ink-muted">Patient</p>
                  <p className="font-bold">{profile.patient.firstName} {profile.patient.lastName}</p>
                  <p className="font-mono text-[11px]">{profile.patient.mrn}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">Total Billed</p>
                  <p className="text-sm font-bold">{formatCurrency(profile.summary.totalBilled)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">Total Paid</p>
                  <p className="text-sm font-bold text-tealclinical">{formatCurrency(profile.summary.totalPaid)}</p>
                </div>
                <div>
                  <p className="text-[11px] text-ink-muted">Outstanding Balance</p>
                  <p className="text-sm font-bold text-amber-700 dark:text-amber-300">{formatCurrency(profile.summary.outstandingBalance)}</p>
                </div>
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-bold">Hospital Services Linked to Patient ({profile.chargeableServices.length})</h4>
                  {selectedItems.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        className="h-8 w-20 rounded-lg border border-surface-border px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                        value={taxPct}
                        onChange={(e) => setTaxPct(e.target.value)}
                        placeholder="Tax %"
                      />
                      <input
                        type="number"
                        className="h-8 w-24 rounded-lg border border-surface-border px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        placeholder="Discount"
                      />
                      <Button size="sm" loading={saving} icon={Receipt} onClick={handleGenerateFromServices}>
                        Bill Selected ({selectedItems.length})
                      </Button>
                    </div>
                  )}
                </div>

                {profile.chargeableServices.length === 0 ? (
                  <p className="text-ink-muted">No clinical consultations, labs, imaging, pharmacy dispenses, or admissions recorded yet.</p>
                ) : (
                  <div className="max-h-60 space-y-1.5 overflow-y-auto">
                    {profile.chargeableServices.map((srv) => (
                      <label
                        key={srv.serviceRef}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                          srv.alreadyBilled ? 'border-surface-border bg-surface-section/60 opacity-70 dark:border-slate-800 dark:bg-slate-900' : 'border-surface-border dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            disabled={srv.alreadyBilled}
                            checked={selectedRefs.includes(srv.serviceRef)}
                            onChange={(e) => {
                              setSelectedRefs((prev) =>
                                e.target.checked ? [...prev, srv.serviceRef] : prev.filter((r) => r !== srv.serviceRef),
                              );
                            }}
                          />
                          <div>
                            <div className="font-semibold">{srv.description}</div>
                            <div className="text-[11px] text-ink-muted">{srv.department} • {formatDateOnly(srv.date)}</div>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{formatCurrency(srv.unitPrice * (srv.qty || 1))}</span>
                          <Badge tone={srv.alreadyBilled ? 'teal' : 'amber'}>{srv.alreadyBilled ? 'Billed' : 'Unbilled'}</Badge>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h4 className="mb-2 font-bold">Patient Invoice History ({profile.invoices.length})</h4>
                {profile.invoices.length === 0 ? (
                  <p className="text-ink-muted">No invoices issued for this patient yet.</p>
                ) : (
                  <div className="space-y-1.5">
                    {profile.invoices.map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                        <div>
                          <span className="font-mono font-bold">{inv.invoiceNo}</span>
                          <span className="ml-2 text-ink-muted">{formatDateTime(inv.issuedAt)}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span>Total {formatCurrency(inv.totalAmount)} • Paid {formatCurrency(inv.paidAmount)}</span>
                          <Badge tone={inv.status === 'PAID' ? 'teal' : inv.status === 'CANCELLED' ? 'rose' : 'amber'}>{inv.effectiveStatus || inv.status}</Badge>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function BillingInvoicesModule() {
  const { addToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [services, setServices] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [openCreate, setOpenCreate] = useState(false);
  const [editDraft, setEditDraft] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancelReason, setCancelReason] = useState('');
  const [previewInv, setPreviewInv] = useState(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    patientId: '',
    category: 'OPD',
    department: 'OPD',
    doctorName: '',
    status: 'PENDING',
    taxPct: 5,
    discountAmount: 0,
    discountReason: '',
    lineItems: [{ description: 'OPD Specialist Consultation', amount: 600, qty: 1, category: 'Consultation' }],
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [invList, patList, srvList] = await Promise.all([
        erpService.listInvoices({ q: query, status: statusFilter }),
        erpService.searchBillingPatients(''),
        erpService.listBillingServices(),
      ]);
      setInvoices(invList || []);
      setPatients(patList || []);
      setServices(srvList || []);
      setForm((prev) => ({ ...prev, patientId: prev.patientId || patList?.[0]?.id || '' }));
    } catch (err) {
      addToast(err.message || 'Unable to load invoices.', 'error');
    } finally {
      setLoading(false);
    }
  }, [query, statusFilter, addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const calcPreview = (items, tax, disc) => {
    const sub = items.reduce((s, i) => s + Number(i.amount || 0) * Number(i.qty || 1), 0);
    const taxable = Math.max(0, sub - Number(disc || 0));
    const tx = (taxable * Number(tax || 0)) / 100;
    return { subtotal: sub, taxAmount: tx, total: taxable + tx };
  };

  const handleAddServiceLine = (code) => {
    const srv = services.find((s) => s.code === code);
    if (!srv) return;
    setForm((prev) => ({
      ...prev,
      category: srv.category,
      department: srv.department,
      lineItems: [...prev.lineItems, { description: srv.name, amount: srv.basePrice, qty: 1, category: srv.category }],
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.createInvoice(form);
      addToast(res.message || 'Invoice created.', 'success');
      setOpenCreate(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to generate invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleFinalizeDraft = async (inv, finalize = false) => {
    setSaving(true);
    try {
      await erpService.updateDraftInvoice(inv.id, {
        lineItems: inv.lineItems?.items || [{ description: 'Hospital Service', amount: inv.totalAmount, qty: 1 }],
        discountAmount: inv.lineItems?.discountAmount || 0,
        taxPct: inv.lineItems?.taxPct || 0,
        finalize,
      });
      addToast(finalize ? 'Draft finalized & issued.' : 'Draft updated.', 'success');
      setEditDraft(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Unable to update draft invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = async (e) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setSaving(true);
    try {
      await erpService.cancelInvoice(cancelTarget.id, cancelReason);
      addToast('Invoice cancelled cleanly.', 'success');
      setCancelTarget(null);
      setCancelReason('');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to cancel invoice.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const summary = calcPreview(form.lineItems, form.taxPct, form.discountAmount);

  return (
    <div className="space-y-6">
      <Card
        title="Invoice Management & Audit Ledger"
        subtitle="Create drafts or issued invoices, preview PDF/print views, and preserve finalized audit trails."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search Invoice#, MRN..."
              className="h-9 w-48 rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              <option value="">All Statuses</option>
              <option value="DRAFT">DRAFT</option>
              <option value="PENDING">ISSUED (PENDING)</option>
              <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
              <option value="PAID">PAID</option>
              <option value="OVERDUE">OVERDUE</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
            <Button size="sm" icon={Plus} onClick={() => setOpenCreate(true)}>Create Invoice</Button>
          </div>
        }
      >
        {loading ? (
          <p className="text-xs text-ink-muted">Loading invoices...</p>
        ) : invoices.length === 0 ? (
          <p className="text-xs text-ink-muted">No invoices matching your filter criteria.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Dept / Category</th>
                  <th className="py-2 pr-3">Total</th>
                  <th className="py-2 pr-3">Paid</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold">{inv.invoiceNo}</td>
                    <td className="py-2.5 pr-3">{inv.patient?.firstName} {inv.patient?.lastName} ({inv.patient?.mrn})</td>
                    <td className="py-2.5 pr-3">{inv.lineItems?.department || inv.lineItems?.category || 'GENERAL'}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatCurrency(inv.totalAmount)}</td>
                    <td className="py-2.5 pr-3 text-tealclinical">{formatCurrency(inv.paidAmount)}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatCurrency(inv.outstandingBalance)}</td>
                    <td className="py-2.5 pr-3">
                      <Badge tone={inv.effectiveStatus === 'PAID' ? 'teal' : inv.effectiveStatus === 'CANCELLED' || inv.effectiveStatus === 'OVERDUE' ? 'rose' : 'amber'}>
                        {inv.effectiveStatus}
                      </Badge>
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="outline" icon={FileText} onClick={() => setPreviewInv(inv)}>PDF / View</Button>
                        {inv.status === 'DRAFT' && (
                          <Button size="sm" icon={CheckCircle2} onClick={() => handleFinalizeDraft(inv, true)}>Issue</Button>
                        )}
                        {inv.status === 'DRAFT' && (
                          <Button size="sm" variant="ghost" icon={Edit3} onClick={() => setEditDraft(JSON.parse(JSON.stringify(inv)))}>Edit</Button>
                        )}
                        {inv.status !== 'CANCELLED' && Number(inv.paidAmount) === 0 && (
                          <Button size="sm" variant="danger" icon={Ban} onClick={() => setCancelTarget(inv)}>Cancel</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={openCreate} onClose={() => setOpenCreate(false)} title="Create Hospital Invoice">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-medium">Patient</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={form.patientId} onChange={(e) => setForm({ ...form, patientId: e.target.value })}>
                {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Invoice Status</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="PENDING">Issue Immediately</option>
                <option value="DRAFT">Save as Editable Draft</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-medium">Quick-Add Service Charge from Catalogue</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" defaultValue="" onChange={(e) => handleAddServiceLine(e.target.value)}>
              <option value="" disabled>Select service to append...</option>
              {services.map((s) => <option key={s.code} value={s.code}>{s.name} ({formatCurrency(s.basePrice)})</option>)}
            </select>
          </div>

          <div className="space-y-2">
            {form.lineItems.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  className="col-span-6 h-9 rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.description}
                  onChange={(e) => {
                    const next = form.lineItems.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l));
                    setForm({ ...form, lineItems: next });
                  }}
                />
                <input
                  type="number"
                  className="col-span-2 h-9 rounded-lg border border-surface-border px-2 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.qty}
                  min={1}
                  onChange={(e) => {
                    const next = form.lineItems.map((l, i) => (i === idx ? { ...l, qty: Number(e.target.value) } : l));
                    setForm({ ...form, lineItems: next });
                  }}
                />
                <input
                  type="number"
                  className="col-span-3 h-9 rounded-lg border border-surface-border px-2 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.amount}
                  min={0}
                  onChange={(e) => {
                    const next = form.lineItems.map((l, i) => (i === idx ? { ...l, amount: Number(e.target.value) } : l));
                    setForm({ ...form, lineItems: next });
                  }}
                />
                <button
                  type="button"
                  className="col-span-1 text-rose-600"
                  onClick={() => form.lineItems.length > 1 && setForm({ ...form, lineItems: form.lineItems.filter((_, i) => i !== idx) })}
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <Input label="Tax %" type="number" value={form.taxPct} onChange={(e) => setForm({ ...form, taxPct: e.target.value })} />
            <Input label="Discount Amount" type="number" value={form.discountAmount} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} />
            <Input label="Doctor / Provider" value={form.doctorName} onChange={(e) => setForm({ ...form, doctorName: e.target.value })} placeholder="Dr. Elena Vance" />
          </div>

          <div className="rounded-lg bg-surface-section p-2.5 text-right dark:bg-slate-800">
            Subtotal: {formatCurrency(summary.subtotal)} | Tax: {formatCurrency(summary.taxAmount)} | <strong>Total: {formatCurrency(summary.total)}</strong>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenCreate(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Generate Invoice</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editDraft)} onClose={() => setEditDraft(null)} title="Edit Draft Invoice">
        {editDraft && (
          <div className="space-y-3 text-xs">
            <p className="font-semibold">{editDraft.invoiceNo} (Draft)</p>
            {(editDraft.lineItems?.items || []).map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  className="col-span-7 h-9 rounded-lg border border-surface-border px-2.5 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.description}
                  onChange={(e) => {
                    const nextItems = editDraft.lineItems.items.map((l, i) => (i === idx ? { ...l, description: e.target.value } : l));
                    setEditDraft({ ...editDraft, lineItems: { ...editDraft.lineItems, items: nextItems } });
                  }}
                />
                <input
                  type="number"
                  className="col-span-2 h-9 rounded-lg border border-surface-border px-2 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.qty}
                  onChange={(e) => {
                    const nextItems = editDraft.lineItems.items.map((l, i) => (i === idx ? { ...l, qty: Number(e.target.value) } : l));
                    setEditDraft({ ...editDraft, lineItems: { ...editDraft.lineItems, items: nextItems } });
                  }}
                />
                <input
                  type="number"
                  className="col-span-3 h-9 rounded-lg border border-surface-border px-2 dark:border-slate-700 dark:bg-[#0B1320]"
                  value={it.amount}
                  onChange={(e) => {
                    const nextItems = editDraft.lineItems.items.map((l, i) => (i === idx ? { ...l, amount: Number(e.target.value) } : l));
                    setEditDraft({ ...editDraft, lineItems: { ...editDraft.lineItems, items: nextItems } });
                  }}
                />
              </div>
            ))}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => handleFinalizeDraft(editDraft, false)} loading={saving}>Save Draft</Button>
              <Button onClick={() => handleFinalizeDraft(editDraft, true)} loading={saving}>Finalize & Issue</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={Boolean(cancelTarget)} onClose={() => setCancelTarget(null)} title="Cancel Invoice (Audit Required)">
        {cancelTarget && (
          <form onSubmit={handleCancel} className="space-y-4">
            <p className="text-xs">Cancelling <strong>{cancelTarget.invoiceNo}</strong> preserves a permanent audit record.</p>
            <Input label="Cancellation Reason" required value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder="Duplicate entry / Wrong department tariff..." />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setCancelTarget(null)}>Back</Button>
              <Button type="submit" variant="danger" loading={saving}>Confirm Cancellation</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(previewInv)} onClose={() => setPreviewInv(null)} title="MICRO360 Official Invoice Preview">
        {previewInv && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between border-b border-surface-border pb-3 dark:border-slate-800">
              <div>
                <p className="text-base font-bold text-navy dark:text-white">MICRO360 Multi-Speciality Hospital</p>
                <p className="text-ink-muted">Tax Invoice • {previewInv.lineItems?.department || previewInv.lineItems?.category || 'General'}</p>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold">{previewInv.invoiceNo}</p>
                <p className="text-ink-muted">{formatDateTime(previewInv.issuedAt)}</p>
              </div>
            </div>
            <div>
              <p><strong>Patient:</strong> {previewInv.patient?.firstName} {previewInv.patient?.lastName} ({previewInv.patient?.mrn})</p>
              {previewInv.lineItems?.doctorName && <p><strong>Provider:</strong> {previewInv.lineItems.doctorName}</p>}
            </div>
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-1.5">Description</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {(previewInv.lineItems?.items || []).map((it, i) => (
                  <tr key={i} className="border-b border-surface-border dark:border-slate-800">
                    <td className="py-1.5">{it.description}</td>
                    <td className="py-1.5">{it.qty || 1}</td>
                    <td className="py-1.5 text-right">{formatCurrency(Number(it.amount) * Number(it.qty || 1))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="space-y-1 text-right">
              <p>Discount: {formatCurrency(previewInv.lineItems?.discountAmount || 0)}</p>
              <p>Tax ({previewInv.lineItems?.taxPct || 0}%): {formatCurrency(previewInv.lineItems?.taxAmount || 0)}</p>
              <p className="text-sm font-bold">Total: {formatCurrency(previewInv.totalAmount)} | Paid: {formatCurrency(previewInv.paidAmount)} | Balance: {formatCurrency(previewInv.outstandingBalance)}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button icon={Printer} onClick={() => window.print()}>Print / Save PDF</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function BillingServiceCatalogModule() {
  const { addToast } = useToast();
  const [services, setServices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    department: 'OPD',
    category: 'Consultation',
    basePrice: 800,
    taxPct: 0,
    exempted: true,
  });

  const loadServices = useCallback(async () => {
    try {
      setServices((await erpService.listBillingServices()) || []);
    } catch (err) {
      addToast(err.message || 'Unable to load service catalogue.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.upsertBillingService(form);
      addToast('Service price tariff saved.', 'success');
      setForm({ ...form, code: '', name: '' });
      loadServices();
    } catch (err) {
      addToast(err.message || 'Failed to save service tariff.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card title="Configure Service Tariff" className="lg:col-span-4">
        <form onSubmit={handleSave} className="space-y-3">
          <Input label="Service Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SRV-CARD-ECHO" />
          <Input label="Service Description" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="2D Echocardiography Screening" />
          <Input label="Department" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })} />
          <Input label="Category" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Base Price" type="number" required value={form.basePrice} onChange={(e) => setForm({ ...form, basePrice: e.target.value })} />
            <Input label="Tax %" type="number" value={form.taxPct} onChange={(e) => setForm({ ...form, taxPct: e.target.value })} />
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" checked={form.exempted} onChange={(e) => setForm({ ...form, exempted: e.target.checked })} />
            Healthcare Tax-Exempt Item
          </label>
          <Button type="submit" loading={saving} icon={Tag} className="w-full">Save Tariff</Button>
        </form>
      </Card>

      <Card title={`Hospital Service Charge Catalogue (${services.length})`} className="lg:col-span-8">
        <div className="max-h-[540px] overflow-y-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Service</th>
                <th className="py-2 pr-3">Department</th>
                <th className="py-2 pr-3">Price</th>
                <th className="py-2">Tax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {services.map((s) => (
                <tr key={s.code}>
                  <td className="py-2 pr-3 font-mono font-semibold">{s.code}</td>
                  <td className="py-2 pr-3">{s.name}</td>
                  <td className="py-2 pr-3">{s.department} ({s.category})</td>
                  <td className="py-2 pr-3 font-semibold">{formatCurrency(s.basePrice)}</td>
                  <td className="py-2">{s.exempted ? <Badge tone="teal">Exempt</Badge> : `${s.taxPct}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
