import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  rescheduleAppointmentSchema,
  walkInSchema,
  queueActionSchema,
} from '../validators/erpValidators.js';
import {
  rescheduleAppointment,
  checkInPatient,
  registerWalkIn,
  getLiveQueue,
  performQueueAction,
  listDoctorsAvailability,
  coordinateDischargePlan,
  getReceptionReport,
} from '../controllers/receptionController.js';

const router = Router();
router.use(authenticate);

const RECEPTION_AND_CLINICAL = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.RECEPTIONIST,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
];

router.patch('/appointments/:id/reschedule', authorizeRoles(...RECEPTION_AND_CLINICAL), validateBody(rescheduleAppointmentSchema), rescheduleAppointment);
router.post('/appointments/:id/check-in', authorizeRoles(...RECEPTION_AND_CLINICAL), checkInPatient);

router.post('/walk-in', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.RECEPTIONIST), validateBody(walkInSchema), registerWalkIn);
router.get('/queue', authorizeRoles(...RECEPTION_AND_CLINICAL, USER_ROLES.PATIENT), getLiveQueue);
router.post('/queue/action', authorizeRoles(...RECEPTION_AND_CLINICAL), validateBody(queueActionSchema), performQueueAction);
router.get('/doctors', authorizeRoles(...RECEPTION_AND_CLINICAL, USER_ROLES.PATIENT), listDoctorsAvailability);
router.patch('/admissions/:id/request-discharge', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.RECEPTIONIST, USER_ROLES.NURSE, USER_ROLES.DOCTOR), coordinateDischargePlan);
router.get('/reports/:reportType', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.RECEPTIONIST), getReceptionReport);

export default router;
