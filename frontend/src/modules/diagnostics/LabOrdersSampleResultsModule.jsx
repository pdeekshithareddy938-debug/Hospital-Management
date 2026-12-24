import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  FlaskConical,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Syringe,
  XCircle,
} from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatDateOnly, formatDateTime } from '../../utilities/formatters';

function getLabStageTone(stage) {
  if (stage === 'RELEASED' || stage === 'APPROVED') return 'teal';
  if (stage === 'CRITICAL' || stage === 'SAMPLE_REJECTED' || stage === 'CANCELLED') return 'rose';
  if (stage === 'AWAITING_VALIDATION' || stage === 'COMPLETED' || stage === 'VERIFIED') return 'brand';
  return 'amber';
}

export function LabOrdersSampleResultsModule() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [patients, setPatients] = useState([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Modals
  const [openOrderModal, setOpenOrderModal] = useState(false);
  const [orderForm, setOrderForm] = useState({ patientId: '', testCodes: [], priority: 'ROUTINE', clinicalNotes: '' });
  const [sampleTarget, setSampleTarget] = useState(null);
  const [sampleForm, setSampleForm] = useState({ action: 'COLLECT', sampleType: 'BLOOD', rejectionReason: '' });
  const [resultTarget, setResultTarget] = useState(null);
  const [resultRows, setResultRows] = useState([]);
  const [resultMeta, setResultMeta] = useState({ notes: '', documentRef: '', submitForValidation: true });
  const [validateTarget, setValidateTarget] = useState(null);
  const [validateNotes, setValidateNotes] = useState('');
  const [reportOrder, setReportOrder] = useState(null);

  const role = user?.role;
  const isPatient = ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'].includes(role);
  const canOrder = ['SUPER_ADMIN', 'DOCTOR', 'LAB_TECHNICIAN'].includes(role);
  const canSample = ['SUPER_ADMIN', 'LAB_TECHNICIAN', 'NURSE'].includes(role);
  const canEnterResults = ['SUPER_ADMIN', 'LAB_TECHNICIAN'].includes(role);
  const canValidate = ['SUPER_ADMIN', 'LAB_TECHNICIAN'].includes(role);
  const canAckCritical = ['SUPER_ADMIN', 'DOCTOR'].includes(role);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [res, pList] = await Promise.all([
        erpService.listLabOrders({ ...(q ? { q } : {}), ...(statusFilter ? { status: statusFilter } : {}) }),
        canOrder ? erpService.listPatients().catch(() => []) : Promise.resolve([]),
      ]);
      setOrders(res?.orders || []);
      setCatalog(res?.catalog || []);
      if (pList?.length) {
        setPatients(pList);
        setOrderForm((p) => ({ ...p, patientId: p.patientId || pList[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load laboratory requests.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, canOrder, q, statusFilter]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleTestCode = (code) => {
    setOrderForm((p) => {
      const exists = p.testCodes.includes(code);
      return { ...p, testCodes: exists ? p.testCodes.filter((c) => c !== code) : [...p.testCodes, code] };
    });
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!orderForm.testCodes.length) {
      addToast('Select at least one test from the laboratory catalogue.', 'error');
      return;
    }
    setSaving(true);
    try {
      await erpService.createLabOrder({
        patientId: orderForm.patientId,
        testCodes: orderForm.testCodes,
        priority: orderForm.priority,
        clinicalNotes: orderForm.clinicalNotes,
      });
      addToast('Laboratory test request created & synced with billing.', 'success');
      setOpenOrderModal(false);
      setOrderForm((p) => ({ ...p, testCodes: [], clinicalNotes: '' }));
      loadData();
    } catch (err) {
      addToast(err.message || 'Unable to create lab order.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSampleSubmit = async (e) => {
    e.preventDefault();
    if (!sampleTarget) return;
    setSaving(true);
    try {
      const res = await erpService.handleLabSample(sampleTarget.id, sampleForm);
      addToast(res?.message || 'Specimen status updated.', 'success');
      setSampleTarget(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Specimen action failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openResultModal = (order) => {
    const baseItems = order.items?.length
      ? order.items.map((it) => ({
          parameterName: it.testName,
          resultValue: '',
          unit: it.test?.unit || '',
          referenceRange: it.test?.referenceRange || order.referenceRange || '',
          isCritical: false,
        }))
      : [
          {
            parameterName: order.testName,
            resultValue: order.resultValue || '',
            unit: '',
            referenceRange: order.referenceRange || '',
            isCritical: false,
          },
        ];
    setResultRows(baseItems);
    setResultMeta({ notes: '', documentRef: '', submitForValidation: true });
    setResultTarget(order);
  };

  const handleSubmitResults = async (e) => {
    e.preventDefault();
    if (!resultTarget) return;
    setSaving(true);
    try {
      await erpService.enterLabResults(resultTarget.id, {
        results: resultRows,
        notes: resultMeta.notes || null,
        documentRef: resultMeta.documentRef || null,
        submitForValidation: resultMeta.submitForValidation,
      });
      addToast('Test observations saved and queued for pathologist verification.', 'success');
      setResultTarget(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to record lab results.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleValidateAction = async (action) => {
    if (!validateTarget) return;
    setSaving(true);
    try {
      await erpService.validateOrReleaseLabReport(validateTarget.id, { action, notes: validateNotes });
      addToast(`Lab report action "${action}" completed.`, 'success');
      setValidateTarget(null);
      setValidateNotes('');
      loadData();
    } catch (err) {
      addToast(err.message || 'Validation action failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAckCritical = async (orderId) => {
    try {
      await erpService.acknowledgeCriticalLabAlert(orderId);
      addToast('Critical result acknowledged.', 'success');
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to acknowledge critical alert.', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Laboratory Requests, Specimen Tracking & Results"
        subtitle="End-to-end sample chain of custody, structured test entry, pathologist validation, and official reports"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Order #, barcode, patient..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-8 rounded-lg border border-surface-border bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              <option value="">All Statuses</option>
              <option value="ORDERED">Requested</option>
              <option value="SAMPLE_COLLECTED">Sample Collected</option>
              <option value="PROCESSING">Processing</option>
              <option value="AWAITING_VALIDATION">Awaiting Validation</option>
              <option value="APPROVED">Released</option>
            </select>
            <Button size="sm" variant="outline" icon={RefreshCw} onClick={loadData}>Refresh</Button>
            {canOrder && (
              <Button size="sm" icon={Plus} onClick={() => setOpenOrderModal(true)}>
                Request Lab Test
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-3">
          {loading ? (
            <p className="py-6 text-center text-xs text-ink-muted">Loading laboratory queue...</p>
          ) : orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">No laboratory orders match your filter.</p>
          ) : (
            orders.map((order) => {
              const stage = order.workflow?.stage || order.status;
              const isReleased = order.status === 'APPROVED' || Boolean(order.releasedAt);
              const sample = order.sampleCollection;
              return (
                <div
                  key={order.id}
                  className="rounded-xl border border-surface-border p-4 transition-colors hover:border-brand/40 dark:border-slate-800"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand">{order.orderNo}</span>
                        <span className="text-sm font-bold text-ink-heading dark:text-white">{order.testName}</span>
                        <Badge tone={order.priority === 'STAT' ? 'rose' : order.priority === 'URGENT' ? 'amber' : 'neutral'}>
                          {order.priority}
                        </Badge>
                        <Badge tone={getLabStageTone(stage)}>{stage}</Badge>
                        {order.isCritical && !isPatient && <Badge tone="rose">CRITICAL VALUE</Badge>}
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Patient: <strong>{order.patient?.firstName} {order.patient?.lastName}</strong> ({order.patient?.mrn}) · Ordered by:{' '}
                        {order.requestingDoctorName || 'Attending Physician'} · {formatDateTime(order.orderedAt)}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Sample Barcode: <span className="font-mono font-semibold">{sample?.barcode || order.barcode}</span> · Specimen:{' '}
                        <strong>{sample?.status || 'Awaiting Collection'}</strong>
                        {sample?.collectedBy ? ` (by ${sample.collectedBy})` : ''}
                        {order.workflow?.sampleRejectionReason ? ` · Rejection Note: ${order.workflow.sampleRejectionReason}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canSample && !isReleased && order.status !== 'CANCELLED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          icon={Syringe}
                          onClick={() => {
                            setSampleTarget(order);
                            setSampleForm({
                              action: sample?.status === 'REJECTED' ? 'RECOLLECT' : 'COLLECT',
                              sampleType: sample?.sampleType || 'BLOOD',
                              rejectionReason: '',
                            });
                          }}
                        >
                          {sample?.status === 'COLLECTED' ? 'Manage Sample' : 'Collect Sample'}
                        </Button>
                      )}
                      {canEnterResults && !isReleased && order.status !== 'CANCELLED' && (
                        <Button size="sm" variant="outline" icon={ClipboardCheck} onClick={() => openResultModal(order)}>
                          Enter Results
                        </Button>
                      )}
                      {canValidate && !isReleased && (order.results?.length > 0 || order.resultValue) && (
                        <Button size="sm" variant="navy" icon={ShieldCheck} onClick={() => setValidateTarget(order)}>
                          Validate / Release
                        </Button>
                      )}
                      {canAckCritical && order.isCritical && !order.criticalAckBy && (
                        <Button size="sm" variant="danger" icon={AlertTriangle} onClick={() => handleAckCritical(order.id)}>
                          Ack Critical
                        </Button>
                      )}
                      {(!isPatient || isReleased) && (order.results?.length > 0 || order.resultValue || isReleased) && (
                        <Button size="sm" variant="outline" icon={FileText} onClick={() => setReportOrder(order)}>
                          Official Report
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </Card>

      {/* Request Lab Test Modal */}
      <Modal isOpen={openOrderModal} onClose={() => setOpenOrderModal(false)} title="Doctor Laboratory Investigation Request">
        <form onSubmit={handleCreateOrder} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Patient</label>
            <select
              value={orderForm.patientId}
              onChange={(e) => setOrderForm((p) => ({ ...p, patientId: e.target.value }))}
              className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              required
            >
              {patients.map((pt) => (
                <option key={pt.id} value={pt.id}>{pt.mrn} — {pt.firstName} {pt.lastName}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Select Tests / Package ({orderForm.testCodes.length} selected)</label>
            <div className="max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-surface-border p-2.5 text-xs dark:border-slate-700">
              {catalog.filter((c) => c.isActive !== false).map((c) => (
                <label key={c.code} className="flex items-center justify-between gap-2 cursor-pointer rounded px-2 py-1 hover:bg-surface-section dark:hover:bg-slate-800">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={orderForm.testCodes.includes(c.code)}
                      onChange={() => toggleTestCode(c.code)}
                    />
                    <span className="font-mono text-brand">{c.code}</span> {c.name}
                  </span>
                  <span className="text-ink-muted">₹{Number(c.price)}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Priority</label>
              <select
                value={orderForm.priority}
                onChange={(e) => setOrderForm((p) => ({ ...p, priority: e.target.value }))}
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                <option value="ROUTINE">Routine</option>
                <option value="URGENT">Urgent</option>
                <option value="STAT">STAT (Immediate)</option>
              </select>
            </div>
            <Input
              label="Clinical Notes / Instructions"
              value={orderForm.clinicalNotes}
              onChange={(e) => setOrderForm((p) => ({ ...p, clinicalNotes: e.target.value }))}
              placeholder="Fasting / suspected infection..."
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenOrderModal(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={FlaskConical}>Place Lab Request</Button>
          </div>
        </form>
      </Modal>

      {/* Sample Collection Modal */}
      <Modal isOpen={Boolean(sampleTarget)} onClose={() => setSampleTarget(null)} title={`Specimen Chain of Custody · ${sampleTarget?.orderNo || ''}`}>
        <form onSubmit={handleSampleSubmit} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Action</label>
            <select
              value={sampleForm.action}
              onChange={(e) => setSampleForm((p) => ({ ...p, action: e.target.value }))}
              className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              <option value="COLLECT">Collect Specimen & Generate Barcode</option>
              <option value="RECOLLECT">Recollect Specimen</option>
              <option value="REJECT">Reject Specimen (Hemolyzed / Insufficient)</option>
              <option value="SCHEDULE">Schedule Collection</option>
            </select>
          </div>
          <Input
            label="Specimen Type"
            value={sampleForm.sampleType}
            onChange={(e) => setSampleForm((p) => ({ ...p, sampleType: e.target.value }))}
            placeholder="BLOOD / SERUM / URINE"
          />
          {sampleForm.action === 'REJECT' && (
            <Input
              label="Rejection Reason (Required)"
              value={sampleForm.rejectionReason}
              onChange={(e) => setSampleForm((p) => ({ ...p, rejectionReason: e.target.value }))}
              placeholder="Insufficient volume / hemolyzed sample"
              required
            />
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSampleTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={Syringe}>Update Specimen</Button>
          </div>
        </form>
      </Modal>

      {/* Technician Result Entry Modal */}
      <Modal isOpen={Boolean(resultTarget)} onClose={() => setResultTarget(null)} title={`Enter Lab Observations · ${resultTarget?.orderNo || ''}`}>
        <form onSubmit={handleSubmitResults} className="space-y-3">
          <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
            {resultRows.map((row, idx) => (
              <div key={`${row.parameterName}-${idx}`} className="rounded-xl border border-surface-border p-3 space-y-2 dark:border-slate-800">
                <p className="text-xs font-bold">{row.parameterName}</p>
                <div className="grid grid-cols-3 gap-2">
                  <Input
                    label="Result Value"
                    value={row.resultValue}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResultRows((prev) => prev.map((r, i) => (i === idx ? { ...r, resultValue: val } : r)));
                    }}
                    placeholder="e.g. 13.8"
                    required
                  />
                  <Input
                    label="Unit"
                    value={row.unit}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResultRows((prev) => prev.map((r, i) => (i === idx ? { ...r, unit: val } : r)));
                    }}
                  />
                  <Input
                    label="Reference Range"
                    value={row.referenceRange}
                    onChange={(e) => {
                      const val = e.target.value;
                      setResultRows((prev) => prev.map((r, i) => (i === idx ? { ...r, referenceRange: val } : r)));
                    }}
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-rose-600 font-medium">
                  <input
                    type="checkbox"
                    checked={row.isCritical}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setResultRows((prev) => prev.map((r, i) => (i === idx ? { ...r, isCritical: checked } : r)));
                    }}
                  />
                  Flag Critical / Panic Result (Notify Physician Immediately)
                </label>
              </div>
            ))}
          </div>
          <Input
            label="Attachment Reference (.pdf, .png, .jpg, .dcm)"
            value={resultMeta.documentRef}
            onChange={(e) => setResultMeta((p) => ({ ...p, documentRef: e.target.value }))}
            placeholder="LAB-REPORT-2026.pdf"
          />
          <Input
            label="Technician Processing Notes"
            value={resultMeta.notes}
            onChange={(e) => setResultMeta((p) => ({ ...p, notes: e.target.value }))}
            placeholder="Analyzed on automated hematology analyzer"
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setResultTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={CheckCircle2}>Save & Submit for Validation</Button>
          </div>
        </form>
      </Modal>

      {/* Supervisor Validate / Release Modal */}
      <Modal isOpen={Boolean(validateTarget)} onClose={() => setValidateTarget(null)} title={`Pathologist Review · ${validateTarget?.orderNo || ''}`}>
        <div className="space-y-3 text-xs">
          <p className="text-ink-muted">
            Patient: <strong>{validateTarget?.patient?.firstName} {validateTarget?.patient?.lastName}</strong> · Test:{' '}
            <strong>{validateTarget?.testName}</strong> · Result: <strong>{validateTarget?.resultValue}</strong>
          </p>
          <Input
            label="Supervisor Review / Correction Notes"
            value={validateNotes}
            onChange={(e) => setValidateNotes(e.target.value)}
            placeholder="Verified against quality control checks..."
          />
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="danger" loading={saving} icon={XCircle} onClick={() => handleValidateAction('REQUEST_CORRECTION')}>
              Request Correction
            </Button>
            <Button variant="outline" loading={saving} onClick={() => handleValidateAction('VALIDATE')}>
              Verify (Hold Release)
            </Button>
            <Button variant="primary" loading={saving} icon={ShieldCheck} onClick={() => handleValidateAction('RELEASE')}>
              Approve & Release Report
            </Button>
          </div>
        </div>
      </Modal>

      {/* Printable Official Laboratory Report Modal */}
      <Modal isOpen={Boolean(reportOrder)} onClose={() => setReportOrder(null)} title="Official MICRO360 Laboratory Report">
        {reportOrder && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-surface-border bg-surface-section p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-bold text-navy dark:text-white">MICRO360 Multi-Speciality Hospital</p>
                  <p className="text-[11px] text-ink-muted">NABL-Aligned Clinical Diagnostics & Pathology Department</p>
                </div>
                <Badge tone={reportOrder.status === 'APPROVED' ? 'teal' : 'amber'}>{reportOrder.status}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-surface-border pt-2 dark:border-slate-800">
                <p>Patient: <strong>{reportOrder.patient?.firstName} {reportOrder.patient?.lastName}</strong></p>
                <p>MRN: <strong className="font-mono">{reportOrder.patient?.mrn}</strong></p>
                <p>Order #: <strong className="font-mono">{reportOrder.orderNo}</strong></p>
                <p>Referring Doctor: <strong>{reportOrder.requestingDoctorName || 'Physician'}</strong></p>
                <p>Specimen Barcode: <strong className="font-mono">{reportOrder.sampleCollection?.barcode || reportOrder.barcode}</strong></p>
                <p>Report Date: <strong>{formatDateOnly(reportOrder.releasedAt || reportOrder.reportedAt || reportOrder.orderedAt)}</strong></p>
              </div>
            </div>

            <table className="w-full text-left text-xs border border-surface-border dark:border-slate-800">
              <thead>
                <tr className="bg-surface-section text-[11px] uppercase text-ink-muted dark:bg-slate-900">
                  <th className="p-2">Parameter</th>
                  <th className="p-2">Observed Value</th>
                  <th className="p-2">Unit</th>
                  <th className="p-2">Reference Range</th>
                  <th className="p-2">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-border dark:divide-slate-800">
                {(reportOrder.results?.length ? reportOrder.results : [{ parameterName: reportOrder.testName, resultValue: reportOrder.resultValue, unit: '', referenceRange: reportOrder.referenceRange || '-', isCritical: reportOrder.isCritical }]).map((r, i) => (
                  <tr key={r.id || i}>
                    <td className="p-2 font-medium">{r.parameterName}</td>
                    <td className={`p-2 font-bold ${r.isCritical ? 'text-rose-600' : ''}`}>{r.resultValue || 'Pending'}</td>
                    <td className="p-2">{r.unit || '-'}</td>
                    <td className="p-2">{r.referenceRange || '-'}</td>
                    <td className="p-2">{r.isCritical ? <Badge tone="rose">CRITICAL</Badge> : <Badge tone="teal">Normal / Checked</Badge>}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="text-[11px] text-ink-muted flex flex-wrap justify-between gap-2">
              <span>Processed By: <strong>{reportOrder.technicianName || 'Lab Technician'}</strong></span>
              <span>Verified By: <strong>{reportOrder.workflow?.validatedBy || reportOrder.technicianName || 'Pathology Reviewer'}</strong></span>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>
                Print / Save PDF Report
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
