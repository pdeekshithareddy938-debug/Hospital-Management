import { useEffect, useState } from 'react';
import { FlaskConical, Pill, Plus, Printer, RotateCcw, ScanLine } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';
import { formatDateOnly } from '../utilities/formatters';

export function DiagnosticsPharmacyModule({ mode = 'laboratory' }) {
  const { addToast } = useToast();
  const [labData, setLabData] = useState({ orders: [], catalog: [] });
  const [radOrders, setRadOrders] = useState([]);
  const [medicines, setMedicines] = useState([]);
  const [patients, setPatients] = useState([]);
  const [openModal, setOpenModal] = useState(false);
  const [openMedModal, setOpenMedModal] = useState(false);
  const [selectedPatientForRx, setSelectedPatientForRx] = useState('');
  const [autoBillRx, setAutoBillRx] = useState(true);
  const [labForm, setLabForm] = useState({ patientId: '', testCode: 'CBC', priority: 'ROUTINE' });
  const [radForm, setRadForm] = useState({ patientId: '', modality: 'XRAY', studyName: 'Chest X-Ray PA View' });
  const [medForm, setMedForm] = useState({
    sku: '',
    genericName: '',
    brandName: '',
    category: 'General',
    dosageForm: 'Tablet',
    strength: '500mg',
    unitPrice: 15,
    batchNumber: '',
    expiryDate: '2027-12-31',
    quantity: 100,
  });

  const load = async () => {
    try {
      const pats = await erpService.listPatients();
      setPatients(pats);
      if (pats[0]) {
        setLabForm((f) => ({ ...f, patientId: f.patientId || pats[0].id }));
        setRadForm((f) => ({ ...f, patientId: f.patientId || pats[0].id }));
        setSelectedPatientForRx((prev) => prev || pats[0].id);
      }
      if (mode === 'laboratory') setLabData(await erpService.listLabOrders());
      if (mode === 'radiology') setRadOrders(await erpService.listRadiologyOrders());
      if (mode === 'pharmacy') setMedicines(await erpService.listPharmacyMedicines());
    } catch (err) {
      addToast({ title: 'Load Error', message: err.message, tone: 'error' });
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const handleOrderLab = async (e) => {
    e.preventDefault();
    try {
      await erpService.createLabOrder(labForm);
      addToast({ title: 'Lab Order Created', message: 'Specimen barcode generated.', tone: 'success' });
      setOpenModal(false);
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleLabStage = async (orderId, nextStatus, resultValue = undefined) => {
    try {
      await erpService.updateLabOrder(orderId, {
        status: nextStatus,
        ...(resultValue ? { resultValue } : {}),
        isCritical: false,
      });
      addToast({ title: 'Lab Workflow Updated', message: `Stage moved to ${nextStatus}.`, tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleOrderRad = async (e) => {
    e.preventDefault();
    try {
      await erpService.createRadiologyOrder(radForm);
      addToast({ title: 'Imaging Ordered', message: 'DICOM study UID assigned.', tone: 'success' });
      setOpenModal(false);
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    try {
      await erpService.addMedicine(medForm);
      addToast({ title: 'Medicine Added', message: 'Catalog & initial batch saved.', tone: 'success' });
      setOpenMedModal(false);
      load();
    } catch (err) {
      addToast({ title: 'Error', message: err.message, tone: 'error' });
    }
  };

  const handleDispense = async (batchId) => {
    try {
      const res = await erpService.dispenseMedicine({
        batchId,
        quantity: 5,
        patientId: selectedPatientForRx || null,
        createInvoice: autoBillRx && Boolean(selectedPatientForRx),
      });
      addToast({ title: 'Dispensed', message: res.message, tone: 'success' });
      load();
    } catch (err) {
      addToast({ title: 'Dispense Blocked', message: err.message, tone: 'error' });
    }
  };

  const handleReturn = async (batchId) => {
    try {
      const res = await erpService.returnMedicine({ batchId, quantity: 1 });
      addToast({ title: 'Stock Returned', message: res.message, tone: 'info' });
      load();
    } catch (err) {
      addToast({ title: 'Return Error', message: err.message, tone: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {mode === 'laboratory' ? 'Laboratory Workflow (LIS)' : mode === 'radiology' ? 'Radiology & PACS Imaging' : 'Pharmacy, Batch & Expiry Control'}
          </h1>
          <p className="text-xs text-[#626A73] dark:text-slate-400">
            {mode === 'pharmacy'
              ? 'Batch-tracked stock deduction, auto-billing, returns, and strict expired-batch transaction locks.'
              : 'Ordering, sample/DICOM tracking, result verification, and printable reporting.'}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" icon={Printer} onClick={() => window.print()}>
            Print Report
          </Button>
          {mode === 'pharmacy' ? (
            <Button icon={Plus} onClick={() => setOpenMedModal(true)}>Add Medicine & Batch</Button>
          ) : (
            <Button icon={mode === 'laboratory' ? FlaskConical : ScanLine} onClick={() => setOpenModal(true)}>
              {mode === 'laboratory' ? 'New Lab Order' : 'New Imaging Request'}
            </Button>
          )}
        </div>
      </div>

      {mode === 'laboratory' && (
        <Card title="Pathology Orders (Order → Sample Collection → Processing → Verified)">
          <div className="space-y-2.5">
            {labData.orders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{o.orderNo} • {o.testName} <span className="font-mono text-[#2563EB]">[{o.barcode}]</span></p>
                  <p className="text-[#626A73]">{o.patient?.firstName} {o.patient?.lastName} ({o.patient?.mrn}) • Range: {o.referenceRange || '—'} • Result: {o.resultValue || 'Pending'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={o.status === 'VERIFIED' || o.status === 'APPROVED' ? 'teal' : 'amber'}>{o.status}</Badge>
                  {o.status === 'ORDERED' && (
                    <Button size="sm" variant="outline" onClick={() => handleLabStage(o.id, 'SAMPLE_COLLECTED')}>Collect Sample</Button>
                  )}
                  {o.status === 'SAMPLE_COLLECTED' && (
                    <Button size="sm" variant="outline" onClick={() => handleLabStage(o.id, 'PROCESSING')}>Process</Button>
                  )}
                  {(o.status === 'ORDERED' || o.status === 'PROCESSING') && (
                    <Button size="sm" onClick={() => handleLabStage(o.id, 'VERIFIED', 'Normal / Within Reference Range')}>Verify Result</Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {mode === 'radiology' && (
        <Card title="Radiology Orders (DICOM / PACS Ready)">
          <div className="space-y-2">
            {radOrders.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">{o.orderNo} • {o.modality}: {o.studyName}</p>
                  <p className="font-mono text-[11px] text-[#626A73]">DICOM UID: {o.dicomStudyUid}</p>
                </div>
                <Badge tone="brand">{o.status}</Badge>
              </div>
            ))}
          </div>
        </Card>
      )}

      {mode === 'pharmacy' && (
        <div className="space-y-4">
          <Card title="Dispensing & Auto-Billing Options">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2">
                <label className="font-medium">Patient for Pharmacy Bill:</label>
                <select
                  value={selectedPatientForRx}
                  onChange={(e) => setSelectedPatientForRx(e.target.value)}
                  className="h-9 rounded-lg border border-[#E8EAED] px-2.5 text-xs dark:border-slate-700 dark:bg-[#0B1320]"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>
                  ))}
                </select>
              </div>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={autoBillRx} onChange={(e) => setAutoBillRx(e.target.checked)} />
                <span>Automatically generate Pharmacy Invoice on dispense</span>
              </label>
            </div>
          </Card>

          {medicines.map((med) => (
            <Card key={med.id} title={`${med.brandName} (${med.genericName} ${med.strength})`} subtitle={`SKU: ${med.sku} • ${med.dosageForm}`}>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {med.batches.map((b) => {
                  const isExpired = new Date(b.expiryDate) <= new Date();
                  return (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E8EAED] p-3 text-xs dark:border-slate-800">
                      <div>
                        <p className="font-mono font-semibold">{b.batchNumber}</p>
                        <p className="text-[#626A73]">Qty: {b.quantity} • Exp: {formatDateOnly(b.expiryDate)}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge tone={isExpired ? 'rose' : 'teal'}>{isExpired ? 'EXPIRED (LOCKED)' : 'ACTIVE'}</Badge>
                        <Button size="sm" variant={isExpired ? 'danger' : 'outline'} icon={Pill} onClick={() => handleDispense(b.id)}>
                          Dispense 5
                        </Button>
                        {!isExpired && (
                          <Button size="sm" variant="ghost" icon={RotateCcw} onClick={() => handleReturn(b.id)} title="Return 1 unit">
                            +1
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal isOpen={openModal} onClose={() => setOpenModal(false)} title={mode === 'laboratory' ? 'Order Lab Investigation' : 'Schedule Radiology Study'}>
        {mode === 'laboratory' ? (
          <form onSubmit={handleOrderLab} className="space-y-3">
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={labForm.patientId} onChange={(e) => setLabForm({ ...labForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={labForm.testCode} onChange={(e) => setLabForm({ ...labForm, testCode: e.target.value })}>
              {labData.catalog.map((t) => <option key={t.code} value={t.code}>{t.name} ({t.code})</option>)}
            </select>
            <Button type="submit" className="w-full">Submit Lab Order</Button>
          </form>
        ) : (
          <form onSubmit={handleOrderRad} className="space-y-3">
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={radForm.patientId} onChange={(e) => setRadForm({ ...radForm, patientId: e.target.value })}>
              {patients.map((p) => <option key={p.id} value={p.id}>{p.mrn} — {p.firstName} {p.lastName}</option>)}
            </select>
            <select className="h-10 w-full rounded-lg border border-[#E8EAED] px-3 text-xs dark:border-slate-700 dark:bg-[#0B1320]" value={radForm.modality} onChange={(e) => setRadForm({ ...radForm, modality: e.target.value })}>
              {['XRAY', 'CT', 'MRI', 'ULTRASOUND'].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            <Input id="rad-st" label="Study Name" value={radForm.studyName} onChange={(e) => setRadForm({ ...radForm, studyName: e.target.value })} />
            <Button type="submit" className="w-full">Schedule Study</Button>
          </form>
        )}
      </Modal>

      <Modal isOpen={openMedModal} onClose={() => setOpenMedModal(false)} title="Add Medicine & Initial Batch">
        <form onSubmit={handleAddMedicine} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Input id="m-sku" label="SKU" required value={medForm.sku} onChange={(e) => setMedForm({ ...medForm, sku: e.target.value })} placeholder="MED-PARA-650" />
          <Input id="m-gen" label="Generic Name" required value={medForm.genericName} onChange={(e) => setMedForm({ ...medForm, genericName: e.target.value })} placeholder="Paracetamol" />
          <Input id="m-brd" label="Brand Name" required value={medForm.brandName} onChange={(e) => setMedForm({ ...medForm, brandName: e.target.value })} placeholder="Dolo 650" />
          <Input id="m-prc" type="number" label="Unit Price" required value={medForm.unitPrice} onChange={(e) => setMedForm({ ...medForm, unitPrice: e.target.value })} />
          <Input id="m-bat" label="Batch Number" required value={medForm.batchNumber} onChange={(e) => setMedForm({ ...medForm, batchNumber: e.target.value })} placeholder="BATCH-2027-01" />
          <Input id="m-exp" type="date" label="Expiry Date" required value={medForm.expiryDate} onChange={(e) => setMedForm({ ...medForm, expiryDate: e.target.value })} />
          <Input id="m-qty" type="number" label="Initial Qty" required value={medForm.quantity} onChange={(e) => setMedForm({ ...medForm, quantity: e.target.value })} />
          <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setOpenMedModal(false)}>Cancel</Button>
            <Button type="submit">Save Medicine</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
