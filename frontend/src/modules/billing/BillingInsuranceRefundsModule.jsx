import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, RefreshCcw, ShieldCheck, XCircle } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateTime } from '../../utilities/formatters';

const CLAIM_STATUSES = [
  'DRAFT',
  'PRE_AUTH_REQUESTED',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'PARTIALLY_APPROVED',
  'REJECTED',
  'SETTLED',
];

export function BillingInsuranceModule() {
  const { addToast } = useToast();
  const [claimsData, setClaimsData] = useState({ claims: [], providers: [] });
  const [policies, setPolicies] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [patients, setPatients] = useState([]);
  const [saving, setSaving] = useState(false);

  const [openProvider, setOpenProvider] = useState(false);
  const [provForm, setProvForm] = useState({ name: '', tpaCode: '', phone: '' });

  const [openPolicy, setOpenPolicy] = useState(false);
  const [policyForm, setPolicyForm] = useState({
    patientId: '',
    providerId: '',
    policyNumber: '',
    coverageLimit: 250000,
    coPayPct: 10,
    validUntil: '2027-12-31',
    verified: true,
  });

  const [claimForm, setClaimForm] = useState({
    invoiceId: '',
    patientId: '',
    providerId: '',
    policyNumber: '',
    claimedAmount: '',
    coverageVerified: true,
  });

  const [statusTarget, setStatusTarget] = useState(null);
  const [statusForm, setStatusForm] = useState({
    status: 'UNDER_REVIEW',
    approvedAmount: '',
    rejectedAmount: 0,
    rejectionReason: '',
  });

  const loadAll = useCallback(async () => {
    try {
      const [clRes, polList, invList, patList] = await Promise.all([
        erpService.listClaims(),
        erpService.listPatientPolicies(),
        erpService.listInvoices(),
        erpService.searchBillingPatients(''),
      ]);
      setClaimsData(clRes || { claims: [], providers: [] });
      setPolicies(polList || []);
      const openInvs = (invList || []).filter((i) => i.status !== 'CANCELLED');
      setInvoices(openInvs);
      setPatients(patList || []);
      setPolicyForm((p) => ({
        ...p,
        patientId: p.patientId || patList?.[0]?.id || '',
        providerId: p.providerId || clRes?.providers?.[0]?.id || '',
      }));
      setClaimForm((c) => ({
        ...c,
        invoiceId: c.invoiceId || openInvs?.[0]?.id || '',
        patientId: c.patientId || openInvs?.[0]?.patientId || patList?.[0]?.id || '',
        providerId: c.providerId || clRes?.providers?.[0]?.id || '',
        claimedAmount: c.claimedAmount || String(openInvs?.[0]?.totalAmount || 5000),
      }));
    } catch (err) {
      addToast(err.message || 'Unable to load insurance & claims data.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAddProvider = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createProvider(provForm);
      addToast('Insurance provider registered.', 'success');
      setOpenProvider(false);
      setProvForm({ name: '', tpaCode: '', phone: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to add provider.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.upsertPatientPolicy(policyForm);
      addToast('Patient insurance policy saved.', 'success');
      setOpenPolicy(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to save patient policy.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateClaim = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const inv = invoices.find((i) => i.id === claimForm.invoiceId);
      await erpService.createClaim({
        ...claimForm,
        patientId: inv?.patientId || claimForm.patientId,
        claimedAmount: Number(claimForm.claimedAmount),
      });
      addToast('Insurance claim submitted.', 'success');
      setClaimForm({ ...claimForm, policyNumber: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to submit insurance claim.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateClaimStatus = async (e) => {
    e.preventDefault();
    if (!statusTarget) return;
    setSaving(true);
    try {
      const res = await erpService.updateClaimStatus(statusTarget.id, {
        status: statusForm.status,
        approvedAmount: statusForm.approvedAmount !== '' ? Number(statusForm.approvedAmount) : undefined,
        rejectedAmount: Number(statusForm.rejectedAmount || 0),
        rejectionReason: statusForm.rejectionReason || null,
      });
      addToast(res.message || 'Claim status updated.', 'success');
      setStatusTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to update claim status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={Plus} onClick={() => setOpenProvider(true)}>Register Insurance Provider</Button>
        <Button size="sm" variant="outline" icon={ShieldCheck} onClick={() => setOpenPolicy(true)}>Link Patient Policy</Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Submit Insurance Claim" className="lg:col-span-4">
          <form onSubmit={handleCreateClaim} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Invoice & Patient</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                value={claimForm.invoiceId}
                onChange={(e) => {
                  const inv = invoices.find((i) => i.id === e.target.value);
                  setClaimForm({
                    ...claimForm,
                    invoiceId: e.target.value,
                    patientId: inv?.patientId || claimForm.patientId,
                    claimedAmount: inv ? String(inv.totalAmount) : claimForm.claimedAmount,
                  });
                }}
              >
                {invoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNo} — {inv.patient?.firstName} {inv.patient?.lastName} ({formatCurrency(inv.totalAmount)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">TPA / Insurance Provider</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                value={claimForm.providerId}
                onChange={(e) => setClaimForm({ ...claimForm, providerId: e.target.value })}
              >
                {claimsData.providers.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} ({p.tpaCode})</option>
                ))}
              </select>
            </div>
            <Input label="Verified Policy Number" required value={claimForm.policyNumber} onChange={(e) => setClaimForm({ ...claimForm, policyNumber: e.target.value })} placeholder="POL-STAR-99812" />
            <Input label="Claimed Amount" type="number" required value={claimForm.claimedAmount} onChange={(e) => setClaimForm({ ...claimForm, claimedAmount: e.target.value })} />
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={claimForm.coverageVerified} onChange={(e) => setClaimForm({ ...claimForm, coverageVerified: e.target.checked })} />
              Coverage & Eligibility Verified with TPA
            </label>
            <Button type="submit" loading={saving} className="w-full">Submit Claim</Button>
          </form>
        </Card>

        <Card title={`Insurance Claims Tracking (${claimsData.claims.length})`} className="lg:col-span-8">
          {claimsData.claims.length === 0 ? (
            <p className="text-xs text-ink-muted">No insurance claims submitted yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {claimsData.claims.map((cl) => (
                <div key={cl.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <div className="font-bold">
                      {cl.provider?.name} · Policy <span className="font-mono">{cl.policyNumber}</span>
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {cl.patient?.firstName} {cl.patient?.lastName} ({cl.patient?.mrn}) • Invoice {cl.invoice?.invoiceNo}
                    </div>
                    <div className="mt-1">
                      Claimed: <strong>{formatCurrency(cl.claimedAmount)}</strong> • Approved/Settled: <strong className="text-tealclinical">{formatCurrency(cl.approvedAmount || cl.settledAmount)}</strong>
                      {cl.rejectionReason && <span className="ml-2 text-rose-600">Reason: {cl.rejectionReason}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={cl.displayStatus === 'SETTLED' || cl.displayStatus === 'APPROVED' ? 'teal' : cl.displayStatus === 'REJECTED' ? 'rose' : 'brand'}>
                      {cl.displayStatus || cl.status}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setStatusTarget(cl);
                        setStatusForm({
                          status: cl.displayStatus || cl.status,
                          approvedAmount: String(cl.claimedAmount),
                          rejectedAmount: 0,
                          rejectionReason: cl.rejectionReason || '',
                        });
                      }}
                    >
                      Update Status
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title={`Linked Patient Insurance Policies (${policies.length})`}>
        {policies.length === 0 ? (
          <p className="text-xs text-ink-muted">No patient insurance policies linked yet.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
            {policies.map((pol) => (
              <div key={pol.id} className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span className="font-mono">{pol.policyNumber}</span>
                  <Badge tone={pol.verified ? 'teal' : 'amber'}>{pol.verified ? 'Verified' : 'Unverified'}</Badge>
                </div>
                <p className="mt-1 font-semibold">{pol.patientName} ({pol.mrn})</p>
                <p className="text-ink-muted">{pol.providerName} · Limit {formatCurrency(pol.coverageLimit)} · Co-pay {pol.coPayPct}%</p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={openProvider} onClose={() => setOpenProvider(false)} title="Register Insurance Provider">
        <form onSubmit={handleAddProvider} className="space-y-3">
          <Input label="Provider / TPA Name" required value={provForm.name} onChange={(e) => setProvForm({ ...provForm, name: e.target.value })} placeholder="HDFC Ergo Health TPA" />
          <Input label="TPA Code" required value={provForm.tpaCode} onChange={(e) => setProvForm({ ...provForm, tpaCode: e.target.value })} placeholder="HDFC-TPA" />
          <Input label="Contact Phone" value={provForm.phone} onChange={(e) => setProvForm({ ...provForm, phone: e.target.value })} />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenProvider(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Register Provider</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={openPolicy} onClose={() => setOpenPolicy(false)} title="Link Patient Insurance Policy">
        <form onSubmit={handleSavePolicy} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Patient</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={policyForm.patientId} onChange={(e) => setPolicyForm({ ...policyForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Insurance Provider</label>
            <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={policyForm.providerId} onChange={(e) => setPolicyForm({ ...policyForm, providerId: e.target.value })}>
              {claimsData.providers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <Input label="Policy Number" required value={policyForm.policyNumber} onChange={(e) => setPolicyForm({ ...policyForm, policyNumber: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <Input label="Coverage Limit" type="number" required value={policyForm.coverageLimit} onChange={(e) => setPolicyForm({ ...policyForm, coverageLimit: e.target.value })} />
            <Input label="Co-pay %" type="number" value={policyForm.coPayPct} onChange={(e) => setPolicyForm({ ...policyForm, coPayPct: e.target.value })} />
            <Input label="Valid Until" type="date" value={policyForm.validUntil} onChange={(e) => setPolicyForm({ ...policyForm, validUntil: e.target.value })} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={policyForm.verified} onChange={(e) => setPolicyForm({ ...policyForm, verified: e.target.checked })} />
            Policy Coverage Verified
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setOpenPolicy(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save Policy</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(statusTarget)} onClose={() => setStatusTarget(null)} title="Update Insurance Claim Status">
        {statusTarget && (
          <form onSubmit={handleUpdateClaimStatus} className="space-y-3 text-xs">
            <div>
              <label className="mb-1 block font-medium">New Claim Status</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={statusForm.status} onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}>
                {CLAIM_STATUSES.map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Input label="Approved / Settlement Amount" type="number" value={statusForm.approvedAmount} onChange={(e) => setStatusForm({ ...statusForm, approvedAmount: e.target.value })} />
              <Input label="Rejected / Disallowed Amount" type="number" value={statusForm.rejectedAmount} onChange={(e) => setStatusForm({ ...statusForm, rejectedAmount: e.target.value })} />
            </div>
            <Input
              label="Rejection / Assessment Notes"
              required={statusForm.status === 'REJECTED'}
              value={statusForm.rejectionReason}
              onChange={(e) => setStatusForm({ ...statusForm, rejectionReason: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setStatusTarget(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save Claim Update</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function BillingRefundsModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ requests: [], processed: [] });
  const [invoices, setInvoices] = useState([]);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ invoiceId: '', amount: '', reason: '', method: 'BANK_TRANSFER' });

  const loadAll = useCallback(async () => {
    try {
      const [rfRes, invList] = await Promise.all([erpService.listRefunds(), erpService.listInvoices()]);
      setData(rfRes || { requests: [], processed: [] });
      const paidInvs = (invList || []).filter((i) => Number(i.paidAmount) > 0 && i.status !== 'CANCELLED');
      setInvoices(paidInvs);
      setForm((prev) => ({
        ...prev,
        invoiceId: prev.invoiceId || paidInvs?.[0]?.id || '',
        amount: prev.amount || String(paidInvs?.[0]?.paidAmount || ''),
      }));
    } catch (err) {
      addToast(err.message || 'Unable to load refunds data.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleRequest = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await erpService.requestRefund({ ...form, amount: Number(form.amount) });
      addToast(res.message || 'Refund request submitted.', 'success');
      setForm({ ...form, reason: '' });
      loadAll();
    } catch (err) {
      addToast(err.message || 'Refund request blocked.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (reqId, decision) => {
    try {
      const res = await erpService.decideRefund(reqId, { decision });
      addToast(res.message || `Refund ${decision.toLowerCase()}d.`, 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Refund decision failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Request Patient Refund" subtitle="Strictly validated against collected payment amount." className="lg:col-span-4">
          <form onSubmit={handleRequest} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Original Paid Invoice</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                value={form.invoiceId}
                onChange={(e) => {
                  const inv = invoices.find((i) => i.id === e.target.value);
                  setForm({ ...form, invoiceId: e.target.value, amount: inv ? String(inv.paidAmount) : '' });
                }}
              >
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoiceNo} — {i.patient?.firstName} (Paid {formatCurrency(i.paidAmount)})
                  </option>
                ))}
              </select>
            </div>
            <Input label="Refund Amount" type="number" step="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            <div>
              <label className="mb-1 block text-xs font-medium">Refund Payout Method</label>
              <select className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                <option value="BANK_TRANSFER">BANK_TRANSFER</option>
                <option value="UPI">UPI</option>
                <option value="CASH">CASH</option>
                <option value="DEBIT_CARD">DEBIT_CARD</option>
              </select>
            </div>
            <Input label="Refund Reason" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} placeholder="Duplicate service / Cancelled lab procedure..." />
            <Button type="submit" loading={saving} icon={RefreshCcw} className="w-full">Submit Refund Request</Button>
          </form>
        </Card>

        <Card title={`Refund Approval Queue (${data.requests.length})`} className="lg:col-span-8">
          {data.requests.length === 0 ? (
            <p className="text-xs text-ink-muted">No refund requests submitted yet.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.requests.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <div className="font-mono font-bold">{r.refundNo} · {r.invoiceNo}</div>
                    <div>{r.patientName} ({r.mrn}) — <strong>{formatCurrency(r.amount)}</strong> ({r.method})</div>
                    <div className="text-[11px] text-ink-muted">Reason: {r.reason}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={r.status === 'APPROVED' ? 'teal' : r.status === 'REJECTED' ? 'rose' : 'amber'}>{r.status}</Badge>
                    {r.status === 'PENDING_APPROVAL' && (
                      <>
                        <Button size="sm" icon={CheckCircle2} onClick={() => handleDecision(r.id, 'APPROVE')}>Approve</Button>
                        <Button size="sm" variant="danger" icon={XCircle} onClick={() => handleDecision(r.id, 'REJECT')}>Reject</Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title={`Processed Refund Receipts (${data.processed.length})`}>
        {data.processed.length === 0 ? (
          <p className="text-xs text-ink-muted">No refunds finalized yet.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {data.processed.map((rf) => (
              <div key={rf.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <span><strong>{rf.refundNo}</strong> · Invoice {rf.invoice?.invoiceNo} ({rf.invoice?.patient?.firstName} {rf.invoice?.patient?.lastName}) — {rf.reason}</span>
                <span className="font-bold text-amber-700">{formatCurrency(rf.amount)} · Approved by {rf.approvedBy} · {formatDateTime(rf.refundedAt)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
