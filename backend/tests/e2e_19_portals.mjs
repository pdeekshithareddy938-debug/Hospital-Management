import { PORTALS } from '../../shared/portals.js';

const BASE = 'http://localhost:5055/api/v2';

async function api(path, { method = 'GET', token = null, body = null } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

async function run() {
  const h = await api('/health');
  assert(h.status === 200 && h.json.databaseConnected, 'Health failed');
  console.log('PASS 1: Backend v2 health & micro360_smart_hms database verified');

  // Login ALL 11 main portals (across all 19 constituent roles) & verify dashboard API + role lock
  const tokens = {};
  for (const p of PORTALS) {
    const accounts = p.demoAccounts || [{ role: p.role, email: p.email }];
    for (const acc of accounts) {
      const pwd = acc.role === 'SUPER_ADMIN' ? 'Micro360@Super1' : 'Micro360@Demo1';
      const r = await api('/auth/login', { method: 'POST', body: { identifier: acc.email, password: pwd, portalKey: p.key } });
      assert(r.status === 200 && r.json.data?.accessToken, `Portal login failed for ${p.key} (${acc.role}): ${r.status}`);
      tokens[acc.role] = r.json.data.accessToken;
      const dash = await api(`/portals/${p.key}/dashboard`, { token: r.json.data.accessToken });
      assert(dash.status === 200 && Array.isArray(dash.json.data?.cards), `Dashboard failed for ${p.key} (${acc.role})`);
    }
  }
  tokens.PHARMACY = tokens.PHARMACIST;
  tokens.LABORATORY = tokens.LAB_TECHNICIAN;
  tokens.RADIOLOGY = tokens.RADIOLOGIST;
  tokens.BILLING = tokens.BILLING_OFFICER;
  tokens.EMERGENCY = tokens.EMERGENCY_COORDINATOR;
  tokens.OPERATION_THEATRE = tokens.OT_MANAGER;
  tokens.WARD_BED = tokens.BED_MANAGER;
  tokens.INSURANCE = tokens.INSURANCE_COORDINATOR;
  tokens.INVENTORY = tokens.INVENTORY_MANAGER;
  tokens.HR = tokens.HR_MANAGER;
  tokens.IPD = tokens.IPD_COORDINATOR;
  tokens.RECEPTION = tokens.RECEPTIONIST;

  // Verify submodule-level RBAC inside consolidated Finance & Admin portal
  assert((await api('/hr', { token: tokens.BILLING_OFFICER })).status === 403, 'Billing officer must not read HR payroll');
  assert((await api('/insurance', { token: tokens.HR_MANAGER })).status === 403, 'HR manager must not read Insurance TPA');

  for (const lockedKey of ['DOCTOR', 'DIAGNOSTICS', 'FINANCE_ADMIN', 'OPERATIONS_ANALYTICS']) {
    const wrongPortal = await api('/auth/login', { method: 'POST', body: { identifier: 'patient@micro360.demo', password: 'Micro360@Demo1', portalKey: lockedKey } });
    assert(wrongPortal.status === 403, `Wrong portal rejection failed for ${lockedKey}`);
  }
  console.log(`PASS 2: All 11 Main Portals & 19 Roles authenticated, loaded live dashboards & enforced cross-portal RBAC (403)`);

  // End-to-End Hospital Patient Journey
  const stamp = Date.now().toString().slice(-6);
  const patEmail = `smart.pat.${stamp}@example.test`;
  const reg = await api('/auth/register-patient', {
    method: 'POST',
    body: { firstName: 'Riya', lastName: `Smart${stamp}`, email: patEmail, phone: `+91-95${stamp}11`, password: 'Smart@User123', dateOfBirth: '1993-08-12', gender: 'FEMALE', bloodGroup: 'A+' },
  });
  assert(reg.status === 201 && reg.json.data?.patient?.mrn, 'Patient registration failed');
  const patient = reg.json.data.patient;
  const patLogin = await api('/auth/login', { method: 'POST', body: { identifier: patEmail, password: 'Smart@User123', portalKey: 'PATIENT' } });
  const patTok = patLogin.json.data.accessToken;

  const docs = (await api('/doctors?date=' + new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10), { token: patTok })).json.data.doctors;
  const openSlot = docs[0].slots.find((s) => s.available);
  const book = await api('/appointments', { method: 'POST', token: patTok, body: { doctorId: docs[0].id, departmentId: docs[0].departmentId, scheduledAt: openSlot.iso, reason: 'E2E Smart Cardiac Checkup' } });
  assert(book.status === 201, 'Booking failed');
  const aptId = book.json.data.appointment.id;

  // Reception check-in & dup check-in lock
  const chk = await api(`/appointments/${aptId}`, { method: 'PATCH', token: tokens.RECEPTION, body: { status: 'CHECKED_IN' } });
  assert(chk.status === 200 && chk.json.data.appointment.status === 'CHECKED_IN', 'Reception check-in failed');
  const dupChk = await api(`/appointments/${aptId}`, { method: 'PATCH', token: tokens.RECEPTION, body: { status: 'CHECKED_IN' } });
  assert(dupChk.status === 409, 'Dup check-in guard failed');

  // Doctor consult + prescription
  const phrData = (await api('/pharmacy', { token: tokens.PHARMACY })).json.data;
  const med = phrData.medicines[0];
  const validBatch = med.batches.find((b) => new Date(b.expiryDate) > new Date() && b.quantity >= 4);
  const qtyBefore = validBatch.quantity;

  const consult = await api('/clinical/consultations', {
    method: 'POST',
    token: tokens.DOCTOR,
    body: { appointmentId: aptId, patientId: patient.id, symptoms: 'Mild tachycardia', notes: 'ECG normal', diagnosis: 'Sinus tachycardia', treatmentPlan: 'Hydration & Rx', rxItems: [{ medicineId: med.id, dosage: med.strength, frequency: '1-0-1', quantity: 4 }] },
  });
  assert(consult.status === 201 && consult.json.data.prescription?.id, 'Doctor consult/Rx failed');
  const rxId = consult.json.data.prescription.id;

  // Lab Order + Result + Privacy Shield + Release
  const cat = (await api('/lab/catalog', { token: tokens.DOCTOR })).json.data.tests;
  const lo = await api('/lab/orders', { method: 'POST', token: tokens.DOCTOR, body: { patientId: patient.id, testId: cat[0].id } });
  assert(lo.status === 201 && lo.json.data.invoice?.id, 'Lab order failed');
  const loId = lo.json.data.order.id;
  await api(`/lab/orders/${loId}`, { method: 'PATCH', token: tokens.LABORATORY, body: { status: 'VERIFIED', value: '8.2' } });
  const patPreLab = (await api('/lab/orders', { token: patTok })).json.data.orders.find((o) => o.id === loId);
  assert(patPreLab && patPreLab.result === null, 'Privacy leak: patient saw unreleased lab result!');
  await api(`/lab/orders/${loId}`, { method: 'PATCH', token: tokens.LABORATORY, body: { status: 'RELEASED' } });
  const patPostLab = (await api('/lab/orders', { token: patTok })).json.data.orders.find((o) => o.id === loId);
  assert(patPostLab?.status === 'RELEASED' && patPostLab.result?.value === '8.2', 'Released lab not visible to patient');

  // Pharmacy dispense -> stock decrement -> billing
  const disp = await api('/pharmacy/dispense', { method: 'POST', token: tokens.PHARMACY, body: { prescriptionId: rxId, medicineId: med.id, batchId: validBatch.id, quantity: 4 } });
  assert(disp.status === 201 && disp.json.data.invoice?.id, 'Pharmacy dispense failed');
  const qtyAfter = (await api('/pharmacy', { token: tokens.PHARMACY })).json.data.medicines.find((m) => m.id === med.id).batches.find((b) => b.id === validBatch.id).quantity;
  assert(qtyAfter === qtyBefore - 4, 'Pharmacy stock decrement mismatch');

  // Billing payments
  const invs = (await api('/billing/invoices', { token: patTok })).json.data.invoices;
  assert(invs.length >= 2, 'Patient invoices missing');
  for (const inv of invs) {
    if (inv.status !== 'PAID') {
      const pay = await api('/billing/payments', { method: 'POST', token: tokens.BILLING, body: { invoiceId: inv.id, amount: Number(inv.totalAmount) - Number(inv.paidAmount), method: 'UPI' } });
      assert(pay.status === 201 && pay.json.data.invoice.status === 'PAID', 'Payment failed');
    }
  }

  // Admission -> Bed lock -> Nurse vitals -> Discharge -> Bed release
  const freeBed = (await api('/wards-beds', { token: tokens.WARD_BED })).json.data.wards.flatMap((w) => w.beds).find((b) => b.status === 'AVAILABLE');
  const adm = await api('/admissions', { method: 'POST', token: tokens.IPD, body: { patientId: patient.id, attendingDoctorId: docs[0].id, bedId: freeBed.id, diagnosis: 'Inpatient observation' } });
  assert(adm.status === 201, 'Admission failed');
  const admId = adm.json.data.admission.id;
  assert((await api('/admissions', { method: 'POST', token: tokens.IPD, body: { patientId: patient.id, attendingDoctorId: docs[0].id, bedId: freeBed.id } })).status === 409, 'Double-book bed guard failed');
  assert((await api('/clinical/nursing', { method: 'POST', token: tokens.NURSE, body: { entryType: 'VITALS', patientId: patient.id, bpSystolic: 118, bpDiastolic: 76, pulse: 72, temperature: 36.6, spo2: 99 } })).status === 201, 'Nurse vitals failed');
  assert((await api(`/admissions/${admId}/discharge`, { method: 'POST', token: tokens.DOCTOR, body: { doctorApproved: true, billingCleared: true, summaryText: 'Stable' } })).status === 200, 'Discharge failed');
  assert((await api(`/beds/${freeBed.id}/status`, { method: 'PATCH', token: tokens.WARD_BED, body: { status: 'AVAILABLE' } })).status === 200, 'Bed release failed');

  console.log(`PASS 3: Complete E2E Journey (${patient.mrn}) across Patient->Reception->Doctor->Lab->Pharmacy->Billing->IPD->Nurse->Discharge passed!`);

  // Extended Functional Integration Checks: Emergency, OT, Insurance, Inventory, HR, Patient Profile & Feedback
  const emg = await api('/emergencies', { method: 'POST', token: tokens.EMERGENCY, body: { patientId: patient.id, triageLevel: 'EMERGENT', chiefComplaint: 'Acute chest pain E2E' } });
  assert(emg.status === 201 && emg.json.data.case?.id, 'Emergency intake failed');
  assert((await api(`/emergencies/${emg.json.data.case.id}`, { method: 'PATCH', token: tokens.EMERGENCY, body: { status: 'IN_TREATMENT' } })).status === 200, 'Emergency update failed');

  const otData = (await api('/ot', { token: tokens.OPERATION_THEATRE })).json.data;
  const otStart = new Date(Date.now() + (100 + (Number(stamp.slice(-3)) % 200)) * 3600000).toISOString();
  const sNoWho = await api('/ot/surgeries', { method: 'POST', token: tokens.OPERATION_THEATRE, body: { otId: otData.theatres[0].id, patientId: patient.id, procedureName: 'Diagnostic Laparoscopy', surgeonName: 'Dr. Elena Vance', anaesthetist: 'Dr. Nair', scheduledStart: otStart, checklistOk: false } });
  assert(sNoWho.status === 201 && sNoWho.json.data.surgery?.id, 'OT schedule failed');
  const sConflict = await api('/ot/surgeries', { method: 'POST', token: tokens.OPERATION_THEATRE, body: { otId: otData.theatres[0].id, patientId: patient.id, procedureName: 'Overlap Op', surgeonName: 'Dr. Elena Vance', anaesthetist: 'Dr. Nair', scheduledStart: otStart, checklistOk: true } });
  assert(sConflict.status === 409, 'OT conflict guard failed');
  const sGate = await api(`/ot/surgeries/${sNoWho.json.data.surgery.id}`, { method: 'PATCH', token: tokens.OPERATION_THEATRE, body: { status: 'IN_PROGRESS', checklistOk: false } });
  assert(sGate.status === 400, 'WHO checklist gate failed');
  assert((await api(`/ot/surgeries/${sNoWho.json.data.surgery.id}`, { method: 'PATCH', token: tokens.OPERATION_THEATRE, body: { status: 'IN_PROGRESS', checklistOk: true } })).status === 200, 'OT start failed');

  const insData = (await api('/insurance', { token: tokens.INSURANCE })).json.data;
  const clm = await api('/insurance/claims', { method: 'POST', token: tokens.INSURANCE, body: { patientId: patient.id, providerId: insData.providers[0].id, claimedAmount: 18500 } });
  assert(clm.status === 201 && clm.json.data.claim?.id, 'Insurance claim create failed');
  assert((await api(`/insurance/claims/${clm.json.data.claim.id}`, { method: 'PATCH', token: tokens.INSURANCE, body: { status: 'APPROVED', approvedAmount: 16000 } })).status === 200, 'Insurance approve failed');

  const invData = (await api('/inventory', { token: tokens.INVENTORY })).json.data;
  const newSku = await api('/inventory/items', { method: 'POST', token: tokens.INVENTORY, body: { code: `SYR-${stamp}`, name: 'Disposable Syringe 5ml', category: 'CONSUMABLE', stockQty: 15, reorderLevel: 10, unitCost: 25, supplierId: invData.suppliers[0].id } });
  assert(newSku.status === 201 && newSku.json.data.item?.id, 'Inventory item create failed');
  const po = await api('/inventory/purchase-orders', { method: 'POST', token: tokens.INVENTORY, body: { supplierId: invData.suppliers[0].id, itemsSummary: 'Syringes x50', totalValue: 1250 } });
  assert(po.status === 201 && po.json.data.po?.id, 'PO create failed');
  const grn = await api('/inventory/purchase-orders', { method: 'POST', token: tokens.INVENTORY, body: { action: 'RECEIVE', poId: po.json.data.po.id, inventoryItemId: newSku.json.data.item.id, acceptedQty: 50 } });
  assert(grn.status === 201, 'GRN receive failed');
  const skuAfter = (await api('/inventory', { token: tokens.INVENTORY })).json.data.items.find((i) => i.id === newSku.json.data.item.id);
  assert(skuAfter.stockQty === 65, `Expected GRN stock increment to 65, got ${skuAfter.stockQty}`);

  const hrData = (await api('/hr', { token: tokens.HR })).json.data;
  assert((await api('/hr/entries', { method: 'POST', token: tokens.HR, body: { type: 'ATTENDANCE', staffId: hrData.staff[0].id, shift: 'DAY', status: 'PRESENT' } })).status === 201, 'HR attendance failed');
  assert((await api('/auth/profile', { method: 'PATCH', token: patTok, body: { bloodGroup: 'A+', allergies: 'None' } })).status === 200, 'Patient profile update failed');
  assert((await api('/feedback', { method: 'POST', token: patTok, body: { authorName: 'Riya Smart', department: 'Cardiology', rating: 5, comment: 'Smooth connected E2E journey!' } })).status === 201, 'Patient feedback failed');
  console.log('PASS 4: Emergency, OT (Conflict + WHO Gate), Insurance, Inventory+GRN Stock (+50), HR, Profile & Feedback verified!');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
