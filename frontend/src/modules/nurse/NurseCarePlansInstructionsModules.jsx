import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, ClipboardList, MessageSquare, Plus, Stethoscope } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { formatDateTime } from '../../utilities/formatters';

export function NurseCarePlansModule() {
  const { addToast } = useToast();
  const [patients, setPatients] = useState([]);
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editPlan, setEditPlan] = useState(null);
  const [form, setForm] = useState({
    patientId: '',
    title: '',
    careRequirements: '',
    interventions: '',
    schedule: 'Every 4 hours',
    observations: '',
    status: 'ACTIVE',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [patList, planList] = await Promise.all([erpService.listNursePatients(), erpService.listNurseCarePlans()]);
      setPatients(patList || []);
      setPlans(planList || []);
      setForm((prev) => ({ ...prev, patientId: prev.patientId || patList?.[0]?.patientId || '' }));
    } catch (err) {
      addToast(err.message || 'Unable to load nursing care plans.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createNurseCarePlan(form);
      addToast('Nursing care plan added.', 'success');
      setForm({ ...form, title: '', careRequirements: '', interventions: '', observations: '' });
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to create nursing care plan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editPlan) return;
    setSaving(true);
    try {
      await erpService.updateNurseCarePlan(editPlan.id, {
        status: editPlan.status,
        progressNotes: editPlan.progressNotes,
        observations: editPlan.observations,
      });
      addToast('Care plan updated.', 'success');
      setEditPlan(null);
      loadData();
    } catch (err) {
      addToast(err.message || 'Failed to update care plan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Create Nursing Care Plan" className="lg:col-span-5">
          <form onSubmit={handleCreate} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium">Assigned Patient</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              >
                {patients.map((p) => (
                  <option key={p.admissionId} value={p.patientId}>
                    {p.patientName} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>
            <Input label="Care Plan Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Post-Op Airway & Mobility Support" />
            <Input label="Care Requirements" required value={form.careRequirements} onChange={(e) => setForm({ ...form, careRequirements: e.target.value })} placeholder="Fall prevention, wound hygiene..." />
            <Input label="Nursing Interventions" required value={form.interventions} onChange={(e) => setForm({ ...form, interventions: e.target.value })} placeholder="q4h vitals, sterile dressing check..." />
            <Input label="Care Schedule" required value={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.value })} />
            <Input label="Baseline Observations" value={form.observations} onChange={(e) => setForm({ ...form, observations: e.target.value })} />
            <Button type="submit" loading={saving} icon={Plus} className="w-full">Save Nursing Care Plan</Button>
          </form>
        </Card>

        <Card title="Active & Historical Care Plans" className="lg:col-span-7">
          {loading ? (
            <p className="text-sm text-ink-muted">Loading care plans...</p>
          ) : plans.length === 0 ? (
            <p className="text-sm text-ink-muted">No nursing care plans logged yet.</p>
          ) : (
            <div className="space-y-3">
              {plans.map((cp) => (
                <div key={cp.id} className="rounded-xl border border-surface-border p-3.5 text-xs dark:border-slate-800">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-ink-heading dark:text-white">{cp.title}</span>
                      <span className="ml-2 font-mono text-[11px] text-ink-muted">{cp.referenceNo}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge tone={cp.status === 'COMPLETED' ? 'teal' : cp.status === 'ON_HOLD' ? 'amber' : 'brand'}>{cp.status}</Badge>
                      <Button size="sm" variant="outline" onClick={() => setEditPlan({ ...cp })}>Update Progress</Button>
                    </div>
                  </div>
                  <p className="mt-1 font-semibold text-tealclinical">{cp.patientName} ({cp.mrn}) · Schedule: {cp.schedule}</p>
                  <p className="mt-1 text-ink-body dark:text-slate-300"><span className="font-medium">Interventions:</span> {cp.interventions}</p>
                  {cp.progressNotes && <p className="mt-1 text-ink-muted"><span className="font-medium">Progress:</span> {cp.progressNotes}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal isOpen={Boolean(editPlan)} onClose={() => setEditPlan(null)} title="Update Care Plan Progress">
        {editPlan && (
          <form onSubmit={handleUpdate} className="space-y-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Status</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={editPlan.status}
                onChange={(e) => setEditPlan({ ...editPlan, status: e.target.value })}
              >
                <option value="ACTIVE">ACTIVE</option>
                <option value="ON_HOLD">ON_HOLD</option>
                <option value="COMPLETED">COMPLETED</option>
              </select>
            </div>
            <Input
              label="Nursing Progress Notes"
              value={editPlan.progressNotes || ''}
              onChange={(e) => setEditPlan({ ...editPlan, progressNotes: e.target.value })}
              placeholder="Patient ambulated 20m cleanly..."
            />
            <Input
              label="Updated Observations"
              value={editPlan.observations || ''}
              onChange={(e) => setEditPlan({ ...editPlan, observations: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setEditPlan(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Save Progress</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function NurseDoctorInstructionsModule() {
  const { addToast } = useToast();
  const [instructions, setInstructions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionTarget, setActionTarget] = useState(null);
  const [actionType, setActionType] = useState('ACKNOWLEDGE');
  const [observations, setObservations] = useState('');
  const [saving, setSaving] = useState(false);

  const loadInstructions = useCallback(async () => {
    setLoading(true);
    try {
      const list = await erpService.listNurseDoctorInstructions();
      setInstructions(list || []);
    } catch (err) {
      addToast(err.message || 'Unable to load doctor instructions.', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadInstructions();
  }, [loadInstructions]);

  const handleAction = async (e) => {
    e.preventDefault();
    if (!actionTarget) return;
    setSaving(true);
    try {
      await erpService.acknowledgeNurseInstruction(actionTarget.id, { action: actionType, observations });
      addToast(`Instruction updated (${actionType}).`, 'success');
      setActionTarget(null);
      setObservations('');
      loadInstructions();
    } catch (err) {
      addToast(err.message || 'Unable to update doctor instruction status.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card
        title="Doctor Instructions & Bedside Execution"
        subtitle="Physician orders cannot be modified by nursing staff. Acknowledge, update bedside progress, or notify the doctor when clarification is needed."
      >
        {loading ? (
          <p className="text-sm text-ink-muted">Loading physician orders...</p>
        ) : instructions.length === 0 ? (
          <p className="text-sm text-ink-muted">No active physician instructions found.</p>
        ) : (
          <div className="space-y-3">
            {instructions.map((inst) => (
              <div key={inst.id} className="rounded-xl border border-surface-border p-4 text-xs dark:border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Stethoscope className="h-4 w-4 text-tealclinical" />
                      <span className="font-bold text-ink-heading dark:text-white">{inst.title}</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      Patient: <span className="font-semibold text-ink-heading dark:text-white">{inst.patientName}</span> ({inst.mrn}) · {inst.wardBed} · Ordered by {inst.doctorName}
                    </p>
                  </div>
                  <Badge tone={inst.nurseStatus === 'COMPLETED' ? 'teal' : inst.nurseStatus === 'CLARIFICATION_REQUIRED' ? 'rose' : inst.nurseStatus === 'PENDING' ? 'amber' : 'brand'}>
                    {inst.nurseStatus}
                  </Badge>
                </div>

                <div className="mt-2.5 rounded-lg bg-surface-section p-3 dark:bg-slate-800">
                  <p className="font-medium text-ink-heading dark:text-white">{inst.instructions}</p>
                  {inst.goals && <p className="mt-1 text-[11px] text-ink-muted">Clinical Goal: {inst.goals}</p>}
                </div>

                {inst.observations && (
                  <p className="mt-2 text-[11px] text-ink-body dark:text-slate-300">
                    <span className="font-semibold">Nurse Observation:</span> {inst.observations}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  {inst.nurseStatus === 'PENDING' && (
                    <Button
                      size="sm"
                      icon={CheckCircle2}
                      onClick={() => {
                        setActionTarget(inst);
                        setActionType('ACKNOWLEDGE');
                      }}
                    >
                      Acknowledge Order
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setActionTarget(inst);
                      setActionType('COMPLETED');
                    }}
                  >
                    Mark Completed
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    icon={MessageSquare}
                    onClick={() => {
                      setActionTarget(inst);
                      setActionType('CLARIFICATION_REQUIRED');
                    }}
                  >
                    Request Clarification
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal isOpen={Boolean(actionTarget)} onClose={() => setActionTarget(null)} title={`Doctor Order Action: ${actionType}`}>
        {actionTarget && (
          <form onSubmit={handleAction} className="space-y-4">
            <p className="text-xs text-ink-muted">{actionTarget.title} — {actionTarget.patientName}</p>
            <Input
              label={actionType === 'CLARIFICATION_REQUIRED' ? 'Clarification Question for Doctor (Required)' : 'Bedside Nursing Observations'}
              required={actionType === 'CLARIFICATION_REQUIRED'}
              value={observations}
              onChange={(e) => setObservations(e.target.value)}
              placeholder="Enter observation or clarification note for physician..."
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setActionTarget(null)}>Cancel</Button>
              <Button type="submit" loading={saving}>Submit Status</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

export function NurseTasksScheduleModule() {
  const { addToast } = useToast();
  const [tasks, setTasks] = useState([]);
  const [patients, setPatients] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    patientId: '',
    title: '',
    priority: 'ROUTINE',
    dueAt: new Date(Date.now() + 2 * 3600 * 1000).toISOString().slice(0, 16),
    description: '',
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const [taskList, patList] = await Promise.all([
        erpService.listNurseTasks(statusFilter ? { status: statusFilter } : {}),
        erpService.listNursePatients(),
      ]);
      setTasks(taskList || []);
      setPatients(patList || []);
    } catch (err) {
      addToast(err.message || 'Unable to load nursing tasks.', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, addToast]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const handleCreateTask = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await erpService.createNurseTask({
        ...form,
        patientId: form.patientId || null,
        dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : null,
      });
      addToast('Nursing task scheduled.', 'success');
      setForm({ ...form, title: '', description: '' });
      loadTasks();
    } catch (err) {
      addToast(err.message || 'Failed to schedule task.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (taskId, nextStatus) => {
    try {
      await erpService.updateNurseTask(taskId, {
        status: nextStatus,
        completionNotes: nextStatus === 'COMPLETED' ? 'Completed on nursing floor' : undefined,
      });
      addToast(`Task updated to ${nextStatus}.`, 'success');
      loadTasks();
    } catch (err) {
      addToast(err.message || 'Failed to update task status.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card title="Schedule Nursing Task" className="lg:col-span-4">
          <form onSubmit={handleCreateTask} className="space-y-3">
            <div className="space-y-1">
              <label className="block text-xs font-medium">Patient (Optional / Ward-wide)</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              >
                <option value="">Ward-wide Task</option>
                {patients.map((p) => (
                  <option key={p.admissionId} value={p.patientId}>
                    {p.patientName} ({p.mrn})
                  </option>
                ))}
              </select>
            </div>
            <Input label="Task Title" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="IV Cannula dressing & flush" />
            <div className="space-y-1">
              <label className="block text-xs font-medium">Priority</label>
              <select
                className="h-10 w-full rounded-lg border border-surface-border bg-white px-3 text-sm dark:border-slate-700 dark:bg-[#0B1320]"
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
              >
                <option value="STAT">STAT</option>
                <option value="URGENT">URGENT</option>
                <option value="ROUTINE">ROUTINE</option>
                <option value="LOW">LOW</option>
              </select>
            </div>
            <Input label="Due Date & Time" type="datetime-local" value={form.dueAt} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} />
            <Input label="Task Instructions" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <Button type="submit" loading={saving} icon={ClipboardList} className="w-full">Add Nursing Task</Button>
          </form>
        </Card>

        <Card
          title="Nursing Tasks & Daily Schedule"
          className="lg:col-span-8"
          action={
            <select
              className="h-8 rounded-lg border border-surface-border bg-white px-2 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="">All Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="DELAYED">DELAYED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          }
        >
          {loading ? (
            <p className="text-sm text-ink-muted">Loading nursing schedule...</p>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-ink-muted">No nursing tasks matching this filter.</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {tasks.map((t) => (
                <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-surface-border p-3 dark:border-slate-800">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{t.title}</span>
                      <Badge tone={t.priority === 'STAT' || t.priority === 'URGENT' ? 'rose' : 'brand'}>{t.priority}</Badge>
                      {t.isOverdue && <Badge tone="rose">OVERDUE</Badge>}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">
                      {t.patientName || 'Ward-wide'} · Due {t.dueAt ? formatDateTime(t.dueAt) : 'Today'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge tone={t.status === 'COMPLETED' ? 'teal' : t.status === 'DELAYED' ? 'amber' : 'neutral'}>{t.status}</Badge>
                    {t.status !== 'COMPLETED' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleStatusChange(t.id, 'IN_PROGRESS')}>Start</Button>
                        <Button size="sm" onClick={() => handleStatusChange(t.id, 'COMPLETED')}>Complete</Button>
                        <Button size="sm" variant="ghost" onClick={() => handleStatusChange(t.id, 'DELAYED')}>Delay</Button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
