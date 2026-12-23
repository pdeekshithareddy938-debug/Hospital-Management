import { useEffect, useState } from 'react';
import { CreditCard, Printer, Receipt, ShieldCheck } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatCurrency } from '../utilities/formatters';

export function BillingInsuranceModule({ mode = 'billing' }) {
  const { addToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [claimsData, setClaimsData] = useState({ claims: [], providers: [] });
  const [patients, setPatients] = useState([]);
  const [openInv, setOpenInv] = useState(false);
  const [invForm, setInvForm] = useState({
    patientId: '',
    category: 'OPD',
    description: 'OPD Consultation & Diagnostics',
    amount: 1500,
    taxPct: 5,
    discountAmount: 0,
  });

  const load = async () => {
    try {
      const pats = await erpService.listPatients();
      setPatients(pats);
      if (pats[0]) setInvForm((f) => ({ ...f, patientId: f.patientId || pats[0].id }));
      const invs = await erpService.listInvoices();
      setInvoices(invs);
      if (mode === 'insurance') setClaimsData(await erpService.listClaims());
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    try {
      await erpService.createInvoice({
        patientId: invForm.patientId,
        category: invForm.category,
        taxPct: Number(invForm.taxPct),
        discountAmount: Number(invForm.discountAmount),
        lineItems: [{ description: invForm.description, amount: Number(invForm.amount), qty: 1 }],
      });
      addToast({ title: 'Invoice Generated', message: 'Calculated tax, discount & added to audit trail.', tone: 'success' });
      setOpenInv(false);
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handlePay = async (invoiceId, amount) => {
    try {
      await erpService.recordPayment({ invoiceId, amount: Number(amount), method: 'CARD' });
      addToast({ title: 'Payment Recorded', message: 'Receipt issued and invoice settled.', tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Payment Failed', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {mode === 'insurance' ? 'Insurance, TPA & Claims Management' : 'Patient Billing, Tax & Receipts'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Charge selection, automatic tax/discount computation, payment receipts, and TPA claims.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" icon={Printer} onClick={() => window.print()}>Print Receipts</Button>
          {mode === 'billing' && (
            <Button icon={Receipt} onClick={() => setOpenInv(true)}>Generate Invoice</Button>
          )}
        </div>
      </div>

      <Card title="Hospital Invoices & Payment Receipts">
        <div className="space-y-2">
          {invoices.map((inv) => {
            const balance = Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
            return (
              <div key={inv.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3.5 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{inv.invoiceNo} — {inv.patient?.firstName} {inv.patient?.lastName} ({inv.patient?.mrn})</p>
                  <p className="text-[#626A73]">
                    Category: {inv.lineItems?.category || 'GENERAL'} • Total: {formatCurrency(inv.totalAmount)} • Paid: {formatCurrency(inv.paidAmount)} • Balance: {formatCurrency(balance)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={inv.status === 'PAID' ? 'teal' : 'amber'}>{inv.status}</Badge>
                  {balance > 0 && (
                    <Button size="sm" icon={CreditCard} onClick={() => handlePay(inv.id, balance)}>
                      Collect {formatCurrency(balance)}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {mode === 'insurance' && (
        <Card title="Empaneled Insurance Providers & TPA Claims">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {claimsData.providers.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <span className="font-semibold">{p.name}</span>
                <Badge tone="brand"><ShieldCheck className="h-3 w-3" /> {p.tpaCode}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal isOpen={openInv} onClose={() => setOpenInv(false)} title="Create Patient Invoice (Auto Tax & Discount)">
        <form onSubmit={handleCreateInvoice} className="space-y-3">
          <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={invForm.patientId} onChange={(e) => setInvForm({ ...invForm, patientId: e.target.value })}>
            {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
          </select>
          <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={invForm.category} onChange={(e) => setInvForm({ ...invForm, category: e.target.value })}>
            {['OPD', 'IPD', 'LABORATORY', 'RADIOLOGY', 'PHARMACY', 'SURGERY', 'BED_CHARGES'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <Input id="inv-ds" label="Charge Description" required value={invForm.description} onChange={(e) => setInvForm({ ...invForm, description: e.target.value })} />
          <div className="grid grid-cols-3 gap-2">
            <Input id="inv-am" type="number" label="Subtotal" required value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: e.target.value })} />
            <Input id="inv-tx" type="number" label="Tax %" value={invForm.taxPct} onChange={(e) => setInvForm({ ...invForm, taxPct: e.target.value })} />
            <Input id="inv-dc" type="number" label="Discount" value={invForm.discountAmount} onChange={(e) => setInvForm({ ...invForm, discountAmount: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Generate Invoice</Button>
        </form>
      </Modal>
    </div>
  );
}
