import { useCallback, useEffect, useState } from 'react';
import { Building2, Edit3, Plus, Trash2 } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';

export function DepartmentManagementModule() {
  const { addToast } = useToast();
  const [departments, setDepartments] = useState([]);
  const [specializations, setSpecializations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [specOpen, setSpecOpen] = useState(false);
  const [editDept, setEditDept] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reassignId, setReassignId] = useState('');
  const [busy, setBusy] = useState(false);

  const [deptForm, setDeptForm] = useState({ code: '', name: '', category: 'CLINICAL', floor: '1st Floor', description: '' });
  const [specForm, setSpecForm] = useState({ code: '', name: '', departmentId: '', description: '' });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const data = await erpService.listDepartmentsFull();
      setDepartments(data.departments || []);
      setSpecializations(data.specializations || []);
    } catch (err) {
      addToast({ title: 'Load Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createDepartment({ ...deptForm, code: deptForm.code.trim().toUpperCase() });
      addToast({ title: 'Department Created', message: `${deptForm.name} added to PostgreSQL.`, tone: 'success' });
      setCreateOpen(false);
      setDeptForm({ code: '', name: '', category: 'CLINICAL', floor: '1st Floor', description: '' });
      await loadData();
    } catch (err) {
      addToast({ title: 'Create Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    if (!editDept) return;
    setBusy(true);
    try {
      await erpService.updateDepartment(editDept.id, {
        name: editDept.name,
        category: editDept.category,
        floor: editDept.floor || '',
        description: editDept.description || '',
        isActive: Boolean(editDept.isActive),
      });
      addToast({ title: 'Department Updated', message: `Saved ${editDept.name}.`, tone: 'success' });
      setEditDept(null);
      await loadData();
    } catch (err) {
      addToast({ title: 'Update Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleSafeDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await erpService.deleteDepartment(deleteTarget.id, reassignId);
      addToast({ title: 'Department Removed', message: `${deleteTarget.name} safely removed.`, tone: 'success' });
      setDeleteTarget(null);
      setReassignId('');
      await loadData();
    } catch (err) {
      addToast({ title: 'Delete Blocked', message: err.message, tone: 'warning' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSpec = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createSpecialization({ ...specForm, departmentId: specForm.departmentId || null });
      addToast({ title: 'Specialization Added', message: `${specForm.name} registered.`, tone: 'success' });
      setSpecOpen(false);
      setSpecForm({ code: '', name: '', departmentId: '', description: '' });
      await loadData();
    } catch (err) {
      addToast({ title: 'Failed', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Building2 className="h-6 w-6 text-[#2563EB]" />
            Hospital Departments & Specializations
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Configure clinical departments, specializations, staff assignments, and dependency-safe removal.
          </p>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" icon={Plus} onClick={() => setSpecOpen(true)}>Add Specialization</Button>
          <Button size="sm" icon={Plus} onClick={() => setCreateOpen(true)}>Create Department</Button>
        </div>
      </div>

      {loading ? (
        <p className="text-xs text-[#626A73]">Loading departments...</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {departments.map((d) => (
            <Card key={d.id} title={`${d.name} (${d.code})`} subtitle={`${d.category} • ${d.floor || 'Hospital Wing'}`}>
              <div className="space-y-3 text-xs">
                <p className="text-[#626A73] dark:text-slate-400">{d.description || 'Clinical / operational hospital unit.'}</p>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone={d.isActive ? 'success' : 'rose'}>{d.isActive ? 'Active' : 'Inactive'}</Badge>
                  <Badge tone="brand">{d._count?.staff || 0} Staff</Badge>
                  <Badge tone="teal">{d._count?.appointments || 0} Appts</Badge>
                  <Badge tone="neutral">{d._count?.wards || 0} Wards</Badge>
                </div>
                {(d.staff || []).length > 0 && (
                  <p className="text-[11px] text-[#626A73]">
                    Team: {d.staff.slice(0, 3).map((st) => `${st.user.firstName} ${st.user.lastName}`).join(', ')}
                  </p>
                )}
                <div className="flex justify-end gap-2 pt-1">
                  <Button size="sm" variant="outline" icon={Edit3} onClick={() => setEditDept({ ...d })}>Edit</Button>
                  <Button size="sm" variant="outline" icon={Trash2} onClick={() => { setDeleteTarget(d); setReassignId(''); }}>Delete</Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Card title={`Medical Specializations (${specializations.length})`}>
        <div className="flex flex-wrap gap-2">
          {specializations.map((sp) => (
            <Badge key={sp.id} tone="teal">{sp.code} — {sp.name}</Badge>
          ))}
        </div>
      </Card>

      <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Hospital Department">
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code" placeholder="NEPH" value={deptForm.code} onChange={(e) => setDeptForm((p) => ({ ...p, code: e.target.value }))} required />
            <Input label="Department Name" placeholder="Nephrology" value={deptForm.name} onChange={(e) => setDeptForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Category</label>
              <select value={deptForm.category} onChange={(e) => setDeptForm((p) => ({ ...p, category: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                <option value="CLINICAL">CLINICAL</option>
                <option value="DIAGNOSTIC">DIAGNOSTIC</option>
                <option value="SUPPORT">SUPPORT</option>
                <option value="ADMINISTRATIVE">ADMINISTRATIVE</option>
              </select>
            </div>
            <Input label="Floor / Location" value={deptForm.floor} onChange={(e) => setDeptForm((p) => ({ ...p, floor: e.target.value }))} />
          </div>
          <Input label="Description" value={deptForm.description} onChange={(e) => setDeptForm((p) => ({ ...p, description: e.target.value }))} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Create Department</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editDept)} onClose={() => setEditDept(null)} title="Edit Department">
        {editDept && (
          <form onSubmit={handleEdit} className="space-y-3">
            <Input label="Name" value={editDept.name} onChange={(e) => setEditDept((p) => ({ ...p, name: e.target.value }))} required />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Category" value={editDept.category} onChange={(e) => setEditDept((p) => ({ ...p, category: e.target.value }))} />
              <Input label="Floor" value={editDept.floor || ''} onChange={(e) => setEditDept((p) => ({ ...p, floor: e.target.value }))} />
            </div>
            <Input label="Description" value={editDept.description || ''} onChange={(e) => setEditDept((p) => ({ ...p, description: e.target.value }))} />
            <label className="inline-flex items-center gap-2 text-xs">
              <input type="checkbox" checked={Boolean(editDept.isActive)} onChange={(e) => setEditDept((p) => ({ ...p, isActive: e.target.checked }))} />
              Department is Active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditDept(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      <Modal isOpen={Boolean(deleteTarget)} onClose={() => setDeleteTarget(null)} title="Confirm Safe Department Deletion">
        {deleteTarget && (
          <div className="space-y-3 text-xs">
            <p>
              Removing <strong>{deleteTarget.name}</strong> ({deleteTarget._count?.staff || 0} staff, {deleteTarget._count?.appointments || 0} appointments, {deleteTarget._count?.wards || 0} wards).
            </p>
            {(deleteTarget._count?.staff || 0) + (deleteTarget._count?.appointments || 0) + (deleteTarget._count?.wards || 0) > 0 && (
              <div>
                <label className="mb-1 block font-semibold">Reassign Dependent Records To (Required if dependencies exist):</label>
                <select value={reassignId} onChange={(e) => setReassignId(e.target.value)} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                  <option value="">-- Leave unassigned (will block deletion safely) --</option>
                  {departments.filter((x) => x.id !== deleteTarget.id).map((x) => (
                    <option key={x.id} value={x.id}>{x.name} ({x.code})</option>
                  ))}
                </select>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setDeleteTarget(null)}>Cancel</Button>
              <Button size="sm" loading={busy} onClick={handleSafeDelete}>Confirm Delete</Button>
            </div>
          </div>
        )}
      </Modal>

      <Modal isOpen={specOpen} onClose={() => setSpecOpen(false)} title="Add Medical Specialization">
        <form onSubmit={handleCreateSpec} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Code" placeholder="NEURO-ICU" value={specForm.code} onChange={(e) => setSpecForm((p) => ({ ...p, code: e.target.value }))} required />
            <Input label="Name" placeholder="Neurocritical Care" value={specForm.name} onChange={(e) => setSpecForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Department</label>
            <select value={specForm.departmentId} onChange={(e) => setSpecForm((p) => ({ ...p, departmentId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              <option value="">General</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setSpecOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Specialization</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
