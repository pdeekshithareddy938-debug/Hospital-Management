import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  nurseVitalSchema,
  nurseMedicationAdminSchema,
  nurseCarePlanSchema,
  nurseInstructionAckSchema,
  nurseTaskSchema,
  nurseShiftHandoverSchema,
  nurseEmergencyEscalateSchema,
  nurseAdmissionAssessmentSchema,
  nurseDischargePrepSchema,
} from '../validators/erpValidators.js';
import {
  listAssignedPatients,
  getNursePatientChart,
  getPatientVitals,
  recordNurseVitals,
  listMedicationSchedule,
  administerMedication,
} from '../controllers/nurseController.js';
import {
  listCarePlans,
  createCarePlan,
  updateCarePlan,
  listDoctorInstructions,
  acknowledgeDoctorInstruction,
  getNurseWardsOverview,
  listNursingTasks,
  createNursingTask,
  updateNursingTask,
  listShiftHandovers,
  createShiftHandover,
  listEmergencyAlerts,
  escalateEmergencyAlert,
  listAdmissionSupport,
  recordAdmissionAssessment,
  updateDischargePrep,
  getNurseNotifications,
  getNurseReport,
} from '../controllers/nurseOpsController.js';

const router = Router();
router.use(authenticate);

const NURSE_AND_CLINICAL_ADMIN = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
];

// Patients & Bedside Chart
router.get('/patients', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listAssignedPatients);
router.get('/patients/:id', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), getNursePatientChart);

// Vital Signs Monitoring
router.get('/vitals/:patientId', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), getPatientVitals);
router.post('/vitals', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(nurseVitalSchema), recordNurseVitals);

// Medication Administration (MAR) — Nurses administer prescribed doses only
router.get('/medications', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN, USER_ROLES.PHARMACIST), listMedicationSchedule);
router.post('/medications/administer', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(nurseMedicationAdminSchema), administerMedication);

// Nursing Care Plans
router.get('/care-plans', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listCarePlans);
router.post('/care-plans', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(nurseCarePlanSchema), createCarePlan);
router.patch('/care-plans/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), updateCarePlan);

// Doctor Instructions
router.get('/instructions', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listDoctorInstructions);
router.patch('/instructions/:id/acknowledge', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE), validateBody(nurseInstructionAckSchema), acknowledgeDoctorInstruction);

// Wards & Beds (Read-only synchronized view for nurses)
router.get('/wards', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN, USER_ROLES.RECEPTIONIST), getNurseWardsOverview);

// Nursing Tasks & Daily Schedule
router.get('/tasks', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listNursingTasks);
router.post('/tasks', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE, USER_ROLES.DOCTOR), validateBody(nurseTaskSchema), createNursingTask);
router.patch('/tasks/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE, USER_ROLES.DOCTOR), updateNursingTask);

// Shift & Handover Management
router.get('/handovers', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listShiftHandovers);
router.post('/handovers', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE), validateBody(nurseShiftHandoverSchema), createShiftHandover);

// Emergency Alerts & Escalation
router.get('/emergencies', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listEmergencyAlerts);
router.post('/emergencies/:id/escalate', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE, USER_ROLES.DOCTOR), validateBody(nurseEmergencyEscalateSchema), escalateEmergencyAlert);

// Admission Assessment & Discharge Prep Support
router.get('/admissions', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), listAdmissionSupport);
router.post('/admissions/:id/assessment', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE), validateBody(nurseAdmissionAssessmentSchema), recordAdmissionAssessment);
router.patch('/admissions/:id/discharge-prep', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE), validateBody(nurseDischargePrepSchema), updateDischargePrep);

// Notifications & Reports
router.get('/notifications', authorizeRoles(...NURSE_AND_CLINICAL_ADMIN), getNurseNotifications);
router.get('/reports/:reportType', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.NURSE), getNurseReport);

export default router;
