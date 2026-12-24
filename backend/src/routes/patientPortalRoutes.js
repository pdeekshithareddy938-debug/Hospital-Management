import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  patientProfileUpdateSchema,
  patientBookAppointmentSchema,
  patientRescheduleSchema,
  patientCancelAppointmentSchema,
} from '../validators/erpValidators.js';
import {
  getPatientProfile,
  registerOwnPatientProfile,
  updatePatientProfile,
  listBookableDoctorsAndSlots,
  listOwnAppointments,
  bookOwnAppointment,
  rescheduleOwnAppointment,
  cancelOwnAppointment,
  getOwnMedicalRecords,
  getOwnLabAndRadiologyReports,
  getOwnNotifications,
} from '../controllers/patientPortalController.js';

const router = Router();
router.use(authenticate);
router.use(authorizeRoles(USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT));

router.get('/profile', getPatientProfile);
router.post('/profile/register', validateBody(patientProfileUpdateSchema), registerOwnPatientProfile);
router.patch('/profile', validateBody(patientProfileUpdateSchema), updatePatientProfile);

router.get('/doctors', listBookableDoctorsAndSlots);
router.get('/appointments', listOwnAppointments);
router.post('/appointments', validateBody(patientBookAppointmentSchema), bookOwnAppointment);
router.patch('/appointments/:id/reschedule', validateBody(patientRescheduleSchema), rescheduleOwnAppointment);
router.post('/appointments/:id/cancel', validateBody(patientCancelAppointmentSchema), cancelOwnAppointment);

router.get('/medical-records', getOwnMedicalRecords);
router.get('/diagnostic-reports', getOwnLabAndRadiologyReports);
router.get('/notifications', getOwnNotifications);

export default router;
