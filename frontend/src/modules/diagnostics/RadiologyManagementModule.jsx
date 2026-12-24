import { useCallback, useEffect, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Scan,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { erpService } from '../../services/erpService';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatCurrency, formatDateOnly, formatDateTime } from '../../utilities/formatters';

export function RadiologyDashboardAndCatalog({ mode = 'dashboard' }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [dash, setDash] = useState(null);
  const [catalog, setCatalog] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openSvc, setOpenSvc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [svcForm, setSvcForm] = useState({
    code: '',
    name: '',
    modality: 'XRAY',
    category: 'Radiography',
    description: '',
    price: 1200,
    preparation: '',
    turnaroundHours: 4,
    isActive: true,
  });

  const canManage = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RADIOLOGIST'].includes(user?.role);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c] = await Promise.all([
        mode === 'dashboard' ? erpService.getRadiologyDashboard() : Promise.resolve(null),
        erpService.listImagingCatalog(),
      ]);
      if (d) setDash(d);
      setCatalog(c || []);
    } catch (err) {
      addToast(err.message || 'Unable to load radiology data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, mode]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveCatalog = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.upsertImagingCatalogItem({
        ...svcForm,
        price: Number(svcForm.price),
        turnaroundHours: Number(svcForm.turnaroundHours),
      });
      addToast(`Imaging service ${svcForm.code} saved.`, 'success');
      setOpenSvc(false);
      load();
    } catch (err) {
      addToast(err.message || 'Unable to save imaging service.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'catalog') {
    return (
      <Card
        title={`Imaging Service Catalogue (${catalog.length})`}
        subtitle="Configurable X-Ray, CT, MRI, Ultrasound, and Doppler pricing, preparation instructions, and reporting SLA"
        action={
          canManage && (
            <Button
              size="sm"
              icon={Plus}
              onClick={() => {
                setSvcForm({
                  code: '',
                  name: '',
                  modality: 'CT',
                  category: 'Computed Tomography',
                  description: '',
                  price: 4500,
                  preparation: 'Fasting 4 hours',
                  turnaroundHours: 4,
                  isActive: true,
                });
                setOpenSvc(true);
              }}
            >
              Add Imaging Service
            </Button>
          )
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-surface-border text-[11px] uppercase text-ink-muted dark:border-slate-800">
                <th className="py-2 pr-3">Code</th>
                <th className="py-2 pr-3">Modality</th>
                <th className="py-2 pr-3">Service Name</th>
                <th className="py-2 pr-3">Preparation</th>
                <th className="py-2 pr-3">Reporting TAT</th>
                <th className="py-2 pr-3">Price</th>
                <th className="py-2 pr-3">Status</th>
                {canManage && <th className="py-2 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-border dark:divide-slate-800">
              {catalog.map((svc) => (
                <tr key={svc.code}>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-brand">{svc.code}</td>
                  <td className="py-2.5 pr-3"><Badge tone="brand">{svc.modality}</Badge></td>
                  <td className="py-2.5 pr-3 font-semibold">{svc.name}</td>
                  <td className="py-2.5 pr-3 text-ink-muted">{svc.preparation || '-'}</td>
                  <td className="py-2.5 pr-3">{svc.turnaroundHours || 4}h</td>
                  <td className="py-2.5 pr-3 font-semibold">{formatCurrency(svc.price)}</td>
                  <td className="py-2.5 pr-3">
                    <Badge tone={svc.isActive !== false ? 'teal' : 'neutral'}>{svc.isActive !== false ? 'Active' : 'Inactive'}</Badge>
                  </td>
                  {canManage && (
                    <td className="py-2.5 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSvcForm({
                            code: svc.code,
                            name: svc.name,
                            modality: svc.modality,
                            category: svc.category || 'Radiology',
                            description: svc.description || '',
                            price: svc.price,
                            preparation: svc.preparation || '',
                            turnaroundHours: svc.turnaroundHours || 4,
                            isActive: svc.isActive !== false,
                          });
                          setOpenSvc(true);
                        }}
                      >
                        Configure
                      </Button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Modal isOpen={openSvc} onClose={() => setOpenSvc(false)} title="Configure Imaging Service">
          <form onSubmit={handleSaveCatalog} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="Service Code" value={svcForm.code} onChange={(e) => setSvcForm((p) => ({ ...p, code: e.target.value }))} placeholder="IMG-CT-CHEST" required />
              <div>
                <label className="mb-1 block text-xs font-medium">Modality</label>
                <select
                  value={svcForm.modality}
                  onChange={(e) => setSvcForm((p) => ({ ...p, modality: e.target.value }))}
                  className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                >
                  <option value="XRAY">XRAY</option>
                  <option value="ULTRASOUND">ULTRASOUND</option>
                  <option value="CT">CT</option>
                  <option value="MRI">MRI</option>
                  <option value="DOPPLER">DOPPLER</option>
                </select>
              </div>
            </div>
            <Input label="Service Name" value={svcForm.name} onChange={(e) => setSvcForm((p) => ({ ...p, name: e.target.value }))} required />
            <div className="grid grid-cols-3 gap-3">
              <Input label="Category" value={svcForm.category} onChange={(e) => setSvcForm((p) => ({ ...p, category: e.target.value }))} required />
              <Input label="Price (INR)" type="number" value={svcForm.price} onChange={(e) => setSvcForm((p) => ({ ...p, price: e.target.value }))} required />
              <Input label="TAT (hrs)" type="number" value={svcForm.turnaroundHours} onChange={(e) => setSvcForm((p) => ({ ...p, turnaroundHours: e.target.value }))} required />
            </div>
            <Input label="Patient Preparation Instructions" value={svcForm.preparation} onChange={(e) => setSvcForm((p) => ({ ...p, preparation: e.target.value }))} />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpenSvc(false)}>Cancel</Button>
              <Button type="submit" loading={saving} icon={Scan}>Save Imaging Service</Button>
            </div>
          </form>
        </Modal>
      </Card>
    );
  }

  const m = dash?.metrics || {};
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-ink-heading dark:text-white">Radiology & Imaging Operations</h3>
          <p className="text-xs text-ink-muted">Live imaging requests, modality room utilization, verification queue, and released reports</p>
        </div>
        <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={load}>Refresh</Button>
      </div>

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-4">
        {[
          { label: 'Total Requests', value: m.totalRequests ?? 0 },
          { label: 'Pending Scheduling', value: m.pendingAppointments ?? 0 },
          { label: 'Scheduled Scans', value: m.scheduledScans ?? 0 },
          { label: 'In Progress', value: m.inProgress ?? 0 },
          { label: 'Awaiting Verification', value: m.awaitingVerification ?? 0 },
          { label: 'Completed Reports', value: m.completedReports ?? 0 },
          { label: 'Daily Scans', value: m.dailyScans ?? 0 },
          { label: 'Monthly Scans', value: m.monthlyScans ?? 0 },
        ].map((k) => (
          <div key={k.label} className="rounded-xl border border-surface-border bg-white p-3.5 shadow-subtle dark:border-slate-800 dark:bg-[#0F1E33]">
            <p className="text-[11px] font-medium text-ink-muted">{k.label}</p>
            <p className="mt-1.5 text-2xl font-bold">{k.value}</p>
          </div>
        ))}
      </section>

      <Card title="Modality Workload Distribution" subtitle="Imaging requests grouped by diagnostic equipment type">
        {dash?.modalityChart?.length ? (
          <div className="h-52">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dash.modalityChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="modality" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <p className="py-8 text-center text-xs text-ink-muted">No radiology scans ordered yet.</p>
        )}
      </Card>
    </div>
  );
}

export function RadiologyWorkflowModule({ initialModality = '' }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [orders, setOrders] = useState([]);
  const [patients, setPatients] = useState([]);
  const [modality, setModality] = useState(initialModality);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openOrder, setOpenOrder] = useState(false);
  const [orderForm, setOrderForm] = useState({
    patientId: '',
    modality: initialModality || 'XRAY',
    studyName: '',
    bodyPart: '',
    clinicalIndication: '',
    instructions: '',
    priority: 'ROUTINE',
    scheduledSlot: '',
    equipmentCode: '',
  });
  const [scheduleTarget, setScheduleTarget] = useState(null);
  const [schedForm, setSchedForm] = useState({ action: 'CONFIRM', scheduledSlot: '', equipmentCode: '', preparation: '' });
  const [reportTarget, setReportTarget] = useState(null);
  const [wfForm, setWfForm] = useState({ status: 'APPROVED', findings: '', impression: '', documentRef: '', technicianName: '' });
  const [viewReport, setViewReport] = useState(null);

  const role = user?.role;
  const isPatient = ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'].includes(role);
  const canOrder = ['SUPER_ADMIN', 'DOCTOR', 'RADIOLOGIST'].includes(role);
  const canSchedule = ['SUPER_ADMIN', 'RADIOLOGIST', 'RECEPTIONIST'].includes(role);
  const canVerify = ['SUPER_ADMIN', 'RADIOLOGIST'].includes(role);

  useEffect(() => {
    setModality(initialModality || '');
  }, [initialModality]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [list, pList] = await Promise.all([
        erpService.listRadiologyOrders({ ...(modality ? { modality } : {}), ...(q ? { q } : {}) }),
        canOrder ? erpService.listPatients().catch(() => []) : Promise.resolve([]),
      ]);
      setOrders(list || []);
      if (pList?.length) {
        setPatients(pList);
        setOrderForm((p) => ({ ...p, patientId: p.patientId || pList[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load radiology studies.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, canOrder, modality, q]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createRadiologyOrder({
        ...orderForm,
        scheduledSlot: orderForm.scheduledSlot || null,
        equipmentCode: orderForm.equipmentCode || `${orderForm.modality}-UNIT-1`,
      });
      addToast('Radiology imaging request placed & synced with billing.', 'success');
      setOpenOrder(false);
      setOrderForm((p) => ({ ...p, studyName: '', bodyPart: '', clinicalIndication: '', instructions: '' }));
      load();
    } catch (err) {
      addToast(err.message || 'Failed to place imaging request.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSchedule = async (e) => {
    e.preventDefault();
    if (!scheduleTarget) return;
    setSaving(true);
    try {
      const res = await erpService.scheduleRadiologyStudy(scheduleTarget.id, schedForm);
      addToast(res?.message || 'Radiology appointment updated.', 'success');
      setScheduleTarget(null);
      load();
    } catch (err) {
      addToast(err.message || 'Scheduling error or equipment conflict.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleWorkflowSubmit = async (e) => {
    e.preventDefault();
    if (!reportTarget) return;
    setSaving(true);
    try {
      await erpService.updateRadiologyWorkflow(reportTarget.id, wfForm);
      addToast(`Radiology report saved (${wfForm.status}).`, 'success');
      setReportTarget(null);
      load();
    } catch (err) {
      addToast(err.message || 'Failed to update radiology report.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Radiology & Diagnostic Imaging Queue"
        subtitle="Scan requests, equipment slot scheduling without overlap, radiologist reporting, and official verified studies"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Order #, study, patient..."
                value={q}
                onChange={(e) => setQ(e.target.value)}
                className="h-8 rounded-lg border border-surface-border bg-white pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              />
            </div>
            <select
              value={modality}
              onChange={(e) => setModality(e.target.value)}
              className="h-8 rounded-lg border border-surface-border bg-white px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            >
              <option value="">All Modalities</option>
              <option value="XRAY">X-Ray</option>
              <option value="ULTRASOUND">Ultrasound</option>
              <option value="CT">CT Scan</option>
              <option value="MRI">MRI Scan</option>
              <option value="DOPPLER">Doppler</option>
            </select>
            <Button size="sm" variant="outline" icon={RefreshCw} onClick={load}>Refresh</Button>
            {canOrder && (
              <Button size="sm" icon={Plus} onClick={() => setOpenOrder(true)}>Request Imaging</Button>
            )}
          </div>
        }
      >
        <div className="space-y-3">
          {loading ? (
            <p className="py-6 text-center text-xs text-ink-muted">Loading imaging requests...</p>
          ) : orders.length === 0 ? (
            <p className="py-6 text-center text-xs text-ink-muted">No radiology orders found for this selection.</p>
          ) : (
            orders.map((ord) => {
              const isReleased = ord.status === 'APPROVED' || Boolean(ord.releasedAt);
              return (
                <div key={ord.id} className="rounded-xl border border-surface-border p-4 dark:border-slate-800">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-brand">{ord.orderNo}</span>
                        <Badge tone="brand">{ord.modality}</Badge>
                        <span className="text-sm font-bold text-ink-heading dark:text-white">{ord.studyName}</span>
                        <Badge tone={ord.status === 'APPROVED' ? 'teal' : ord.status === 'CANCELLED' ? 'rose' : 'amber'}>
                          {ord.status}
                        </Badge>
                      </div>
                      <p className="mt-1 text-xs text-ink-muted">
                        Patient: <strong>{ord.patient?.firstName} {ord.patient?.lastName}</strong> ({ord.patient?.mrn}) · Body Part:{' '}
                        {ord.bodyPart || 'Standard'} · Dr: {ord.requestingDoctorName || 'Physician'}
                      </p>
                      <p className="mt-1 text-[11px] text-ink-muted">
                        Equipment: <span className="font-mono">{ord.equipmentCode || `${ord.modality}-UNIT-1`}</span> · Scheduled:{' '}
                        <strong>{ord.scheduledSlot ? formatDateTime(ord.scheduledSlot) : 'Awaiting Slot'}</strong>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {canSchedule && !isReleased && ord.status !== 'CANCELLED' && (
                        <Button
                          size="sm"
                          variant="outline"
                          icon={CalendarClock}
                          onClick={() => {
                            setScheduleTarget(ord);
                            setSchedForm({
                              action: 'CONFIRM',
                              scheduledSlot: ord.scheduledSlot ? new Date(ord.scheduledSlot).toISOString().slice(0, 16) : '',
                              equipmentCode: ord.equipmentCode || `${ord.modality}-UNIT-1`,
                              preparation: ord.instructions || '',
                            });
                          }}
                        >
                          Schedule Slot
                        </Button>
                      )}
                      {canVerify && !isReleased && ord.status !== 'CANCELLED' && (
                        <Button
                          size="sm"
                          variant="navy"
                          icon={ShieldCheck}
                          onClick={() => {
                            setReportTarget(ord);
                            setWfForm({
                              status: 'APPROVED',
                              findings: ord.report?.findings || ord.findings || '',
                              impression: ord.report?.impression || '',
                              documentRef: ord.report?.documentRef || '',
                              technicianName: ord.technicianName || '',
                            });
                          }}
                        >
                          Report / Verify
                        </Button>
                      )}
                      {(!isPatient || isReleased) && (ord.report || ord.findings) && (
                        <Button size="sm" variant="outline" icon={FileText} onClick={() => setViewReport(ord)}>
                          Imaging Report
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

      {/* Doctor Request Imaging Modal */}
      <Modal isOpen={openOrder} onClose={() => setOpenOrder(false)} title="Doctor Imaging Study Request">
        <form onSubmit={handleCreate} className="space-y-3">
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
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Modality</label>
              <select
                value={orderForm.modality}
                onChange={(e) => setOrderForm((p) => ({ ...p, modality: e.target.value }))}
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                <option value="XRAY">X-Ray</option>
                <option value="ULTRASOUND">Ultrasound</option>
                <option value="CT">CT Scan</option>
                <option value="MRI">MRI Scan</option>
                <option value="DOPPLER">Doppler</option>
              </select>
            </div>
            <Input label="Body Part / Region" value={orderForm.bodyPart} onChange={(e) => setOrderForm((p) => ({ ...p, bodyPart: e.target.value }))} placeholder="Chest / Brain / Knee" />
          </div>
          <Input label="Study Name" value={orderForm.studyName} onChange={(e) => setOrderForm((p) => ({ ...p, studyName: e.target.value }))} placeholder="HRCT Chest Plain / Chest X-Ray PA" required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Clinical Indication" value={orderForm.clinicalIndication} onChange={(e) => setOrderForm((p) => ({ ...p, clinicalIndication: e.target.value }))} placeholder="Persistent cough / trauma" />
            <Input label="Preferred Slot (Optional)" type="datetime-local" value={orderForm.scheduledSlot} onChange={(e) => setOrderForm((p) => ({ ...p, scheduledSlot: e.target.value }))} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenOrder(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={Scan}>Submit Imaging Request</Button>
          </div>
        </form>
      </Modal>

      {/* Radiology Scheduling Modal */}
      <Modal isOpen={Boolean(scheduleTarget)} onClose={() => setScheduleTarget(null)} title={`Schedule Equipment Slot · ${scheduleTarget?.orderNo || ''}`}>
        <form onSubmit={handleSchedule} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Action</label>
              <select
                value={schedForm.action}
                onChange={(e) => setSchedForm((p) => ({ ...p, action: e.target.value }))}
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                <option value="CONFIRM">Confirm Slot</option>
                <option value="RESCHEDULE">Reschedule Slot</option>
                <option value="CANCEL">Cancel Study</option>
              </select>
            </div>
            <Input label="Equipment Unit" value={schedForm.equipmentCode} onChange={(e) => setSchedForm((p) => ({ ...p, equipmentCode: e.target.value }))} />
          </div>
          {schedForm.action !== 'CANCEL' && (
            <>
              <Input label="Scan Date & Time" type="datetime-local" value={schedForm.scheduledSlot} onChange={(e) => setSchedForm((p) => ({ ...p, scheduledSlot: e.target.value }))} required />
              <Input label="Patient Preparation Notes" value={schedForm.preparation} onChange={(e) => setSchedForm((p) => ({ ...p, preparation: e.target.value }))} placeholder="Fast 4 hours / remove metal" />
            </>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setScheduleTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={CalendarClock}>Apply Schedule</Button>
          </div>
        </form>
      </Modal>

      {/* Radiologist Reporting & Verification Modal */}
      <Modal isOpen={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title={`Radiology Interpretation · ${reportTarget?.orderNo || ''}`}>
        <form onSubmit={handleWorkflowSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Workflow Stage</label>
              <select
                value={wfForm.status}
                onChange={(e) => setWfForm((p) => ({ ...p, status: e.target.value }))}
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              >
                <option value="PROCESSING">Scan In Progress</option>
                <option value="VERIFIED">Verified (Hold Release)</option>
                <option value="APPROVED">Approve & Release Final Report</option>
              </select>
            </div>
            <Input label="Technician Name" value={wfForm.technicianName} onChange={(e) => setWfForm((p) => ({ ...p, technicianName: e.target.value }))} placeholder="MRI Technologist" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Imaging Findings</label>
            <textarea
              rows={3}
              value={wfForm.findings}
              onChange={(e) => setWfForm((p) => ({ ...p, findings: e.target.value }))}
              className="w-full rounded-lg border border-surface-border bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              placeholder="Detailed radiological observations..."
              required
            />
          </div>
          <Input label="Impression / Summary" value={wfForm.impression} onChange={(e) => setWfForm((p) => ({ ...p, impression: e.target.value }))} placeholder="Final diagnostic impression..." required />
          <Input label="DICOM / Scan Reference (.dcm, .pdf, .png, .jpg)" value={wfForm.documentRef} onChange={(e) => setWfForm((p) => ({ ...p, documentRef: e.target.value }))} placeholder="DICOM-STUDY-2026.dcm" />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={CheckCircle2}>Save & Update Workflow</Button>
          </div>
        </form>
      </Modal>

      {/* Printable Official Radiology Report Modal */}
      <Modal isOpen={Boolean(viewReport)} onClose={() => setViewReport(null)} title="Official MICRO360 Radiology Report">
        {viewReport && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-surface-border bg-surface-section p-3.5 dark:border-slate-800 dark:bg-slate-900/50">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-sm font-bold text-navy dark:text-white">MICRO360 Diagnostic Imaging Centre</p>
                  <p className="text-[11px] text-ink-muted">{viewReport.modality} · {viewReport.studyName}</p>
                </div>
                <Badge tone="teal">{viewReport.status}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-surface-border pt-2 dark:border-slate-800">
                <p>Patient: <strong>{viewReport.patient?.firstName} {viewReport.patient?.lastName}</strong> ({viewReport.patient?.mrn})</p>
                <p>Order #: <strong className="font-mono">{viewReport.orderNo}</strong></p>
                <p>Referring Doctor: <strong>{viewReport.requestingDoctorName || 'Physician'}</strong></p>
                <p>Report Date: <strong>{formatDateOnly(viewReport.releasedAt || viewReport.reportedAt || viewReport.orderedAt)}</strong></p>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
              <p><strong className="text-navy dark:text-white">Findings:</strong> {viewReport.report?.findings || viewReport.findings}</p>
              <p><strong className="text-navy dark:text-white">Impression:</strong> {viewReport.report?.impression || 'Verified by Radiology'}</p>
              <p className="text-[11px] text-ink-muted">
                Radiologist: <strong>{viewReport.report?.reportedBy || viewReport.radiologist || 'Consultant Radiologist'}</strong> · DICOM Ref:{' '}
                <span className="font-mono">{viewReport.report?.documentRef || viewReport.dicomStudyUid || '-'}</span>
              </p>
            </div>

            <div className="flex justify-end">
              <Button variant="outline" icon={Printer} onClick={() => window.print()}>Print / Save PDF</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
