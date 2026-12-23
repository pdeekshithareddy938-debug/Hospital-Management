import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ApiError } from '../utils/ApiError.js';
import { recordAuditLog } from '../services/auditService.js';
import { emitHospitalEvent } from '../config/socket.js';

export const VITAL_LIMITS = {
  bpSystolic: { min: 90, max: 160, label: 'Systolic BP (mmHg)' },
  bpDiastolic: { min: 55, max: 100, label: 'Diastolic BP (mmHg)' },
  heartRate: { min: 50, max: 120, label: 'Pulse Rate (bpm)' },
  temperature: { min: 35.5, max: 38.4, label: 'Temperature (°C)' },
  respiratoryRate: { min: 10, max: 26, label: 'Respiratory Rate (/min)' },
  spo2: { min: 92, max: 100, label: 'SpO2 (%)' },
  bloodGlucose: { min: 70, max: 250, label: 'Blood Glucose (mg/dL)' },
};

export function evaluateVitalAlerts(vitals = {}) {
  const alerts = [];
  const checkRange = (key, val) => {
    if (val === null || val === undefined || val === '') return;
    const num = Number(val);
    if (Number.isNaN(num)) return;
    const limit = VITAL_LIMITS[key];
    if (!limit) return;
    if (num < limit.min) alerts.push({ metric: key, value: num, flag: 'LOW', limit: limit.min, message: `${limit.label} below threshold (${num} < ${limit.min})` });
    if (num > limit.max) alerts.push({ metric: key, value: num, flag: 'HIGH', limit: limit.max, message: `${limit.label} above threshold (${num} > ${limit.max})` });
  };
  checkRange('bpSystolic', vitals.bpSystolic);
  checkRange('bpDiastolic', vitals.bpDiastolic);
  checkRange('heartRate', vitals.heartRate);
  checkRange('temperature', vitals.temperature);
  checkRange('respiratoryRate', vitals.respiratoryRate);
  checkRange('spo2', vitals.spo2);
  checkRange('bloodGlucose', vitals.bloodGlucose);
  return { isAbnormal: alerts.length > 0, alerts };
}

export function parseVitalMetadata(notes) {
  if (!notes) return { clinicalNotes: '', heightCm: null, bloodGlucose: null };
  try {
    const parsed = JSON.parse(notes);
    if (parsed && typeof parsed === 'object' && ('clinicalNotes' in parsed || 'heightCm' in parsed || 'bloodGlucose' in parsed)) {
      return {
        clinicalNotes: parsed.clinicalNotes || '',
        heightCm: parsed.heightCm ?? null,
        bloodGlucose: parsed.bloodGlucose ?? null,
        abnormalAlerts: Array.isArray(parsed.abnormalAlerts) ? parsed.abnormalAlerts : [],
      };
    }
  } catch {
    // Plain text notes fallback
  }
  return { clinicalNotes: String(notes), heightCm: null, bloodGlucose: null, abnormalAlerts: [] };
}

export async function resolveNurseScope(req) {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const staffProfile = await prisma.staffProfile.findUnique({
    where: { userId: req.user.id },
    include: { department: { select: { id: true, name: true } } },
  });
  return { hospitalId, branchId, staffProfile };
}

export async function assertNursePatientScope(req, patientId) {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    include: {
      admissions: {
        where: branchId ? { branchId } : { branch: { hospitalId } },
        orderBy: { admittedAt: 'desc' },
        take: 10,
      },
      emergencyCases: {
        where: branchId ? { branchId } : { branch: { hospitalId } },
        orderBy: { arrivedAt: 'desc' },
        take: 5,
      },
    },
  });
  if (!patient || patient.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Patient record not found.');
  }
  if (req.user.role === 'NURSE') {
    const hasCareAssignment = patient.admissions.length > 0 || patient.emergencyCases.length > 0;
    if (!hasCareAssignment) {
      throw new ApiError(403, 'Access denied: nurses can only access assigned inpatient or emergency care patients.');
    }
  }
  return patient;
}

