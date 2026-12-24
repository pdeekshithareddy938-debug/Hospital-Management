import { useCallback, useEffect, useState } from 'react';
import {
  Ambulance,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Plus,
  RefreshCw,
  Scissors,
  ShieldCheck,
} from 'lucide-react';
import { erpService } from '../services/erpService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { formatDateTime } from '../utilities/formatters';
import { DepartmentStockPanel } from './inventory/DeptStockInvoicesAssetsModule';

export function OperationsOtAmbulanceModule({ kind = 'operation-theatre' }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [data, setData] = useState(null);
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [openOt, setOpenOt] = useState(false);
  const [otForm, setOtForm] = useState({ otCode: '', name: '', status: 'AVAILABLE' });
  const [openSurg, setOpenSurg] = useState(false);
  const [surgForm, setSurgForm] = useState({
    otId: '',
    patientId: '',
    procedureName: '',
    surgeonName: 'Dr. Elena Vance',
    anaesthetist: 'Dr. R. Subramanian',
    scheduledStart: '',
    consentVerified: true,
    otFee: 18500,
  });
  const [wfTarget, setWfTarget] = useState(null);
  const [wfForm, setWfForm] = useState({ status: 'IN_PROGRESS', checklistPassed: true, postOpNotes: '' });
  const [openAmb, setOpenAmb] = useState(false);
  const [ambForm, setAmbForm] = useState({ ambulanceId: '', callerName: '', pickupLocation: '', priority: 'EMERGENCY' });

  const canManageOt = ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'OT_MANAGER', 'DOCTOR', 'NURSE'].includes(user?.role);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [res, pts] = await Promise.all([
        kind === 'ambulance' ? erpService.listAmbulanceFleet() : erpService.listOperationTheatres(),
        kind === 'operation-theatre' ? erpService.listPatients().catch(() => []) : Promise.resolve([]),
      ]);
      setData(res);
      if (pts?.length) {
        setPatients(pts);
        setSurgForm((p) => ({ ...p, patientId: p.patientId || pts[0].id }));
      }
      if (res?.theatres?.[0]) {
        setSurgForm((p) => ({ ...p, otId: p.otId || res.theatres[0].id }));
      }
      if (res?.ambulances?.[0]) {
        setAmbForm((p) => ({ ...p, ambulanceId: p.ambulanceId || res.ambulances[0].id }));
      }
    } catch (err) {
      addToast(err.message || 'Unable to load operations data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast, kind]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveOt = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.upsertOperationTheatre(otForm);
      addToast(`Operation Theatre ${otForm.otCode} saved.`, 'success');
      setOpenOt(false);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to save OT suite.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleScheduleSurg = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.scheduleSurgery({ ...surgForm, otFee: Number(surgForm.otFee) });
      addToast('Surgery scheduled & synced with OT Billing.', 'success');
      setOpenSurg(false);
      setSurgForm((p) => ({ ...p, procedureName: '' }));
      loadAll();
    } catch (err) {
      addToast(err.message || 'Surgery scheduling conflict or error.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateSurg = async (e) => {
    e.preventDefault();
    if (!wfTarget) return;
    setSaving(true);
    try {
      await erpService.updateSurgeryWorkflow(wfTarget.id, wfForm);
      addToast(`Surgery transitioned to ${wfForm.status}.`, 'success');
      setWfTarget(null);
      loadAll();
    } catch (err) {
      addToast(err.message || 'Surgery workflow update failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDispatch = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.dispatchAmbulance(ambForm);
      addToast('Ambulance dispatched & tracking logged.', 'success');
      setOpenAmb(false);
      setAmbForm((p) => ({ ...p, callerName: '', pickupLocation: '' }));
      loadAll();
    } catch (err) {
      addToast(err.message || 'Ambulance dispatch failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCompleteDispatch = async (id) => {
    try {
      await erpService.completeAmbulanceDispatch(id);
      addToast('Ambulance returned to AVAILABLE status.', 'success');
      loadAll();
    } catch (err) {
      addToast(err.message || 'Failed to complete dispatch.', 'error');
    }
  };

  if (kind === 'ambulance') {
    const ambulances = data?.ambulances || [];
    const dispatches = data?.dispatches || [];
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><Ambulance className="h-6 w-6 text-rose-600" /> Ambulance Fleet & Emergency Dispatch</h1>
            <p className="text-xs text-ink-muted">Live ALS/BLS ambulance readiness, emergency pickup tickets, and turnaround status</p>
          </div>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadAll}>Refresh</Button>
            <Button size="sm" variant="danger" icon={Plus} onClick={() => setOpenAmb(true)}>Dispatch Ambulance</Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {ambulances.map((a) => (
            <Card key={a.id} title={a.vehicleNumber} subtitle={`${a.unitType} · Driver: ${a.driverName}`}>
              <Badge tone={a.status === 'AVAILABLE' ? 'teal' : 'rose'}>{a.status}</Badge>
            </Card>
          ))}
        </div>

        <Card title={`Active & Historical Dispatches (${dispatches.length})`}>
          <div className="space-y-2 text-xs">
            {dispatches.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                <div>
                  <p className="font-bold">{d.callerName} · {d.pickupLocation}</p>
                  <p className="text-ink-muted">{d.priority} · {formatDateTime(d.dispatchedAt)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={d.status === 'COMPLETED' ? 'teal' : 'amber'}>{d.status}</Badge>
                  {d.status !== 'COMPLETED' && (
                    <Button size="sm" variant="outline" onClick={() => handleCompleteDispatch(d.id)}>Mark Returned</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Modal isOpen={openAmb} onClose={() => setOpenAmb(false)} title="Dispatch Emergency Ambulance">
          <form onSubmit={handleDispatch} className="space-y-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Ambulance Unit</label>
              <select value={ambForm.ambulanceId} onChange={(e) => setAmbForm((p) => ({ ...p, ambulanceId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {ambulances.map((a) => <option key={a.id} value={a.id}>{a.vehicleNumber} ({a.unitType}) — {a.status}</option>)}
              </select>
            </div>
            <Input label="Caller / Patient Name" value={ambForm.callerName} onChange={(e) => setAmbForm((p) => ({ ...p, callerName: e.target.value }))} required />
            <Input label="Pickup Address / Landmark" value={ambForm.pickupLocation} onChange={(e) => setAmbForm((p) => ({ ...p, pickupLocation: e.target.value }))} required />
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setOpenAmb(false)}>Cancel</Button>
              <Button type="submit" variant="danger" loading={saving}>Dispatch Now</Button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  const theatres = data?.theatres || [];
  const surgeries = data?.surgeries || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Scissors className="h-6 w-6 text-brand" /> Operation Theatre & Surgery Scheduling</h1>
          <p className="text-xs text-ink-muted">Conflict-free OT suite scheduling, surgical team allocation, WHO Pre-Op Checklist, recovery notes & OT billing</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadAll}>Refresh</Button>
          {canManageOt && (
            <>
              <Button size="sm" variant="outline" icon={Plus} onClick={() => setOpenOt(true)}>Add OT Suite</Button>
              <Button size="sm" icon={CalendarClock} onClick={() => setOpenSurg(true)}>Schedule Surgery</Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {theatres.map((ot) => (
          <Card key={ot.id} title={`${ot.otCode} — ${ot.name}`}>
            <Badge tone={ot.status === 'AVAILABLE' ? 'teal' : ot.status === 'IN_SURGERY' ? 'rose' : 'amber'}>{ot.status}</Badge>
          </Card>
        ))}
      </div>

      <Card title={`Surgical Schedule & Recovery Queue (${surgeries.length})`}>
        <div className="space-y-2.5 text-xs">
          {surgeries.map((s) => (
            <div key={s.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-surface-border p-3.5 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="brand">{s.ot?.otCode}</Badge>
                  <span className="font-bold text-sm">{s.procedureName}</span>
                  <Badge tone={s.status === 'COMPLETED' ? 'teal' : s.status === 'IN_PROGRESS' ? 'rose' : 'amber'}>{s.status}</Badge>
                  <Badge tone={s.checklistPassed ? 'teal' : 'neutral'}>{s.checklistPassed ? 'WHO Checklist & Consent Passed' : 'Checklist Pending'}</Badge>
                </div>
                <p className="mt-1 text-ink-muted">
                  Patient: <strong>{s.patient?.firstName} {s.patient?.lastName}</strong> ({s.patient?.mrn}) · Surgeon: {s.surgeonName} · Anaesthetist: {s.anaesthetist} · {formatDateTime(s.scheduledStart)}
                </p>
                {s.postOpNotes && <p className="mt-1 text-[11px] text-tealclinical">Notes: {s.postOpNotes}</p>}
              </div>
              {canManageOt && s.status !== 'COMPLETED' && s.status !== 'CANCELLED' && (
                <Button
                  size="sm"
                  variant="navy"
                  icon={ClipboardCheck}
                  onClick={() => {
                    setWfTarget(s);
                    setWfForm({
                      status: s.status === 'SCHEDULED' ? 'IN_PROGRESS' : s.status === 'IN_PROGRESS' ? 'RECOVERY' : 'COMPLETED',
                      checklistPassed: true,
                      postOpNotes: s.postOpNotes || '',
                    });
                  }}
                >
                  Update OT / Recovery
                </Button>
              )}
            </div>
          ))}
        </div>
      </Card>

      <DepartmentStockPanel presetDept="OT" />

      {/* OT Suite Modal */}
      <Modal isOpen={openOt} onClose={() => setOpenOt(false)} title="Configure Operation Theatre Suite">
        <form onSubmit={handleSaveOt} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="OT Code" value={otForm.otCode} onChange={(e) => setOtForm((p) => ({ ...p, otCode: e.target.value }))} placeholder="OT-02" required />
            <Input label="Suite Name" value={otForm.name} onChange={(e) => setOtForm((p) => ({ ...p, name: e.target.value }))} placeholder="Orthopaedic & Trauma Suite 2" required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenOt(false)}>Cancel</Button>
            <Button type="submit" loading={saving}>Save OT</Button>
          </div>
        </form>
      </Modal>

      {/* Schedule Surgery Modal */}
      <Modal isOpen={openSurg} onClose={() => setOpenSurg(false)} title="Schedule Surgery (Conflict-Protected)">
        <form onSubmit={handleScheduleSurg} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Operation Theatre</label>
              <select value={surgForm.otId} onChange={(e) => setSurgForm((p) => ({ ...p, otId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {theatres.map((ot) => <option key={ot.id} value={ot.id}>{ot.otCode} — {ot.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Patient</label>
              <select value={surgForm.patientId} onChange={(e) => setSurgForm((p) => ({ ...p, patientId: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {patients.map((pt) => <option key={pt.id} value={pt.id}>{pt.mrn} — {pt.firstName} {pt.lastName}</option>)}
              </select>
            </div>
          </div>
          <Input label="Surgical Procedure Name" value={surgForm.procedureName} onChange={(e) => setSurgForm((p) => ({ ...p, procedureName: e.target.value }))} placeholder="Laparoscopic Cholecystectomy" required />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Lead Surgeon" value={surgForm.surgeonName} onChange={(e) => setSurgForm((p) => ({ ...p, surgeonName: e.target.value }))} required />
            <Input label="Anaesthetist" value={surgForm.anaesthetist} onChange={(e) => setSurgForm((p) => ({ ...p, anaesthetist: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Scheduled Start" type="datetime-local" value={surgForm.scheduledStart} onChange={(e) => setSurgForm((p) => ({ ...p, scheduledStart: e.target.value }))} required />
            <Input label="OT Package Fee (INR)" type="number" value={surgForm.otFee} onChange={(e) => setSurgForm((p) => ({ ...p, otFee: e.target.value }))} />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input type="checkbox" checked={surgForm.consentVerified} onChange={(e) => setSurgForm((p) => ({ ...p, consentVerified: e.target.checked }))} />
            Informed Surgical & Anaesthesia Consent Verified
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenSurg(false)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={CheckCircle2}>Reserve OT & Bill</Button>
          </div>
        </form>
      </Modal>

      {/* Update Surgery / WHO Checklist / Recovery Modal */}
      <Modal isOpen={Boolean(wfTarget)} onClose={() => setWfTarget(null)} title={`OT & Post-Op Workflow · ${wfTarget?.procedureName || ''}`}>
        <form onSubmit={handleUpdateSurg} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">Stage Transition</label>
            <select value={wfForm.status} onChange={(e) => setWfForm((p) => ({ ...p, status: e.target.value }))} className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="IN_PROGRESS">Start Surgery (In OT)</option>
              <option value="RECOVERY">Move to PACU / Recovery</option>
              <option value="COMPLETED">Complete & Clear Recovery</option>
              <option value="CANCELLED">Cancel Surgery</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-tealclinical">
            <input type="checkbox" checked={wfForm.checklistPassed} onChange={(e) => setWfForm((p) => ({ ...p, checklistPassed: e.target.checked }))} />
            WHO Surgical Safety Pre-Op Checklist Signed & Passed
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium">Intra-Op / Post-Op Recovery Notes</label>
            <textarea rows={3} value={wfForm.postOpNotes} onChange={(e) => setWfForm((p) => ({ ...p, postOpNotes: e.target.value }))} className="w-full rounded-lg border border-surface-border bg-white p-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]" placeholder="Patient extubated safely, vitals stable in PACU..." />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setWfTarget(null)}>Cancel</Button>
            <Button type="submit" loading={saving} icon={ShieldCheck}>Save OT Status</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
