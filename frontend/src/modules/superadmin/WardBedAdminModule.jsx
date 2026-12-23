import { useCallback, useEffect, useState } from 'react';
import { BedDouble, Edit3, Plus } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { Badge, Button, Card, Input, Modal } from '../../components/ui';
import { BedsIpdEmergencyModule } from '../BedsIpdEmergencyModule';
import { formatDateTime } from '../../utilities/formatters';

export function WardBedAdminModule({ view = 'wards' }) {
  const { addToast } = useToast();
  const [wards, setWards] = useState([]);
  const [allocations, setAllocations] = useState([]);
  const [wardOpen, setWardOpen] = useState(false);
  const [roomOpen, setRoomOpen] = useState(false);
  const [bedOpen, setBedOpen] = useState(false);
  const [editBed, setEditBed] = useState(null);
  const [busy, setBusy] = useState(false);

  const [wardForm, setWardForm] = useState({ code: '', name: '', wardType: 'GENERAL', floor: '2nd Floor' });
  const [roomForm, setRoomForm] = useState({ wardId: '', roomNumber: '', roomType: 'PRIVATE', floor: '2nd Floor' });
  const [bedForm, setBedForm] = useState({ wardId: '', roomId: '', bedNumber: '', bedType: 'GENERAL', dailyRate: 1800 });

  const loadInfra = useCallback(async () => {
    try {
      const [w, alloc] = await Promise.all([erpService.listBedsAndWards(), erpService.listBedAllocations()]);
      setWards(w);
      setAllocations(alloc);
      if (w[0]) {
        setRoomForm((r) => ({ ...r, wardId: r.wardId || w[0].id }));
        setBedForm((b) => ({ ...b, wardId: b.wardId || w[0].id }));
      }
    } catch (err) {
      addToast({ title: 'Ward Load Failed', message: err.message, tone: 'error' });
    }
  }, [addToast]);

  useEffect(() => {
    loadInfra();
  }, [loadInfra]);

  const handleCreateWard = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createWard(wardForm);
      addToast({ title: 'Ward Created', message: `${wardForm.name} added cleanly.`, tone: 'success' });
      setWardOpen(false);
      setWardForm({ code: '', name: '', wardType: 'GENERAL', floor: '2nd Floor' });
      await loadInfra();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createRoom(roomForm);
      addToast({ title: 'Room Added', message: `Room ${roomForm.roomNumber} created.`, tone: 'success' });
      setRoomOpen(false);
      setRoomForm((p) => ({ ...p, roomNumber: '' }));
      await loadInfra();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBed = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await erpService.createBed({ ...bedForm, roomId: bedForm.roomId || null, dailyRate: Number(bedForm.dailyRate) });
      addToast({ title: 'Bed Added', message: `Bed ${bedForm.bedNumber} created.`, tone: 'success' });
      setBedOpen(false);
      setBedForm((p) => ({ ...p, bedNumber: '' }));
      await loadInfra();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateBed = async (e) => {
    e.preventDefault();
    if (!editBed) return;
    setBusy(true);
    try {
      await erpService.updateBedDetails(editBed.id, {
        bedNumber: editBed.bedNumber,
        bedType: editBed.bedType,
        dailyRate: Number(editBed.dailyRate),
        status: editBed.status,
      });
      addToast({ title: 'Bed Updated', message: `Bed ${editBed.bedNumber} saved.`, tone: 'success' });
      setEditBed(null);
      await loadInfra();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BedDouble className="h-6 w-6 text-[#2563EB]" />
            Ward, Room & Bed Allocation Administration
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Create wards, rooms, and beds, manage maintenance/status, allocate/transfer beds atomically, and audit allocation history.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={Plus} onClick={() => setWardOpen(true)}>Create Ward</Button>
          <Button size="sm" variant="outline" icon={Plus} onClick={() => setRoomOpen(true)}>Create Room</Button>
          <Button size="sm" icon={Plus} onClick={() => setBedOpen(true)}>Add Bed</Button>
        </div>
      </div>

      {/* Ward Occupancy & Bed Editor */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {wards.map((w) => {
          const occ = (w.beds || []).filter((b) => b.status === 'OCCUPIED').length;
          const avail = (w.beds || []).filter((b) => b.status === 'AVAILABLE').length;
          return (
            <Card key={w.id} title={`${w.name} (${w.code})`} subtitle={`${w.wardType} • ${w.floor} • Occupied ${occ}/${w.beds?.length || 0} (Avail: ${avail})`}>
              <div className="flex flex-wrap gap-2">
                {(w.beds || []).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setEditBed({ ...b })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#E8EAED] px-2.5 py-1.5 text-xs hover:border-[#2563EB] dark:border-slate-700"
                  >
                    <span className="font-semibold">{b.bedNumber}</span>
                    <Badge tone={b.status === 'AVAILABLE' ? 'success' : b.status === 'OCCUPIED' ? 'rose' : 'amber'}>
                      {b.status}
                    </Badge>
                    <Edit3 className="h-3 w-3 text-slate-400" />
                  </button>
                ))}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Existing Atomic Admission/Transfer/Bed Allocation Board */}
      <BedsIpdEmergencyModule view={view === 'beds' ? 'beds' : 'ipd'} />

      {/* Bed Allocation History */}
      <Card title={`Bed Allocation Audit History (${allocations.length})`}>
        {allocations.length === 0 ? (
          <p className="text-xs text-[#626A73]">No historical bed allocations recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E8EAED] text-[11px] uppercase text-[#626A73] dark:border-slate-800">
                  <th className="py-2 pr-3">Patient</th>
                  <th className="py-2 pr-3">Ward / Bed</th>
                  <th className="py-2 pr-3">Allocated</th>
                  <th className="py-2 pr-3">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8EAED] dark:divide-slate-800">
                {allocations.map((al) => (
                  <tr key={al.id}>
                    <td className="py-2 pr-3 font-semibold">{al.admission?.patient?.firstName} {al.admission?.patient?.lastName} ({al.admission?.patient?.mrn})</td>
                    <td className="py-2 pr-3">{al.bed?.ward?.name} • {al.bed?.bedNumber}</td>
                    <td className="py-2 pr-3 text-[#626A73]">{formatDateTime(al.allocatedAt)}</td>
                    <td className="py-2 pr-3"><Badge tone={al.isActive ? 'teal' : 'neutral'}>{al.isActive ? 'Active' : 'Released'}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={wardOpen} onClose={() => setWardOpen(false)} title="Create Ward">
        <form onSubmit={handleCreateWard} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Ward Code" placeholder="SURG-W1" value={wardForm.code} onChange={(e) => setWardForm((p) => ({ ...p, code: e.target.value }))} required />
            <Input label="Ward Name" placeholder="Surgical Ward A" value={wardForm.name} onChange={(e) => setWardForm((p) => ({ ...p, name: e.target.value }))} required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold">Ward Type</label>
              <select value={wardForm.wardType} onChange={(e) => setWardForm((p) => ({ ...p, wardType: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <Input label="Floor" value={wardForm.floor} onChange={(e) => setWardForm((p) => ({ ...p, floor: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setWardOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Ward</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={roomOpen} onClose={() => setRoomOpen(false)} title="Create Room">
        <form onSubmit={handleCreateRoom} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Ward</label>
            <select value={roomForm.wardId} onChange={(e) => setRoomForm((p) => ({ ...p, wardId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Room Number" placeholder="201-A" value={roomForm.roomNumber} onChange={(e) => setRoomForm((p) => ({ ...p, roomNumber: e.target.value }))} required />
            <div>
              <label className="mb-1 block text-xs font-semibold">Room Type</label>
              <select value={roomForm.roomType} onChange={(e) => setRoomForm((p) => ({ ...p, roomType: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setRoomOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Save Room</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={bedOpen} onClose={() => setBedOpen(false)} title="Add Bed">
        <form onSubmit={handleCreateBed} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-semibold">Ward</label>
            <select value={bedForm.wardId} onChange={(e) => setBedForm((p) => ({ ...p, wardId: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
              {wards.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Input label="Bed Number" placeholder="B-205" value={bedForm.bedNumber} onChange={(e) => setBedForm((p) => ({ ...p, bedNumber: e.target.value }))} required />
            <div>
              <label className="mb-1 block text-xs font-semibold">Bed Type</label>
              <select value={bedForm.bedType} onChange={(e) => setBedForm((p) => ({ ...p, bedType: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
            <Input type="number" label="Daily Rate (INR)" value={bedForm.dailyRate} onChange={(e) => setBedForm((p) => ({ ...p, dailyRate: e.target.value }))} required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setBedOpen(false)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy}>Create Bed</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={Boolean(editBed)} onClose={() => setEditBed(null)} title="Edit Bed Details">
        {editBed && (
          <form onSubmit={handleUpdateBed} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <Input label="Bed Number" value={editBed.bedNumber} onChange={(e) => setEditBed((p) => ({ ...p, bedNumber: e.target.value }))} required />
              <Input type="number" label="Daily Rate" value={editBed.dailyRate} onChange={(e) => setEditBed((p) => ({ ...p, dailyRate: e.target.value }))} required />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Status</label>
              <select value={editBed.status} onChange={(e) => setEditBed((p) => ({ ...p, status: e.target.value }))} className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
                {['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'MAINTENANCE'].map((st) => <option key={st} value={st}>{st}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" size="sm" onClick={() => setEditBed(null)}>Cancel</Button>
              <Button type="submit" size="sm" loading={busy}>Save Bed</Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
