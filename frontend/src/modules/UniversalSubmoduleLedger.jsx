import { useEffect, useState } from 'react';
import { Download, Edit3, Eye, Paperclip, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { erpService } from '../services/erpService';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { downloadCsv, formatDateTime } from '../utilities/formatters';

export function UniversalSubmoduleLedger({ submodule }) {
  const { user, sessionMode } = useAuth();
  const { addToast } = useToast();

  const [records, setRecords] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(false);

  // Filters
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: submodule.categoryLabel || 'OPERATIONAL',
    status: 'ACTIVE',
    priority: 'ROUTINE',
    notes: '',
    attachmentName: '',
  });

  const canArchive = [
    'SUPER_ADMIN',
    'HOSPITAL_ADMIN',
    'BRANCH_ADMIN',
    'QUALITY_MANAGER',
    'HR_MANAGER',
    'INVENTORY_MANAGER',
    'MAINTENANCE_MANAGER',
  ].includes(user?.role);

  const loadRecords = async (page = 1) => {
    if (sessionMode !== 'api') return;
    setLoading(true);
    try {
      const data = await erpService.listModuleRecords(submodule.slug, {
        q,
        status: statusFilter,
        fromDate,
        toDate,
        page,
        limit: 10,
      });
      setRecords(data.records || []);
      setPagination(data.pagination || { page: 1, total: 0, totalPages: 1 });
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setForm((f) => ({ ...f, category: submodule.categoryLabel || 'OPERATIONAL' }));
    loadRecords(1);
  }, [submodule.slug, sessionMode]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      title: '',
      category: submodule.categoryLabel || 'OPERATIONAL',
      status: 'ACTIVE',
      priority: 'ROUTINE',
      notes: '',
      attachmentName: '',
    });
    setFormOpen(true);
  };

  const openEdit = (rec) => {
    setEditing(rec);
    setForm({
      title: rec.title,
      category: rec.category,
      status: rec.status,
      priority: rec.priority,
      notes: rec.detailsJson?.notes || '',
      attachmentName: rec.detailsJson?.attachmentName || '',
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return;
    if (sessionMode !== 'api') {
      addToast({ title: 'Demo Mode Read-Only', message: 'Sign in with a PostgreSQL backend account to persist records.', tone: 'warning' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        category: form.category.trim() || 'OPERATIONAL',
        status: form.status,
        priority: form.priority,
        detailsJson: {
          notes: form.notes,
          attachmentName: form.attachmentName,
        },
      };
      if (editing) {
        await erpService.updateModuleRecord(submodule.slug, editing.id, payload);
        addToast({ title: 'Record Updated', message: `${editing.referenceNo} saved to PostgreSQL.`, tone: 'success' });
      } else {
        await erpService.createModuleRecord(submodule.slug, payload);
        addToast({ title: 'Record Added', message: `Saved under ${submodule.name}.`, tone: 'success' });
      }
      setFormOpen(false);
      loadRecords(pagination.page);
    } catch (err) {
      addToast({ title: 'Save Failed', message: err.message, tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (rec) => {
    if (sessionMode !== 'api') return;
    try {
      await erpService.deleteModuleRecord(submodule.slug, rec.id);
      addToast({ title: 'Record Archived/Removed', message: `${rec.referenceNo} removed.`, tone: 'info' });
      loadRecords(pagination.page);
    } catch (err) {
      addToast({ title: 'Delete Denied', message: err.message, tone: 'error' });
    }
  };

  const activeCount = records.filter((r) => r.status === 'ACTIVE').length;
  const urgentCount = records.filter((r) => r.priority === 'URGENT' || r.priority === 'CRITICAL').length;
  const completedCount = records.filter((r) => r.status === 'COMPLETED').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{submodule.name}</h1>
          <p className="mt-1 text-xs text-[#626A73] dark:text-slate-400">{submodule.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            icon={Download}
            onClick={() =>
              downloadCsv(
                `${submodule.slug}.csv`,
                records.map((r) => ({
                  Reference: r.referenceNo,
                  Title: r.title,
                  Category: r.category,
                  Status: r.status,
                  Priority: r.priority,
                  CreatedBy: r.createdBy,
                  CreatedAt: r.createdAt,
                }))
              )
            }
          >
            Export Excel/CSV
          </Button>
          <Button size="sm" variant="outline" icon={Printer} onClick={() => window.print()}>
            Print / PDF
          </Button>
          <Button size="sm" icon={Plus} onClick={openCreate}>
            Add Record
          </Button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[#E8EAED] bg-white p-4 dark:border-slate-800 dark:bg-[#0F1E33]">
          <p className="text-[11px] text-[#626A73]">Total Records</p>
          <p className="mt-1 text-2xl font-bold tabular-nums">{pagination.total}</p>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-white p-4 dark:border-slate-800 dark:bg-[#0F1E33]">
          <p className="text-[11px] text-[#626A73]">Active (This Page)</p>
          <p className="mt-1 text-2xl font-bold text-[#2563EB] tabular-nums">{activeCount}</p>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-white p-4 dark:border-slate-800 dark:bg-[#0F1E33]">
          <p className="text-[11px] text-[#626A73]">Urgent / Critical</p>
          <p className="mt-1 text-2xl font-bold text-rose-600 tabular-nums">{urgentCount}</p>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-white p-4 dark:border-slate-800 dark:bg-[#0F1E33]">
          <p className="text-[11px] text-[#626A73]">Completed</p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 tabular-nums">{completedCount}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <Card>
        <div className="mb-4 grid grid-cols-1 gap-3 md:grid-cols-5">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search reference, title, or category..."
              className="h-10 w-full rounded-lg border border-[#E8EAED] pl-9 pr-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="PENDING">PENDING</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="ARCHIVED">ARCHIVED</option>
          </select>
          <input
            type="date"
            aria-label="From Date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="h-10 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
          />
          <div className="flex gap-2">
            <input
              type="date"
              aria-label="To Date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="h-10 flex-1 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
            />
            <Button size="md" variant="outline" onClick={() => loadRecords(1)}>
              Apply
            </Button>
          </div>
        </div>

        {/* Data Table */}
        {loading ? (
          <p className="py-8 text-center text-xs text-[#626A73]">Loading PostgreSQL records...</p>
        ) : records.length === 0 ? (
          <p className="py-8 text-center text-xs text-[#626A73]">
            {sessionMode === 'api'
              ? `No records logged under ${submodule.name} yet. Click "Add Record" to create one.`
              : 'Sample Preview Mode: Sign in with a real database user to create and filter persisted records.'}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[#E8EAED] dark:border-slate-800">
            <table className="min-w-full divide-y divide-[#E8EAED] text-left text-xs dark:divide-slate-800">
              <thead className="bg-[#F7F8FA] dark:bg-slate-800/60">
                <tr>
                  <th className="px-4 py-3 font-semibold">Ref No</th>
                  <th className="px-4 py-3 font-semibold">Title</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Priority</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {records.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F7F8FA] dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono font-semibold text-[#2563EB]">{r.referenceNo}</td>
                    <td className="px-4 py-3 font-medium">{r.title}</td>
                    <td className="px-4 py-3">{r.category}</td>
                    <td className="px-4 py-3">
                      <Badge tone={r.priority === 'URGENT' || r.priority === 'CRITICAL' ? 'rose' : 'neutral'}>
                        {r.priority}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={r.status === 'COMPLETED' ? 'teal' : r.status === 'ACTIVE' ? 'brand' : 'amber'}>
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-[#626A73]">{formatDateTime(r.updatedAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => setViewing(r)} className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700" title="View details">
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => openEdit(r)} className="rounded p-1 hover:bg-slate-200 dark:hover:bg-slate-700" title="Edit record">
                          <Edit3 className="h-3.5 w-3.5 text-[#2563EB]" />
                        </button>
                        {canArchive && (
                          <button type="button" onClick={() => handleDelete(r)} className="rounded p-1 hover:bg-rose-100 dark:hover:bg-rose-950/50" title="Delete record">
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="mt-4 flex items-center justify-between text-xs text-[#626A73]">
          <span>Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)</span>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" disabled={pagination.page <= 1} onClick={() => loadRecords(pagination.page - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="outline" disabled={pagination.page >= pagination.totalPages} onClick={() => loadRecords(pagination.page + 1)}>
              Next
            </Button>
          </div>
        </div>
      </Card>

      {/* Add / Edit Modal */}
      <Modal isOpen={formOpen} onClose={() => setFormOpen(false)} title={editing ? `Edit ${editing.referenceNo}` : `New ${submodule.name} Record`}>
        <form onSubmit={handleSave} className="space-y-3">
          <Input id="ul-title" label="Title / Description" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <div className="grid grid-cols-2 gap-3">
            <Input id="ul-cat" label="Category" required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <div className="space-y-1.5">
              <label className="block text-xs font-medium">Priority</label>
              <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                <option value="ROUTINE">ROUTINE</option>
                <option value="URGENT">URGENT</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-medium">Status</label>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="ACTIVE">ACTIVE</option>
              <option value="PENDING">PENDING</option>
              <option value="COMPLETED">COMPLETED</option>
              <option value="ARCHIVED">ARCHIVED</option>
            </select>
          </div>
          <Input id="ul-att" label="Attachment Reference / Document ID (Optional)" value={form.attachmentName} onChange={(e) => setForm({ ...form, attachmentName: e.target.value })} placeholder="e.g. SOP-2026-04.pdf" />
          <Input id="ul-notes" label="Operational Notes" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={saving}>Save to PostgreSQL</Button>
          </div>
        </form>
      </Modal>

      {/* View Details & Audit Modal */}
      <Modal isOpen={Boolean(viewing)} onClose={() => setViewing(null)} title={viewing?.title || ''} subtitle={viewing?.referenceNo || ''}>
        {viewing && (
          <div className="space-y-2.5 text-xs">
            <p><strong>Category:</strong> {viewing.category}</p>
            <p><strong>Status:</strong> {viewing.status} • <strong>Priority:</strong> {viewing.priority}</p>
            <p><strong>Created By:</strong> {viewing.createdBy} on {formatDateTime(viewing.createdAt)}</p>
            {viewing.detailsJson?.attachmentName && (
              <p className="inline-flex items-center gap-1 text-[#2563EB]">
                <Paperclip className="h-3.5 w-3.5" /> Attachment: {viewing.detailsJson.attachmentName}
              </p>
            )}
            <div className="rounded-lg bg-[#F7F8FA] p-3 dark:bg-[#0B1320]">
              <p className="font-semibold">Notes</p>
              <p className="mt-1 text-[#626A73] dark:text-slate-300">{viewing.detailsJson?.notes || 'No additional notes.'}</p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
