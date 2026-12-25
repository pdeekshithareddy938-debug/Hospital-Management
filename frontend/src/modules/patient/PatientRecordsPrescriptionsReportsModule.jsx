import { useCallback, useEffect, useState } from 'react';
import { Bell, CreditCard, FileText, FlaskConical, Pill, Printer, Receipt, Search, Star } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function PatientMedicalRecordsModule() {
  const { addToast } = useToast();
  const [records, setRecords] = useState(null);
  const [q, setQ] = useState('');
  const [dateFilter, setDateFilter] = useState('');

  useEffect(() => {
    erpService
      .getPatientMedicalRecords()
      .then(setRecords)
      .catch((err) => addToast(err.message || 'Unable to load medical records.', 'error'));
  }, [addToast]);

  if (!records) return <p className="text-sm text-ink-muted">Loading authorized medical records...</p>;

  const matchQuery = (text = '', dt = '') => {
    if (dateFilter && dt && !String(dt).startsWith(dateFilter)) return false;
    if (q && !String(text).toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  };

  return (
    <div className="space-y-6">
      <Card
        title="Authorized Medical History & Summaries"
        subtitle="Patients can search, inspect, and print authorized clinical records. Direct editing is disabled."
        action={
          <div className="flex flex-wrap gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search diagnosis or note..." className="h-9 w-48 rounded-lg border border-surface-border pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            </div>
            <input type="date" value={dateFilter} onChange={(e) => setDateFilter(e.target.value)} className="h-9 rounded-lg border border-surface-border px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" />
            <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print Summary</Button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-3 rounded-xl bg-surface-section p-3.5 text-xs dark:bg-slate-800 sm:grid-cols-3">
          <div><span className="text-ink-muted">Allergies:</span> <p className="font-semibold text-rose-600">{records.allergies}</p></div>
          <div><span className="text-ink-muted">Existing Conditions:</span> <p className="font-semibold">{records.existingDiseases}</p></div>
          <div><span className="text-ink-muted">Medical History:</span> <p className="font-semibold">{records.medicalHistory}</p></div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="Consultations & Diagnoses">
          <div className="space-y-2 text-xs">
            {(records.diagnoses || []).filter((d) => matchQuery(d.description, d.diagnosedAt)).map((d) => (
              <div key={d.id} className="rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span>{d.description} {d.icdCode ? `(${d.icdCode})` : ''}</span>
                  <Badge tone="teal">{d.isPrimary ? 'Primary' : 'Secondary'}</Badge>
                </div>
                <p className="mt-1 text-ink-muted">{d.diagnosedBy} • {formatDateOnly(d.diagnosedAt)}</p>
              </div>
            ))}
            {(records.opdVisits || []).filter((v) => matchQuery(v.chiefComplaint + (v.assessment || ''), v.visitedAt)).map((v) => (
              <div key={v.id} className="rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <p className="font-bold">OPD Consultation — {v.chiefComplaint}</p>
                <p className="text-ink-muted">Assessment: {v.assessment || 'Completed'} · Dr. {v.doctor?.user?.firstName} {v.doctor?.user?.lastName} ({formatDateOnly(v.visitedAt)})</p>
                {v.followUpDate && <p className="mt-1 text-tealclinical">Follow-up Recommended: {formatDateOnly(v.followUpDate)}</p>}
              </div>
            ))}
            {!records.diagnoses?.length && !records.opdVisits?.length && <p className="text-ink-muted">No consultations or diagnoses logged.</p>}
          </div>
        </Card>

        <Card title="Doctor Notes, Treatment Plans & Admissions">
          <div className="space-y-2 text-xs">
            {(records.treatmentPlans || []).filter((t) => matchQuery(t.title + t.instructions, t.startDate)).map((tp) => (
              <div key={tp.id} className="rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <p className="font-bold">{tp.title}</p>
                <p>{tp.instructions}</p>
                <p className="mt-1 text-[11px] text-ink-muted">Dr. {tp.doctor?.user?.firstName} {tp.doctor?.user?.lastName}</p>
              </div>
            ))}
            {(records.clinicalNotes || []).filter((n) => matchQuery(n.content, n.createdAt)).map((n) => (
              <div key={n.id} className="rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <p className="font-semibold">{n.noteType} Note — {n.authorName}</p>
                <p className="text-ink-muted">{n.content}</p>
              </div>
            ))}
            {(records.admissions || []).filter((a) => matchQuery(a.admissionNo + (a.dischargeSummary || ''), a.admittedAt)).map((adm) => (
              <div key={adm.id} className="rounded-lg border border-surface-border p-3 dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span>Admission {adm.admissionNo}</span>
                  <Badge tone="brand">{adm.status}</Badge>
                </div>
                <p className="text-ink-muted">{adm.bed?.ward?.name || 'Ward'} · Admitted {formatDateOnly(adm.admittedAt)}</p>
                {(adm.discharge?.dischargeSummary || adm.dischargeSummary) && (
                  <p className="mt-1"><strong>Discharge Summary:</strong> {adm.discharge?.dischargeSummary || adm.dischargeSummary}</p>
                )}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title={`Recorded Vital Signs (${records.vitalSigns?.length || 0})`}>
          {!(records.vitalSigns || []).length ? (
            <p className="text-xs text-ink-muted">No vital sign readings recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {records.vitalSigns.map((v) => (
                <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <p className="font-semibold">
                      BP {v.bpSystolic || '-'}/{v.bpDiastolic || '-'} mmHg · HR {v.heartRate || '-'} bpm · SpO2 {v.spo2 || '-'}% · Temp {v.temperature || '-'}°C
                    </p>
                    <p className="text-[11px] text-ink-muted">{v.notes || 'Routine reading'} • {formatDateTime(v.recordedAt)}</p>
                  </div>
                  <Badge tone="teal">Verified</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={`Permitted Documents & Consents (${records.documents?.length || 0})`}>
          {!(records.documents || []).length ? (
            <p className="text-xs text-ink-muted">No attached documents uploaded for your chart yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {records.documents.map((doc) => (
                <div key={doc.id} className="flex items-center justify-between rounded-lg border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <p className="flex items-center gap-1.5 font-semibold"><FileText className="h-3.5 w-3.5 text-brand" /> {doc.title}</p>
                    <p className="text-[11px] text-ink-muted">{doc.documentType} • {formatDateOnly(doc.uploadedAt)}</p>
                  </div>
                  <Badge tone="brand">{doc.mimeType || 'PDF'}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

export function PatientPrescriptionsModule() {
  const { addToast } = useToast();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    erpService
      .getPatientMedicalRecords()
      .then((res) => setPrescriptions(res?.prescriptions || []))
      .catch((err) => addToast(err.message || 'Unable to load electronic prescriptions.', 'error'))
      .finally(() => setLoading(false));
  }, [addToast]);

  return (
    <Card
      title="Electronic Prescriptions (Read-Only)"
      subtitle="Synchronized with Doctor consultations and Pharmacy dispensing records."
      action={<Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print / Save PDF</Button>}
    >
      {loading ? (
        <p className="text-xs text-ink-muted">Loading prescriptions...</p>
      ) : prescriptions.length === 0 ? (
        <p className="text-xs text-ink-muted">No prescriptions issued for your account yet.</p>
      ) : (
        <div className="space-y-4 text-xs">
          {prescriptions.map((rx) => (
            <div key={rx.id} className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-surface-border pb-2 dark:border-slate-800">
                <div>
                  <span className="font-mono font-bold text-brand">{rx.rxNumber}</span>
                  <span className="ml-2 font-semibold">Dr. {rx.prescriber?.user?.firstName} {rx.prescriber?.user?.lastName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-ink-muted">{formatDateTime(rx.createdAt)}</span>
                  <Badge tone={rx.status === 'DISPENSED' ? 'teal' : 'amber'}>{rx.status}</Badge>
                </div>
              </div>
              <div className="mt-2.5 space-y-1.5">
                {(rx.items || []).map((it) => (
                  <div key={it.id} className="flex flex-wrap justify-between rounded-lg bg-surface-section px-3 py-2 dark:bg-slate-800">
                    <div>
                      <span className="font-bold flex items-center gap-1.5"><Pill className="h-3.5 w-3.5 text-tealclinical" /> {it.medicineName}</span>
                      <span className="text-[11px] text-ink-muted">{it.dosage} • {it.frequency} • {it.durationDays} days (Qty: {it.quantity})</span>
                    </div>
                    {it.instructions && <span className="text-ink-muted">{it.instructions}</span>}
                  </div>
                ))}
              </div>
              {rx.notes && <p className="mt-2 text-ink-muted">Instructions: {rx.notes}</p>}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}

export function PatientDiagnosticsReportsModule() {
  const { addToast } = useToast();
  const [data, setData] = useState({ labOrders: [], radiologyOrders: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    erpService
      .getPatientDiagnosticReports()
      .then((res) => setData(res || { labOrders: [], radiologyOrders: [] }))
      .catch((err) => addToast(err.message || 'Unable to load diagnostic reports.', 'error'))
      .finally(() => setLoading(false));
  }, [addToast]);

  return (
    <div className="space-y-6">
      <Card
        title="Laboratory Test Orders & Verified Reports"
        action={<Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print Reports</Button>}
      >
        {loading ? (
          <p className="text-xs text-ink-muted">Loading laboratory reports...</p>
        ) : data.labOrders.length === 0 ? (
          <p className="text-xs text-ink-muted">No laboratory tests ordered yet.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {data.labOrders.map((lab) => (
              <div key={lab.id} className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold flex items-center gap-1.5"><FlaskConical className="h-4 w-4 text-brand" /> {lab.testName} ({lab.orderNo})</span>
                  <div className="flex items-center gap-2">
                    {lab.isCritical && <Badge tone="rose">Critical Flag</Badge>}
                    <Badge tone={lab.status === 'APPROVED' || lab.status === 'VERIFIED' ? 'teal' : 'amber'}>{lab.status}</Badge>
                  </div>
                </div>
                <p className="mt-1 text-ink-muted">
                  Ordered: {formatDateTime(lab.orderedAt)} · Sample: {lab.sampleCollection?.status || lab.status} · Result:{' '}
                  <strong>{lab.results?.[0]?.resultValue || lab.resultValue || 'Pending verification'}</strong>
                  {lab.results?.[0]?.referenceRange
                    ? ` (Ref: ${lab.results[0].referenceRange} ${lab.results[0].unit || ''})`
                    : lab.items?.[0]?.test?.referenceRange
                      ? ` (Ref: ${lab.items[0].test.referenceRange} ${lab.items[0].test.unit || ''})`
                      : ''}
                </p>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Radiology & Diagnostic Imaging Reports">
        {data.radiologyOrders.length === 0 ? (
          <p className="text-xs text-ink-muted">No radiology scans ordered yet.</p>
        ) : (
          <div className="space-y-2.5 text-xs">
            {data.radiologyOrders.map((rad) => (
              <div key={rad.id} className="rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div className="flex justify-between font-bold">
                  <span>{rad.modality}: {rad.studyName} ({rad.orderNo})</span>
                  <Badge tone={rad.status === 'APPROVED' ? 'teal' : 'amber'}>{rad.status}</Badge>
                </div>
                <p className="mt-1 text-ink-muted">Findings: {rad.report?.findings || rad.findings || 'Report processing'}</p>
                {rad.report?.impression && (
                  <p className="mt-1 font-medium text-tealclinical">Impression: {rad.report.impression}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function PatientBillingPortalModule() {
  const { addToast } = useToast();
  const [invoices, setInvoices] = useState([]);
  const [receipts, setReceipts] = useState([]);
  const [claims, setClaims] = useState([]);
  const [refunds, setRefunds] = useState({ requests: [], processed: [] });
  const [payInv, setPayInv] = useState(null);
  const [method, setMethod] = useState('UPI');
  const [txRef, setTxRef] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const [invs, rcps, clRes, rfRes] = await Promise.all([
        erpService.listInvoices(),
        erpService.listReceipts(),
        erpService.listClaims(),
        erpService.listRefunds(),
      ]);
      setInvoices(invs || []);
      setReceipts(rcps || []);
      setClaims(clRes?.claims || []);
      setRefunds(rfRes || { requests: [], processed: [] });
    } catch (err) {
      addToast(err.message || 'Unable to load your billing & payment records.', 'error');
    }
  }, [addToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handlePayOnline = async (e) => {
    e.preventDefault();
    if (!payInv) return;
    setSaving(true);
    try {
      const bal = payInv.outstandingBalance ?? Math.max(0, Number(payInv.totalAmount) - Number(payInv.paidAmount));
      const res = await erpService.recordPayment({
        invoiceId: payInv.id,
        amount: Number(bal),
        method,
        transactionRef: txRef || `PAT-GW-${Date.now().toString().slice(-6)}`,
        idempotencyKey: `pat-${payInv.id}-${Date.now()}`,
      });
      addToast(res.message || 'Bill paid & receipt issued.', 'success');
      setPayInv(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Payment failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="My Invoices & Outstanding Balances" className="lg:col-span-7">
          {invoices.length === 0 ? (
            <p className="text-xs text-ink-muted">No invoices found for your account.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {invoices.map((inv) => {
                const balance = inv.outstandingBalance ?? Math.max(0, Number(inv.totalAmount) - Number(inv.paidAmount));
                return (
                  <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                    <div>
                      <p className="font-mono font-bold">{inv.invoiceNo}</p>
                      <p className="text-ink-muted">
                        Total {formatCurrency(inv.totalAmount)} · Paid {formatCurrency(inv.paidAmount)} · Balance <strong>{formatCurrency(balance)}</strong>
                      </p>
                      {Array.isArray(inv.lineItems?.items) && inv.lineItems.items.length > 0 && (
                        <p className="mt-0.5 text-[11px] text-ink-muted">
                          Items: {inv.lineItems.items.map((it) => `${it.description || it.name} (${formatCurrency(it.amount ?? it.unitPrice ?? 0)})`).join(' · ')}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={inv.status === 'PAID' ? 'teal' : 'amber'}>{inv.effectiveStatus || inv.status}</Badge>
                      {balance > 0 && inv.status !== 'CANCELLED' && (
                        <Button size="sm" icon={CreditCard} onClick={() => { setPayInv(inv); setTxRef(`UPI-${Date.now().toString().slice(-6)}`); }}>
                          Pay {formatCurrency(balance)}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card title="Official Payment Receipts" action={<Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>Print Receipts</Button>} className="lg:col-span-5">
          {receipts.length === 0 ? (
            <p className="text-xs text-ink-muted">No payment receipts recorded yet.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {receipts.map((r) => (
                <div key={r.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                  <div>
                    <p className="font-mono font-bold">{r.receiptNo}</p>
                    <p className="text-[11px] text-ink-muted">{r.method} · Ref {r.transactionRef}</p>
                  </div>
                  <span className="font-bold text-tealclinical">{formatCurrency(r.amountReceived)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title="My Insurance Claims Status">
          {claims.length === 0 ? (
            <p className="text-xs text-ink-muted">No insurance claims filed for your bills.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {claims.map((c) => (
                <div key={c.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                  <span>{c.provider?.name} · {c.policyNumber} ({formatCurrency(c.claimedAmount)})</span>
                  <Badge tone="brand">{c.displayStatus || c.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title="My Refund Status">
          {refunds.requests.length === 0 && refunds.processed.length === 0 ? (
            <p className="text-xs text-ink-muted">No refund requests or credits on your account.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {refunds.requests.map((rf) => (
                <div key={rf.id} className="flex justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                  <span>{rf.refundNo} ({rf.invoiceNo}) — {formatCurrency(rf.amount)}</span>
                  <Badge tone={rf.status === 'APPROVED' ? 'teal' : 'amber'}>{rf.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal isOpen={Boolean(payInv)} onClose={() => setPayInv(null)} title="Pay Hospital Bill Online">
        {payInv && (
          <form onSubmit={handlePayOnline} className="space-y-3 text-xs">
            <div className="rounded-lg bg-surface-section p-3 dark:bg-slate-800">
              <p className="font-bold">{payInv.invoiceNo}</p>
              <p>Amount Due: <strong>{formatCurrency(payInv.outstandingBalance ?? Math.max(0, Number(payInv.totalAmount) - Number(payInv.paidAmount)))}</strong></p>
            </div>
            <div>
              <label className="mb-1 block font-medium">Payment Method (Gateway Ref Only)</label>
              <select className="h-10 w-full rounded-lg border border-surface-border px-3 dark:border-slate-700 dark:bg-[#0B1320]" value={method} onChange={(e) => setMethod(e.target.value)}>
                <option value="UPI">UPI</option>
                <option value="NET_BANKING">NET_BANKING</option>
                <option value="DEBIT_CARD">DEBIT_CARD</option>
                <option value="CREDIT_CARD">CREDIT_CARD</option>
              </select>
            </div>
            <Input label="UPI / Gateway Reference ID" required value={txRef} onChange={(e) => setTxRef(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPayInv(null)}>Cancel</Button>
              <Button type="submit" loading={saving} icon={Receipt}>Complete Payment</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function PatientNotificationsModule() {
  const { addToast } = useToast();
  const [notifications, setNotifications] = useState([]);
  const [prefs, setPrefs] = useState({ appointmentReminders: true, queueAlerts: true, reportReady: true, billingAlerts: true });
  const [fbForm, setFbForm] = useState({ authorName: '', department: 'General Medicine', rating: 5, comment: '' });
  const [saving, setSaving] = useState(false);

  const loadNotifs = useCallback(() => {
    erpService
      .listPatientNotifications()
      .then((list) => setNotifications(list || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadNotifs();
  }, [loadNotifs]);

  const handleMarkRead = async (id) => {
    try {
      await erpService.markNotificationRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      addToast('Notification marked as read.', 'info');
    } catch (err) {
      addToast(err.message || 'Unable to update notification.', 'error');
    }
  };

  const handleFeedback = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.submitPublicFeedback(fbForm);
      addToast('Thank you! Your hospital feedback has been submitted.', 'success');
      setFbForm({ ...fbForm, comment: '' });
    } catch (err) {
      addToast(err.message || 'Feedback submission failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <Card title={`Patient Notifications (${notifications.filter((n) => !n.isRead).length} unread)`} className="lg:col-span-7">
        {notifications.length === 0 ? (
          <p className="text-xs text-ink-muted">No notifications right now.</p>
        ) : (
          <div className="space-y-2 text-xs">
            {notifications.map((n) => (
              <div key={n.id} className={`flex flex-wrap items-start justify-between gap-2 rounded-lg border p-3 ${n.isRead ? 'border-surface-border opacity-75 dark:border-slate-800' : 'border-tealclinical/40 bg-[#F0FDFA]/50 dark:border-emerald-900/40 dark:bg-emerald-950/20'}`}>
                <div className="flex gap-2">
                  <Bell className="mt-0.5 h-4 w-4 text-tealclinical" />
                  <div>
                    <p className="font-bold">{n.title}</p>
                    <p className="text-ink-muted">{n.message}</p>
                    <span className="text-[10px] text-ink-muted">{formatDateTime(n.createdAt)}</span>
                  </div>
                </div>
                {n.isRead ? (
                  <Badge tone="neutral">Read</Badge>
                ) : (
                  <Button size="sm" variant="outline" onClick={() => handleMarkRead(n.id)}>Mark Read</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <div className="space-y-6 lg:col-span-5">
        <Card title="Notification Preferences">
          <div className="space-y-2 text-xs">
            {[
              { key: 'appointmentReminders', label: 'Appointment Reminders' },
              { key: 'queueAlerts', label: 'Live Token & Queue Updates' },
              { key: 'reportReady', label: 'Lab & Radiology Report Availability' },
              { key: 'billingAlerts', label: 'Prescription & Billing Alerts' },
            ].map((item) => (
              <label key={item.key} className="flex cursor-pointer items-center justify-between rounded-lg border border-surface-border px-3 py-2 dark:border-slate-800">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={prefs[item.key]}
                  onChange={(e) => {
                    setPrefs((p) => ({ ...p, [item.key]: e.target.checked }));
                    addToast(`Preference updated: ${item.label}`, 'info');
                  }}
                />
              </label>
            ))}
          </div>
        </Card>

        <Card title="Submit Patient Feedback">
          <form onSubmit={handleFeedback} className="space-y-3">
            <Input label="Your Name" required value={fbForm.authorName} onChange={(e) => setFbForm({ ...fbForm, authorName: e.target.value })} placeholder="Aarav Sharma" />
            <Input label="Department Visited" required value={fbForm.department} onChange={(e) => setFbForm({ ...fbForm, department: e.target.value })} />
            <Input label="Rating (1-5)" type="number" min={1} max={5} value={fbForm.rating} onChange={(e) => setFbForm({ ...fbForm, rating: Number(e.target.value) })} />
            <Input label="Feedback / Experience" required value={fbForm.comment} onChange={(e) => setFbForm({ ...fbForm, comment: e.target.value })} placeholder="Doctor explained diagnosis clearly and queue was smooth..." />
            <Button type="submit" loading={saving} icon={Star} className="w-full">Submit Feedback</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
