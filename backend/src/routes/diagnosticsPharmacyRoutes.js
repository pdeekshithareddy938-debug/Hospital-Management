import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createLabOrderSchema,
  updateLabOrderSchema,
  createRadiologyOrderSchema,
  updateRadiologyOrderSchema,
  addMedicineSchema,
  dispenseMedicineSchema,
  returnMedicineSchema,
} from '../validators/erpValidators.js';
import {
  listLabOrders,
  createLabOrder,
  updateLabOrder,
  listRadiologyOrders,
  createRadiologyOrder,
  updateRadiologyOrder,
  listPharmacyInventory,
  addMedicineCatalogItem,
  dispenseMedicineBatch,
  returnMedicineBatch,
} from '../controllers/diagnosticsPharmacyController.js';

const router = Router();
router.use(authenticate);

router.get('/lab-orders', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.LAB_TECHNICIAN, USER_ROLES.PATIENT), listLabOrders);
router.post('/lab-orders', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.LAB_TECHNICIAN), validateBody(createLabOrderSchema), createLabOrder);
router.patch('/lab-orders/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.LAB_TECHNICIAN), validateBody(updateLabOrderSchema), updateLabOrder);

router.get('/radiology-orders', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.RADIOLOGIST, USER_ROLES.PATIENT), listRadiologyOrders);
router.post('/radiology-orders', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.DOCTOR, USER_ROLES.RADIOLOGIST), validateBody(createRadiologyOrderSchema), createRadiologyOrder);
router.patch('/radiology-orders/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.RADIOLOGIST), validateBody(updateRadiologyOrderSchema), updateRadiologyOrder);

router.get('/pharmacy/medicines', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.PHARMACIST, USER_ROLES.DOCTOR, USER_ROLES.INVENTORY_MANAGER), listPharmacyInventory);
router.post('/pharmacy/medicines', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.PHARMACIST, USER_ROLES.INVENTORY_MANAGER), validateBody(addMedicineSchema), addMedicineCatalogItem);
router.post('/pharmacy/dispense', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.PHARMACIST), validateBody(dispenseMedicineSchema), dispenseMedicineBatch);
router.post('/pharmacy/returns', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.PHARMACIST), validateBody(returnMedicineSchema), returnMedicineBatch);

export default router;