export const listAssignedPatients = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const q = String(req.query.q || '').trim().toLowerCase();
  const wardFilter = String(req.query.wardId || '').trim();
  const statusFilter = String(req.query.status || 'ACTIVE').trim().toUpperCase();

  const admissions = await prisma.ipdAdmission.findMany({
    where: {
      branch: { hospitalId },
      ...(branchId ? { branchId } : {}),
      ...(statusFilter === 'ACTIVE'
        ? { status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] } }
        : statusFilter !== 'ALL'
          ? { status: statusFilter }
          : {}),
      ...(wardFilter ? { bed: { wardId: wardFilter } } : {}),
    },
    include: {
      patient: {
        include: {
          vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 1 },
          prescriptions: {
            where: { status: { in: ['PENDING', 'PARTIAL', 'DISPENSED'] } },
            include: { items: true },
            orderBy: { createdAt: 'desc' },
            take: 3,
          },
          treatmentPlans: { where: { status: 'ACTIVE' }, orderBy: { startDate: 'desc' }, take: 3 },
        },
      },
      attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      bed: { include: { ward: { select: { id: true, name: true, wardType: true, floor: true } }, room: { select: { roomNumber: true } } } },
    },
    orderBy: { admittedAt: 'desc' },
    take: 80,
  });

  const formatted = admissions
    .map((adm) => {
      const latestVital = adm.patient?.vitalSigns?.[0] || null;
      const meta = parseVitalMetadata(latestVital?.notes);
      const alertEval = latestVital
        ? evaluateVitalAlerts({
            bpSystolic: latestVital.bpSystolic,
            bpDiastolic: latestVital.bpDiastolic,
            heartRate: latestVital.heartRate,
            temperature: latestVital.temperature,
            respiratoryRate: latestVital.respiratoryRate,
            spo2: latestVital.spo2,
            bloodGlucose: meta.bloodGlucose,
          })
        : { isAbnormal: false, alerts: [] };
      return {
        admissionId: adm.id,
        admissionNo: adm.admissionNo,
        status: adm.status,
        admittedAt: adm.admittedAt,
        admissionDiagnosis: adm.admissionDiagnosis,
        patientId: adm.patientId,
        mrn: adm.patient?.mrn,
        patientName: `${adm.patient?.firstName || ''} ${adm.patient?.lastName || ''}`.trim(),
        gender: adm.patient?.gender,
        bloodGroup: adm.patient?.bloodGroup,
        allergies: adm.patient?.allergies || 'No known allergies recorded',
        wardId: adm.bed?.ward?.id || null,
        wardName: adm.bed?.ward?.name || 'Unassigned',
        wardType: adm.bed?.ward?.wardType || null,
        roomNumber: adm.bed?.room?.roomNumber || null,
        bedNumber: adm.bed?.bedNumber || 'Pending Bed',
        attendingDoctor: adm.attendingDoctor?.user ? `Dr. ${adm.attendingDoctor.user.firstName} ${adm.attendingDoctor.user.lastName}` : 'Assigned Clinician',
        latestVital: latestVital
          ? {
              ...latestVital,
              heightCm: meta.heightCm,
              bloodGlucose: meta.bloodGlucose,
              clinicalNotes: meta.clinicalNotes,
            }
          : null,
        vitalAlert: alertEval,
        activePrescriptionsCount: adm.patient?.prescriptions?.length || 0,
        activeInstructionsCount: adm.patient?.treatmentPlans?.length || 0,
      };
    })
    .filter((row) => !q || row.mrn?.toLowerCase().includes(q) || row.patientName.toLowerCase().includes(q) || row.admissionNo.toLowerCase().includes(q));

  res.status(200).json({ success: true, data: { patients: formatted } });
});

