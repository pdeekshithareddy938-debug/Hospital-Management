import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { ALL_ROLES, USER_ROLES } from '../config/roles.js';
import {
  createModuleRecordSchema,
  updateModuleRecordSchema,
  upsertOtSchema,
  scheduleSurgerySchema,
  updateSurgeryWorkflowSchema,
  ambulanceDispatchSchema,
  createBloodUnitSchema,
  updateBloodUnitSchema,
} from '../validators/erpValidators.js';
import {
  getCommandCenterOverview,
  getAiAdvisoryInsights,
  listModuleRecords,
  createModuleRecord,
  updateModuleRecord,
  deleteModuleRecord,
  getPortalSummary,
  listNotifications,
  markNotificationRead,
  listBloodBankUnits,
  createBloodBankUnit,
  updateBloodBankUnit,
  listAmbulanceFleet,
  listOperationTheatres,
} from '../controllers/operationsController.js';
import { getRoleDashboard } from '../controllers/roleDashboardController.js';
import {
  upsertOperationTheatre,
  scheduleSurgery,
  updateSurgeryWorkflow,
  dispatchAmbulance,
  completeAmbulanceDispatch,
} from '../controllers/emergencyOtController.js';

const router = Router();
router.use(authenticate);

const STAFF_OPERATIONS_ROLES = ALL_ROLES.filter(
  (r) => r !== USER_ROLES.PATIENT && r !== USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT
);

router.get('/command-center/overview', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.QUALITY_MANAGER), getCommandCenterOverview);
router.get('/ai-intelligence/insights', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.QUALITY_MANAGER), getAiAdvisoryInsights);

router.get('/blood-bank/units', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.BLOOD_BANK_TECHNICIAN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), listBloodBankUnits);
router.post('/blood-bank/units', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BLOOD_BANK_TECHNICIAN), validateBody(createBloodUnitSchema), createBloodBankUnit);
router.patch('/blood-bank/units/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BLOOD_BANK_TECHNICIAN, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(updateBloodUnitSchema), updateBloodBankUnit);
router.get('/ambulance/fleet', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.AMBULANCE_MANAGER, USER_ROLES.RECEPTIONIST, USER_ROLES.NURSE), listAmbulanceFleet);
router.post('/ambulance/dispatch', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.AMBULANCE_MANAGER, USER_ROLES.RECEPTIONIST, USER_ROLES.NURSE), validateBody(ambulanceDispatchSchema), dispatchAmbulance);
router.patch('/ambulance/dispatch/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.AMBULANCE_MANAGER, USER_ROLES.RECEPTIONIST, USER_ROLES.NURSE), completeAmbulanceDispatch);

router.get('/operation-theatre/schedule', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.OT_MANAGER, USER_ROLES.DOCTOR, USER_ROLES.NURSE), listOperationTheatres);
router.post('/operation-theatre/theatres', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.OT_MANAGER), validateBody(upsertOtSchema), upsertOperationTheatre);
router.post('/operation-theatre/surgeries', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.OT_MANAGER, USER_ROLES.DOCTOR), validateBody(scheduleSurgerySchema), scheduleSurgery);
router.patch('/operation-theatre/surgeries/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.OT_MANAGER, USER_ROLES.DOCTOR, USER_ROLES.NURSE), validateBody(updateSurgeryWorkflowSchema), updateSurgeryWorkflow);

router.get('/portals/role-dashboard/:portalKey', getRoleDashboard);
router.get('/portals/:portalId/summary', getPortalSummary);
router.get('/notifications', listNotifications);
router.patch('/notifications/:id/read', markNotificationRead);

router.get('/modules/:slug/records', authorizeRoles(...STAFF_OPERATIONS_ROLES), listModuleRecords);
router.post('/modules/:slug/records', authorizeRoles(...STAFF_OPERATIONS_ROLES), validateBody(createModuleRecordSchema), createModuleRecord);
router.patch('/modules/:slug/records/:id', authorizeRoles(...STAFF_OPERATIONS_ROLES), validateBody(updateModuleRecordSchema), updateModuleRecord);
router.delete('/modules/:slug/records/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.QUALITY_MANAGER, USER_ROLES.HR_MANAGER, USER_ROLES.INVENTORY_MANAGER, USER_ROLES.MAINTENANCE_MANAGER), deleteModuleRecord);

export default router;
