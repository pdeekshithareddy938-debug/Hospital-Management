import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createLabOrderSchema,
  updateLabOrderSchema,
  createLabCatalogSchema,
  updateLabCatalogItemSchema,
  labSampleActionSchema,
  labResultEntrySchema,
  labValidateReleaseSchema,
  imagingCatalogItemSchema,
  createRadiologyOrderSchema,
  radiologyScheduleSchema,
  radiologyWorkflowSchema,
} from '../validators/erpValidators.js';
import {
  getLabDashboard,
  listLabCatalog,
  upsertLabCatalogItem,
  updateLabCatalogItem,
  listLabOrders,
  createLabOrder,
  handleLabSample,
  enterLabResults,
  validateOrReleaseLabReport,
  acknowledgeCriticalLabAlert,
  updateLabOrder,
} from '../controllers/labController.js';
import {
  getRadiologyDashboard,
  listImagingCatalog,
  upsertImagingCatalogItem,
  listRadiologyOrders,
  createRadiologyOrder,
  scheduleRadiologyStudy,
  updateRadiologyOrder,
  getDiagnosticsReport,
} from '../controllers/radiologyController.js';

const router = Router();
router.use(authenticate);

// Shared & Backward-Compatible Lab / Radiology Order Endpoints
router.get(
  '/lab-orders',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.RECEPTIONIST,
    USER_ROLES.LAB_TECHNICIAN,
    USER_ROLES.PATIENT,
    USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT
  ),
  listLabOrders
);
router.post(
  '/lab-orders',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.LAB_TECHNICIAN),
  validateBody(createLabOrderSchema),
  createLabOrder
);
router.patch(
  '/lab-orders/:id',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.LAB_TECHNICIAN),
  validateBody(updateLabOrderSchema),
  updateLabOrder
);

router.get(
  '/radiology-orders',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.RECEPTIONIST,
    USER_ROLES.RADIOLOGIST,
    USER_ROLES.PATIENT,
    USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT
  ),
  listRadiologyOrders
);
router.post(
  '/radiology-orders',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.RADIOLOGIST),
  validateBody(createRadiologyOrderSchema),
  createRadiologyOrder
);
router.patch(
  '/radiology-orders/:id',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.RADIOLOGIST),
  validateBody(radiologyWorkflowSchema),
  updateRadiologyOrder
);

// Phase 12 Laboratory Management Endpoints
router.get(
  '/diagnostics/lab/dashboard',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.LAB_TECHNICIAN
  ),
  getLabDashboard
);
router.get(
  '/diagnostics/lab/catalog',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.RECEPTIONIST,
    USER_ROLES.LAB_TECHNICIAN,
    USER_ROLES.PATIENT
  ),
  listLabCatalog
);
router.post(
  '/diagnostics/lab/catalog',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.LAB_TECHNICIAN),
  validateBody(createLabCatalogSchema),
  upsertLabCatalogItem
);
router.patch(
  '/diagnostics/lab/catalog/:id',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.LAB_TECHNICIAN),
  validateBody(updateLabCatalogItemSchema),
  updateLabCatalogItem
);
router.post(
  '/diagnostics/lab/orders/:id/sample',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.LAB_TECHNICIAN, USER_ROLES.NURSE),
  validateBody(labSampleActionSchema),
  handleLabSample
);
router.post(
  '/diagnostics/lab/orders/:id/results',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.LAB_TECHNICIAN),
  validateBody(labResultEntrySchema),
  enterLabResults
);
router.patch(
  '/diagnostics/lab/orders/:id/validate',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.LAB_TECHNICIAN),
  validateBody(labValidateReleaseSchema),
  validateOrReleaseLabReport
);
router.patch(
  '/diagnostics/lab/orders/:id/acknowledge-critical',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR),
  acknowledgeCriticalLabAlert
);

// Phase 12 Radiology & Imaging Management Endpoints
router.get(
  '/diagnostics/radiology/dashboard',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.RADIOLOGIST
  ),
  getRadiologyDashboard
);
router.get(
  '/diagnostics/radiology/catalog',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.NURSE,
    USER_ROLES.RECEPTIONIST,
    USER_ROLES.RADIOLOGIST,
    USER_ROLES.PATIENT
  ),
  listImagingCatalog
);
router.post(
  '/diagnostics/radiology/catalog',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.RADIOLOGIST),
  validateBody(imagingCatalogItemSchema),
  upsertImagingCatalogItem
);
router.patch(
  '/diagnostics/radiology/orders/:id/schedule',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.RADIOLOGIST, USER_ROLES.RECEPTIONIST),
  validateBody(radiologyScheduleSchema),
  scheduleRadiologyStudy
);
router.patch(
  '/diagnostics/radiology/orders/:id/workflow',
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.RADIOLOGIST),
  validateBody(radiologyWorkflowSchema),
  updateRadiologyOrder
);

// Phase 12 Diagnostics Reports & Analytics
router.get(
  '/diagnostics/reports/:reportType',
  authorizeRoles(
    USER_ROLES.SUPER_ADMIN,
    USER_ROLES.HOSPITAL_ADMIN,
    USER_ROLES.DOCTOR,
    USER_ROLES.LAB_TECHNICIAN,
    USER_ROLES.RADIOLOGIST
  ),
  getDiagnosticsReport
);

export default router;