export const getNursePatientChart = asyncHandler(async (req, res) => {
  await assertNursePatientScope(req, req.params.id);

  const patient = await prisma.patient.findUnique({
    where: { id: req.params.id },
    include: {
      admissions: {
        include: {
          attendingDoctor: { include: { user: { select: { firstName: true, lastName: true } } } },
          bed: { include: { ward: true, room: true } },
          discharge: true,
        },
        orderBy: { admittedAt: 'desc' },
        take: 10,
      },
      diagnoses: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
      treatmentPlans: {
        include: { doctor: { include: { user: { select: { firstName: true, lastName: true } } } } },
        orderBy: { startDate: 'desc' },
        take: 15,
      },
      prescriptions: {
        include: {
          items: true,
          prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        take: 15,
      },
      vitalSigns: { orderBy: { recordedAt: 'desc' }, take: 30 },
      clinicalNotes: { orderBy: { createdAt: 'desc' }, take: 30 },
      administrations: { orderBy: { administeredAt: 'desc' }, take: 40 },
    },
  });

  const vitalsWithMeta = (patient?.vitalSigns || []).map((v) => {
    const meta = parseVitalMetadata(v.notes);
    return {
      ...v,
      temperature: v.temperature !== null && v.temperature !== undefined ? Number(v.temperature) : null,
      weightKg: v.weightKg !== null && v.weightKg !== undefined ? Number(v.weightKg) : null,
      heightCm: meta.heightCm,
      bloodGlucose: meta.bloodGlucose,
      clinicalNotes: meta.clinicalNotes,
      evaluation: evaluateVitalAlerts({
        bpSystolic: v.bpSystolic,
        bpDiastolic: v.bpDiastolic,
        heartRate: v.heartRate,
        temperature: v.temperature,
        respiratoryRate: v.respiratoryRate,
        spo2: v.spo2,
        bloodGlucose: meta.bloodGlucose,
      }),
    };
  });

  res.status(200).json({
    success: true,
    data: {
      patient: {
        ...patient,
        vitalSigns: vitalsWithMeta,
      },
    },
  });
});

export const getPatientVitals = asyncHandler(async (req, res) => {
  await assertNursePatientScope(req, req.params.patientId);

  const [vitals, auditHistory] = await Promise.all([
    prisma.vitalSigns.findMany({
      where: { patientId: req.params.patientId },
      orderBy: { recordedAt: 'desc' },
      take: 40,
    }),
    prisma.auditLog.findMany({
      where: { resource: 'VitalSigns', action: { in: ['VITALS_RECORDED', 'ABNORMAL_VITAL_ALERT'] } },
      include: { user: { select: { firstName: true, lastName: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      take: 25,
    }),
  ]);

  const enriched = vitals.map((v) => {
    const meta = parseVitalMetadata(v.notes);
    return {
      ...v,
      temperature: v.temperature !== null ? Number(v.temperature) : null,
      weightKg: v.weightKg !== null ? Number(v.weightKg) : null,
      heightCm: meta.heightCm,
      bloodGlucose: meta.bloodGlucose,
      clinicalNotes: meta.clinicalNotes,
      evaluation: evaluateVitalAlerts({
        bpSystolic: v.bpSystolic,
        bpDiastolic: v.bpDiastolic,
        heartRate: v.heartRate,
        temperature: v.temperature,
        respiratoryRate: v.respiratoryRate,
        spo2: v.spo2,
        bloodGlucose: meta.bloodGlucose,
      }),
    };
  });

  res.status(200).json({ success: true, data: { vitals: enriched, limits: VITAL_LIMITS, auditHistory } });
});

export const recordNurseVitals = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const patient = await assertNursePatientScope(req, req.body.patientId);

  const activeAdmission =
    req.body.admissionId
      ? await prisma.ipdAdmission.findUnique({ where: { id: req.body.admissionId } })
      : await prisma.ipdAdmission.findFirst({
          where: { patientId: patient.id, status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] } },
          orderBy: { admittedAt: 'desc' },
        });

  const evaluation = evaluateVitalAlerts(req.body);
  const encodedNotes = JSON.stringify({
    clinicalNotes: req.body.notes || '',
    heightCm: req.body.heightCm ?? null,
    bloodGlucose: req.body.bloodGlucose ?? null,
    abnormalAlerts: evaluation.alerts,
  });

  const recordedBy = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const vital = await prisma.vitalSigns.create({
    data: {
      patientId: patient.id,
      admissionId: activeAdmission?.id || null,
      recordedBy,
      heartRate: req.body.heartRate ?? null,
      bpSystolic: req.body.bpSystolic ?? null,
      bpDiastolic: req.body.bpDiastolic ?? null,
      spo2: req.body.spo2 ?? null,
      respiratoryRate: req.body.respiratoryRate ?? null,
      temperature: req.body.temperature ?? null,
      weightKg: req.body.weightKg ?? null,
      notes: encodedNotes,
    },
  });

  if (evaluation.isAbnormal) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `Abnormal Vital Alert: ${patient.firstName} ${patient.lastName} (${patient.mrn})`,
        message: `${evaluation.alerts.map((a) => a.message).join('; ')}. Recorded by ${recordedBy}. Clinical review recommended.`,
        severity: 'CRITICAL',
      },
    });
    emitHospitalEvent({
      hospitalId,
      branchId: branchId || activeAdmission?.branchId,
      roles: ['SUPER_ADMIN', 'DOCTOR', 'NURSE'],
      event: 'vitals:abnormal',
      payload: {
        patientId: patient.id,
        mrn: patient.mrn,
        patientName: `${patient.firstName} ${patient.lastName}`,
        alerts: evaluation.alerts,
        recordedBy,
      },
    });
  }

  await recordAuditLog({
    userId: req.user.id,
    action: evaluation.isAbnormal ? 'ABNORMAL_VITAL_ALERT' : 'VITALS_RECORDED',
    resource: 'VitalSigns',
    resourceId: vital.id,
    req,
    metadata: { patientId: patient.id, mrn: patient.mrn, isAbnormal: evaluation.isAbnormal },
  });

  res.status(201).json({
    success: true,
    message: evaluation.isAbnormal
      ? 'Vitals saved and attending doctors alerted to readings outside clinical thresholds.'
      : 'Vital signs recorded cleanly.',
    data: {
      vital: {
        ...vital,
        temperature: vital.temperature !== null ? Number(vital.temperature) : null,
        weightKg: vital.weightKg !== null ? Number(vital.weightKg) : null,
        heightCm: req.body.heightCm ?? null,
        bloodGlucose: req.body.bloodGlucose ?? null,
        clinicalNotes: req.body.notes || '',
      },
      evaluation,
    },
  });
});

