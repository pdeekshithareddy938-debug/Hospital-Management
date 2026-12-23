import { useCallback, useEffect, useState } from 'react';
import { BellRing, CheckCircle2, ClipboardList, Play, RefreshCw, SkipForward } from 'lucide-react';
import { erpService } from '../../services/erpService';
import { useToast } from '../../context/ToastContext';
import { useSocket } from '../../context/SocketContext';
import { Badge, Button, Card } from '../../components/ui';

export function ReceptionQueueDisplayModule() {
  const { addToast } = useToast();
  const { events } = useSocket();
  const [queueData, setQueueData] = useState({ nowServing: null, waiting: [], pendingCheckIn: [] });
  const [doctors, setDoctors] = useState([]);
  const [doctorId, setDoctorId] = useState('');
  const [loading, setLoading] = useState(true);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const [qRes, docList] = await Promise.all([
        erpService.getLiveQueue({ doctorId }),
        erpService.listReceptionDoctors(),
      ]);
      setQueueData(qRes);
      setDoctors(docList);
    } catch (err) {
      addToast({ title: 'Queue Load Failed', message: err.message, tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [doctorId, addToast]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  // Auto-refresh on real-time Socket.IO queue events
  useEffect(() => {
    if (events.length > 0) loadQueue();
  }, [events.length, loadQueue]);

  const runAction = async (action, appointmentId = null) => {
    try {
      const res = await erpService.performQueueAction({
        action,
        doctorId: doctorId || null,
        appointmentId,
      });
      addToast({ title: 'Queue Updated', message: res.message, tone: 'success' });
      await loadQueue();
    } catch (err) {
      addToast({ title: 'Queue Notice', message: err.message, tone: 'warning' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <ClipboardList className="h-6 w-6 text-[#2563EB]" />
            Live Token Generation & OPD Queue Board
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            Real-time Socket.IO patient display: Now Serving, Waiting Tokens, Recall, Skip, and Completion controls.
          </p>
        </div>
        <div className="flex gap-2">
          <select value={doctorId} onChange={(e) => setDoctorId(e.target.value)} className="h-9 rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]">
            <option value="">All Doctor Queues</option>
            {doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
          <Button size="sm" icon={Play} onClick={() => runAction('CALL_NEXT')}>Call Next Token</Button>
          <Button size="sm" variant="outline" icon={RefreshCw} loading={loading} onClick={loadQueue}>Refresh</Button>
        </div>
      </div>

      {/* Patient-Facing Now Serving Display */}
      <Card title="Now Serving Token Display">
        {queueData.nowServing ? (
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#2563EB]/30 bg-[#2563EB]/5 p-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">Currently In Consultation</p>
              <p className="mt-1 text-3xl font-extrabold text-[#171717] dark:text-white">
                Token #{queueData.nowServing.tokenNumber}
              </p>
              <p className="mt-1 text-sm font-medium">
                {queueData.nowServing.patient?.firstName} {queueData.nowServing.patient?.lastName} ({queueData.nowServing.patient?.mrn})
              </p>
              <p className="text-xs text-[#626A73]">
                Dr. {queueData.nowServing.doctor?.user?.firstName} {queueData.nowServing.doctor?.user?.lastName} • {queueData.nowServing.department?.name}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" icon={BellRing} onClick={() => runAction('RECALL', queueData.nowServing.id)}>Recall</Button>
              <Button size="sm" variant="outline" icon={SkipForward} onClick={() => runAction('SKIP', queueData.nowServing.id)}>Skip / No-Show</Button>
              <Button size="sm" icon={CheckCircle2} onClick={() => runAction('COMPLETE', queueData.nowServing.id)}>Mark Completed</Button>
            </div>
          </div>
        ) : (
          <p className="py-6 text-center text-xs text-[#626A73]">
            No token currently called into consultation. Click "Call Next Token" when ready.
          </p>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card title={`Waiting Queue (Checked In: ${queueData.waiting?.length || 0})`}>
          {(queueData.waiting || []).length === 0 ? (
            <p className="text-xs text-[#626A73]">No patients currently waiting after check-in.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {queueData.waiting.map((w, idx) => (
                <div key={w.id} className="flex items-center justify-between rounded-xl border border-[#E8EAED] px-3 py-2.5 dark:border-slate-800">
                  <div>
                    <p className="font-bold text-[#2563EB]">Token #{w.tokenNumber} • {w.patient?.firstName} {w.patient?.lastName}</p>
                    <p className="text-[11px] text-[#626A73]">
                      Dr. {w.doctor?.user?.firstName} {w.doctor?.user?.lastName} • Est. Wait ~{(idx + 1) * 10} min
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="outline" icon={BellRing} onClick={() => runAction('RECALL', w.id)}>Recall</Button>
                    <Button size="sm" variant="outline" icon={SkipForward} onClick={() => runAction('SKIP', w.id)}>Skip</Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card title={`Scheduled / Pending Check-in (${queueData.pendingCheckIn?.length || 0})`}>
          {(queueData.pendingCheckIn || []).length === 0 ? (
            <p className="text-xs text-[#626A73]">All upcoming appointments are checked in.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {queueData.pendingCheckIn.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#E8EAED] px-3 py-2.5 dark:border-slate-800">
                  <div>
                    <p className="font-semibold">{p.appointmentNo} • {p.patient?.firstName} {p.patient?.lastName}</p>
                    <p className="text-[11px] text-[#626A73]">Dr. {p.doctor?.user?.firstName} {p.doctor?.user?.lastName}</p>
                  </div>
                  <Badge tone="brand">{p.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
