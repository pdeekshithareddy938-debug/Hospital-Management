import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck } from 'lucide-react';
import { erpService } from '../services/erpService';
import { Badge, Button, Card, Input, Modal } from '../components/ui';
import { useToast } from '../context/ToastContext';

export function DischargeWorkflowModule() {
  const { addToast } = useToast();
  const [admissions, setAdmissions] = useState([]);
  const [selected, setSelected] = useState(null);
  const [clearances, setClearances] = useState({
    doctorCleared: true,
    nursingCleared: true,
    pharmacyCleared: true,
    billingCleared: true,
    insuranceCleared: true,
    dischargeSummary: 'Patient clinically stable at discharge; follow-up scheduled in 7 days.',
  });
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      setAdmissions(await erpService.listAdmissions());
    } catch {
      // Handled gracefully
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleFinalizeDischarge = async (e) => {
    e.preventDefault();
    if (!selected) return;
    setBusy(true);
    try {
      await erpService.dischargeAdmission(selected.id, clearances);
      addToast({
        title: 'Discharge Approved',
        message: `${selected.admissionNo} discharged with multi-department clearances; bed marked CLEANING.`,
        tone: 'success',
      });
      setSelected(null);
      load();
    } catch (err) {
      addToast({ title: 'Discharge Blocked', message: err.message, tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Discharge Management & Multi-Department Clearance</h1>
        <p className="text-xs text-[#626A73] dark:text-slate-400">
          Requires Doctor, Nursing, Pharmacy, and Billing clearances before releasing the bed.
        </p>
      </div>

      <Card title="Inpatient Admissions Ready for Discharge Processing">
        {admissions.length === 0 ? (
          <p className="text-xs text-[#626A73]">No IPD admissions currently recorded.</p>
        ) : (
          <div className="space-y-2.5">
            {admissions.map((adm) => (
              <div key={adm.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E8EAED] p-3.5 text-xs dark:border-slate-800">
                <div>
                  <p className="font-semibold">
                    {adm.admissionNo} — {adm.patient?.firstName} {adm.patient?.lastName} ({adm.patient?.mrn})
                  </p>
                  <p className="text-[#626A73]">
                    Bed: {adm.bed?.bedNumber || '—'} • Diagnosis: {adm.admissionDiagnosis || '—'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={adm.status === 'DISCHARGED' ? 'teal' : 'brand'}>{adm.status}</Badge>
                  {adm.status !== 'DISCHARGED' && (
                    <Button size="sm" icon={ClipboardCheck} onClick={() => setSelected(adm)}>
                      Process Clearances
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Discharge Clearance: ${selected?.admissionNo || ''}`}
        subtitle="All clinical and billing departments must clear before final discharge approval."
      >
        <form onSubmit={handleFinalizeDischarge} className="space-y-3 text-xs">
          {[
            { key: 'doctorCleared', label: 'Doctor Clinical Clearance & Discharge Summary' },
            { key: 'nursingCleared', label: 'Nursing Handover & IV Line Removal Clearance' },
            { key: 'pharmacyCleared', label: 'Pharmacy Unused Medication Return Clearance' },
            { key: 'billingCleared', label: 'Final Billing Settlement Clearance' },
            { key: 'insuranceCleared', label: 'Insurance / TPA Clearance (If Applicable)' },
          ].map((chk) => (
            <label key={chk.key} className="flex items-center gap-2.5 rounded-lg border border-[#E8EAED] p-2.5 dark:border-slate-700">
              <input
                type="checkbox"
                checked={clearances[chk.key]}
                onChange={(e) => setClearances({ ...clearances, [chk.key]: e.target.checked })}
              />
              <span className="font-medium">{chk.label}</span>
            </label>
          ))}
          <Input
            id="dc-sum"
            label="Final Discharge Summary"
            required
            value={clearances.dischargeSummary}
            onChange={(e) => setClearances({ ...clearances, dischargeSummary: e.target.value })}
          />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setSelected(null)}>Cancel</Button>
            <Button type="submit" size="sm" loading={busy} icon={CheckCircle2}>Approve Final Discharge</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
