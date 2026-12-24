import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createPatientSchema,
  updatePatientSchema,
  createAppointmentSchema,
  updateAppointmentStatusSchema,
  createOpdVisitSchema,
  updateBedStatusSchema,
  createAdmissionSchema,
  transferAdmissionSchema,
  dischargeSchema,
  createEmergencySchema,
  updateEmergencyCaseSchema,
  createDirectPrescriptionSchema,
  createMedicalRecordEntrySchema,
} from '../validators/erpValidators.js';
import {
  listPatients,
  createPatient,
  updatePatient,
  getPatientById,
  listAppointments,
  createAppointment,
  updateAppointmentStatus,
  listOpdVisits,
  createOpdVisit,
  listBedsAndWards,
  updateBedStatus,
  listAdmissions,
  createAdmission,
  transferAdmissionBed,
  dischargePatient,
  listEmergencyCases,
  createEmergencyCase,
  listClinicalPrescriptions,
  createClinicalPrescription,
  listClinicalMedicalRecords,
  createClinicalRecordEntry,
} from '../controllers/clinicalController.js';
import { updateEmergencyCase } from '../controllers/emergencyOtController.js';

const router = Router();
router.use(authenticate);

const CLINICAL_AND_INTAKE = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
  USER_ROLES.RECEPTIONIST,
];

router.get('/patients', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.BILLING_STAFF, USER_ROLES.ACCOUNTANT, USER_ROLES.PATIENT, USER_ROLES.MEDICAL_RECORDS_OFFICER), listPatients);
router.post('/patients', authorizeRoles(...CLINICAL_AND_INTAKE), validateBody(createPatientSchema), createPatient);
router.patch('/patients/:id', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.MEDICAL_RECORDS_OFFICER), validateBody(updatePatientSchema), updatePatient);
router.get('/patients/:id', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.PATIENT, USER_ROLES.MEDICAL_RECORDS_OFFICER), getPatientById);

router.get('/appointments', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.PATIENT), listAppointments);
router.post('/appointments', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.PATIENT), validateBody(createAppointmentSchema), createAppointment);
router.patch('/appointments/:id/status', authorizeRoles(...CLINICAL_AND_INTAKE), validateBody(updateAppointmentStatusSchema), updateAppointmentStatus);

router.get('/opd', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), listOpdVisits);
router.post('/opd', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR), validateBody(createOpdVisitSchema), createOpdVisit);

router.get('/beds', authorizeRoles(...CLINICAL_AND_INTAKE), listBedsAndWards);
router.patch('/beds/:id/status', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.NURSE, USER_ROLES.MAINTENANCE_MANAGER, USER_ROLES.RECEPTIONIST), validateBody(updateBedStatusSchema), updateBedStatus);

router.get('/admissions', authorizeRoles(...CLINICAL_AND_INTAKE), listAdmissions);
router.post('/admissions', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.RECEPTIONIST), validateBody(createAdmissionSchema), createAdmission);
router.post('/admissions/:id/transfer', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.RECEPTIONIST), validateBody(transferAdmissionSchema), transferAdmissionBed);
router.post('/admissions/:id/discharge', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR), validateBody(dischargeSchema), dischargePatient);

router.get('/emergency', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.AMBULANCE_MANAGER), listEmergencyCases);
router.post('/emergency', authorizeRoles(...CLINICAL_AND_INTAKE, USER_ROLES.AMBULANCE_MANAGER), validateBody(createEmergencySchema), createEmergencyCase);
router.patch('/emergency/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(updateEmergencyCaseSchema), updateEmergencyCase);

router.get('/clinical/prescriptions', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.PHARMACIST), listClinicalPrescriptions);
router.post('/clinical/prescriptions', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR), validateBody(createDirectPrescriptionSchema), createClinicalPrescription);
router.get('/clinical/medical-records', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.MEDICAL_RECORDS_OFFICER), listClinicalMedicalRecords);
router.post('/clinical/medical-records', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.MEDICAL_RECORDS_OFFICER), validateBody(createMedicalRecordEntrySchema), createClinicalRecordEntry);

export default router;
