import { useCallback, useEffect, useState } from 'react';
import { CreditCard, Printer, Receipt, Search } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateTime } from '../../utilities/formatters';

const PAYMENT_METHODS = ['CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING', 'BANK_TRANSFER', 'INSURANCE'];

export function BillingPaymentsModule() {
  const { addToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [payTarget, setPayTarget] = useState(null);
  const [lastReceipt, setLastReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ amount: '', method: 'UPI', transactionRef: '' });

  const loadData = useCallback(async () => {
    try {
      const [invList, rcpList] = await Promise.all([erpService.listInvoices(), erpService.listReceipts()]);
      setInvoices((invList || []).filter((i) => !['PAID', 'CANCELLED', 'REFUNDED', 'DRAFT'].includes(i.status)));
      setReceipts(rcpList || []);
    } catch (err) {
      addToast(err.message || 'Unable to load payment terminal.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openPayModal = (inv) => {
    setPayTarget(inv);
    setForm({
      amount: String(inv.outstandingBalance ?? Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount))),
      method: 'UPI',
      transactionRef: `TXN-${Date.now().toString().slice(-6)}`,
    });
  };

  const handleRecordPayment = async (e) => {
    e.preventDefault();
    if (!payTarget) return;
    setSaving(true);
    try {
      const res = await erpService.recordPayment({
        invoiceId: payTarget.id,
        amount: Number(form.amount),
        method: form.method,
        transactionRef: form.transactionRef,
        idempotencyKey: `${payTarget.id}-${Date.now()}`,
      });
      addToast(res.message || 'Payment recorded & receipt issued.', 'success');
      setPayTarget(null);
      setLastReceipt(res.data?.receipt || null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Payment recording failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        Security Policy: Full/partial multi-method payments are protected against duplicates and never collect or store card numbers or CVVs. Record gateway/UTR reference IDs only.
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title={`Collect Payment — Open Invoices (${invoices.length})`} className="lg:col-span-6">
          {invoices.length === 0 ? (
            <p className="text-xs text-ink-muted">No pending or partially paid invoices awaiting payment.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {invoices.map((inv) => (
                <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <div className="font-mono font-bold">{inv.invoiceNo}</div>
                    <div>{inv.patient?.firstName} {inv.patient?.lastName} ({inv.patient?.mrn})</div>
                    <div className="text-[11px] text-ink-muted">
                      Total {formatCurrency(inv.totalAmount)} · Paid {formatCurrency(inv.paidAmount)} · Balance <strong>{formatCurrency(inv.outstandingBalance)}</strong>
                    </div>
                  </div>
                  <Button size="sm" icon={CreditCard} onClick={() => openPayModal(inv)}>Collect</Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={`Recent Transactions & Receipts (${receipts.length})`} className="lg:col-span-6">
          {receipts.length === 0 ? (
            <p className="text-xs text-ink-muted">No payments collected yet.</p>
          ) : (
            <div className="max-h-[440px] space-y-2 overflow-y-auto text-xs">
              {receipts.slice(0, 15).map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                  <div>
                    <div className="font-mono font-semibold">{r.receiptNo} · {r.invoiceNo}</div>
                    <div className="text-[11px] text-ink-muted">{r.patientName} • {r.method} • Ref {r.transactionRef}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold text-tealclinical">{formatCurrency(r.amountReceived)}</div>
                    <div className="text-[10px] text-ink-muted">{formatDateTime(r.paidAt)}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal isOpen={Boolean(payTarget)} onClose={() => setPayTarget(null)} title="Record Partial or Full Payment">
        {payTarget && (
          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div className="rounded-lg bg-surface-section p-3 text-xs dark:bg-slate-800">
              <div className="font-bold">{payTarget.invoiceNo} — {payTarget.patient?.firstName} {payTarget.patient?.lastName}</div>
              <div>Remaining Balance: <strong>{formatCurrency(payTarget.outstandingBalance)}</strong></div>
            </div>
            <Input
              label="Payment Amount"
              type="number"
              step="0.01"
              required
              value={form.amount}
              onChange={(e) => setForm({ ...form, amount: e.target.value })}
            />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Payment Method</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={form.method}
                onChange={(e) => setForm({ ...form, method: e.target.value })}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
            <Input
              label="Transaction Reference / UTR / Auth Code"
              required
              value={form.transactionRef}
              onChange={(e) => setForm({ ...form, transactionRef: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Verify & Issue Receipt</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(lastReceipt)} onClose={() => setLastReceipt(null)} title="Official Payment Receipt">
        {lastReceipt && (
          <div className="space-y-3 text-xs">
            <div className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
              <div className="flex justify-between font-bold">
                <span>Receipt #{lastReceipt.receiptNo}</span>
                <Badge tone="teal">{lastReceipt.method}</Badge>
              </div>
              <p className="mt-2"><strong>Patient:</strong> {lastReceipt.patientName} ({lastReceipt.mrn})</p>
              <p><strong>Invoice:</strong> {lastReceipt.invoiceNo}</p>
              <p><strong>Amount Received:</strong> {formatCurrency(lastReceipt.amountReceived)}</p>
              <p><strong>Remaining Balance:</strong> {formatCurrency(lastReceipt.remainingBalance)}</p>
              <p><strong>Transaction Ref:</strong> {lastReceipt.transactionRef}</p>
              <p><strong>Collected By:</strong> {lastReceipt.recordedBy}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button icon={Printer} onClick={() => window.print()}>Print / Download PDF Receipt</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function BillingReceiptsModule() {
  const { addToast } = useToast();
  const [receipts, setReceipts] = useState([]);
  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('');
  const [viewReceipt, setViewReceipt] = useState(null);

  const loadReceipts = useCallback(async () => {
    try {
      setReceipts((await erpService.listReceipts({ q: query, method })) || []);
    } catch (err) {
      addToast(err.message || 'Unable to load payment receipts.', 'error');
    }
  }, [query, method, addToast]);

  useEffect(() => {
    loadReceipts();
  }, [loadReceipts]);

  return (
    <div className="space-y-6">
      <Card
        title={`Official Receipts History (${receipts.length})`}
        action={
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Receipt#, Invoice#, Patient..."
                className="h-9 w-52 rounded-lg border border-surface-border bg-white pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="h-9 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              <option value="">All Methods</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
        }
      >
        {receipts.length === 0 ? (
          <p className="text-xs text-ink-muted">No receipts found matching your criteria.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-surface-border text-ink-muted dark:border-slate-800">
                  <th className="py-2 pr-3">Receipt #</th>
                  <th className="py-2 pr-3">Invoice #</th>
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Method / Ref</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Balance</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {receipts.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-mono font-bold">{r.receiptNo}</td>
                    <td className="py-2.5 pr-3 font-mono">{r.invoiceNo}</td>
                    <td className="py-2.5 pr-3">{r.patientName} ({r.mrn})</td>
                    <td className="py-2.5 pr-3">{r.method} · {r.transactionRef}</td>
                    <td className="py-2.5 pr-3 font-bold text-tealclinical">{formatCurrency(r.amountReceived)}</td>
                    <td className="py-2.5 pr-3">{formatCurrency(r.remainingBalance)}</td>
                    <td className="py-2.5 pr-3">{formatDateTime(r.paidAt)}</td>
                    <td className="py-2.5">
                      <Button size="sm" variant="outline" icon={Receipt} onClick={() => setViewReceipt(r)}>Reprint PDF</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={Boolean(viewReceipt)} onClose={() => setViewReceipt(null)} title="MICRO360 Payment Receipt Reprint">
        {viewReceipt && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
              <p className="text-sm font-bold">MICRO360 Multi-Speciality Hospital — Receipt</p>
              <div className="mt-3 space-y-1">
                <p><strong>Receipt Number:</strong> {viewReceipt.receiptNo}</p>
                <p><strong>Invoice Number:</strong> {viewReceipt.invoiceNo}</p>
                <p><strong>Patient:</strong> {viewReceipt.patientName} ({viewReceipt.mrn})</p>
                <p><strong>Payment Date:</strong> {formatDateTime(viewReceipt.paidAt)}</p>
                <p><strong>Method:</strong> {viewReceipt.method} (Ref: {viewReceipt.transactionRef})</p>
                <p><strong>Amount Received:</strong> {formatCurrency(viewReceipt.amountReceived)}</p>
                <p><strong>Remaining Balance:</strong> {formatCurrency(viewReceipt.remainingBalance)}</p>
                <p><strong>Authorized Staff:</strong> {viewReceipt.recordedBy}</p>
              </div>
            </div>
            <div className="flex justify-end">
              <Button icon={Printer} onClick={() => window.print()}>Print / Save PDF</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