export const listMedicationSchedule = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = await resolveNurseScope(req);
  const admissionIdFilter = String(req.query.admissionId || '').trim();

  const [activeAdmissions, history] = await Promise.all([
    prisma.ipdAdmission.findMany({
      where: {
        branch: { hospitalId },
        ...(branchId ? { branchId } : {}),
        ...(admissionIdFilter ? { id: admissionIdFilter } : { status: { in: ['ADMITTED', 'IN_ICU', 'DISCHARGE_PLANNED', 'TRANSFERRED'] } }),
      },
      include: {
        patient: {
          include: {
            prescriptions: {
              where: { status: { in: ['PENDING', 'PARTIAL', 'DISPENSED'] } },
              include: {
                items: true,
                prescriber: { include: { user: { select: { firstName: true, lastName: true } } } },
              },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
        bed: { include: { ward: { select: { name: true } } } },
      },
      orderBy: { admittedAt: 'desc' },
      take: 40,
    }),
    prisma.medicationAdministration.findMany({
      where: { admission: { branch: { hospitalId }, ...(branchId ? { branchId } : {}) } },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
        admission: { select: { admissionNo: true } },
      },
      orderBy: { administeredAt: 'desc' },
      take: 60,
    }),
  ]);

  const schedule = [];
  for (const adm of activeAdmissions) {
    for (const rx of adm.patient?.prescriptions || []) {
      const items = rx.items?.length ? rx.items : Array.isArray(rx.itemsJson) ? rx.itemsJson : [];
      for (const item of items) {
        const medName = item.medicineName || item.name || 'Prescribed Medicine';
        const recentAdmin = history.find(
          (h) => h.admissionId === adm.id && h.medicineName.toLowerCase() === medName.toLowerCase(),
        );
        schedule.push({
          scheduleKey: `${adm.id}-${rx.id}-${item.id || medName}`,
          admissionId: adm.id,
          admissionNo: adm.admissionNo,
          patientId: adm.patientId,
          mrn: adm.patient?.mrn,
          patientName: `${adm.patient?.firstName || ''} ${adm.patient?.lastName || ''}`.trim(),
          wardBed: adm.bed ? `${adm.bed.ward?.name || ''} · ${adm.bed.bedNumber}` : 'Unassigned',
          rxNumber: rx.rxNumber,
          prescriptionItemId: item.id || null,
          medicineName: medName,
          dosage: item.dosage || 'As ordered',
          frequency: item.frequency || 'BID',
          durationDays: item.durationDays || null,
          instructions: item.instructions || rx.notes || '',
          prescribedBy: rx.prescriber?.user ? `Dr. ${rx.prescriber.user.firstName} ${rx.prescriber.user.lastName}` : 'Doctor',
          lastAdministration: recentAdmin || null,
        });
      }
    }
  }

  res.status(200).json({ success: true, data: { schedule, history } });
});

export const administerMedication = asyncHandler(async (req, res) => {
  const { hospitalId } = await resolveNurseScope(req);
  const admission = await prisma.ipdAdmission.findUnique({
    where: { id: req.body.admissionId },
    include: { branch: true, patient: { select: { id: true, mrn: true, firstName: true, lastName: true } } },
  });
  if (!admission || admission.branch.hospitalId !== hospitalId) {
    throw new ApiError(404, 'Admission record not found.');
  }
  if (req.body.patientId && req.body.patientId !== admission.patientId) {
    throw new ApiError(400, 'Patient identity mismatch with the selected admission.');
  }

  let verifiedMedicineName = req.body.medicineName;
  if (req.body.prescriptionItemId) {
    const rxItem = await prisma.prescriptionItem.findUnique({
      where: { id: req.body.prescriptionItemId },
      include: { prescription: true },
    });
    if (!rxItem || rxItem.prescription.patientId !== admission.patientId) {
      throw new ApiError(400, 'Selected prescription order does not belong to this patient.');
    }
    verifiedMedicineName = rxItem.medicineName;
  }

  if (['MISSED', 'DELAYED', 'HELD'].includes(req.body.status) && !req.body.reason?.trim()) {
    throw new ApiError(400, `A clinical reason is required when marking medication as ${req.body.status}.`);
  }

  const administeredBy = `${req.user.firstName} ${req.user.lastName} (RN)`;
  const record = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73801)');

    if (!req.body.correctionOfId && req.body.status === 'ADMINISTERED') {
      const thirtyMinsAgo = new Date(Date.now() - 30 * 60 * 1000);
      const duplicate = await tx.medicationAdministration.findFirst({
        where: {
          admissionId: admission.id,
          medicineName: { equals: verifiedMedicineName, mode: 'insensitive' },
          status: 'ADMINISTERED',
          administeredAt: { gte: thirtyMinsAgo },
        },
      });
      if (duplicate) {
        throw new ApiError(
          409,
          `Duplicate administration blocked: ${verifiedMedicineName} was already administered at ${new Date(duplicate.administeredAt).toLocaleTimeString()}. Submit an auditable correction if adjusting a prior entry.`,
        );
      }
    }

    const composedNotes = [
      req.body.reason ? `Reason: ${req.body.reason}` : null,
      req.body.correctionOfId ? `Auditable correction of entry ${req.body.correctionOfId}` : null,
      req.body.notes || null,
    ]
      .filter(Boolean)
      .join(' | ');

    return tx.medicationAdministration.create({
      data: {
        admissionId: admission.id,
        prescriptionItemId: req.body.prescriptionItemId || null,
        patientId: admission.patientId,
        medicineName: verifiedMedicineName,
        doseGiven: req.body.doseGiven,
        route: req.body.route,
        administeredBy,
        status: req.body.status,
        notes: composedNotes || null,
      },
      include: {
        patient: { select: { mrn: true, firstName: true, lastName: true } },
      },
    });
  });

  if (['MISSED', 'DELAYED'].includes(req.body.status)) {
    await prisma.notification.create({
      data: {
        role: 'DOCTOR',
        title: `Medication ${req.body.status}: ${admission.patient.firstName} ${admission.patient.lastName}`,
        message: `${verifiedMedicineName} (${req.body.doseGiven}) marked ${req.body.status} by ${administeredBy}. Reason: ${req.body.reason}.`,
        severity: 'WARNING',
      },
    });
  }

  await recordAuditLog({
    userId: req.user.id,
    action: req.body.correctionOfId
      ? 'MEDICATION_CORRECTION'
      : req.body.status === 'ADMINISTERED'
        ? 'MEDICATION_ADMINISTERED'
        : `MEDICATION_${req.body.status}`,
    resource: 'MedicationAdministration',
    resourceId: record.id,
    req,
    metadata: {
      admissionId: admission.id,
      medicineName: verifiedMedicineName,
      correctionOfId: req.body.correctionOfId || null,
    },
  });

  res.status(201).json({
    success: true,
    message: `Medication administration (${req.body.status}) recorded.`,
    data: { administration: record },
  });
});
