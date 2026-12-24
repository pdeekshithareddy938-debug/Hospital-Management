import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  addMedicineSchema,
  updateMedicineSchema,
  medicineCategorySchema,
  createBatchSchema,
  updateBatchSchema,
  rxStatusUpdateSchema,
  dispenseMedicineSchema,
  pharmacyStockAdjustSchema,
  createSupplierSchema,
  createPurchaseOrderSchema,
  pharmacyPoActionSchema,
  pharmacyPoReceiveSchema,
  returnMedicineSchema,
  inspectReturnSchema,
  pharmacyAlertsConfigSchema,
} from '../validators/erpValidators.js';
import {
  getPharmacyDashboard,
  listMedicineCategories,
  createMedicineCategory,
  updateMedicineCategory,
  listPharmacyMedicines,
  addMedicineCatalogItem,
  updateMedicineCatalogItem,
  getMedicineHistory,
  listBatches,
  createBatch,
  updateBatch,
  listPharmacyPrescriptions,
  updatePrescriptionReviewStatus,
  dispenseMedicineBatch,
  getPharmacyAlerts,
  updatePharmacyAlertsConfig,
} from '../controllers/pharmacyController.js';
import {
  adjustPharmacyStock,
  listStockAdjustments,
  listSuppliers,
  upsertSupplier,
  listPharmacyPOs,
  createPharmacyPO,
  updatePharmacyPOStatus,
  receivePharmacyPOStock,
  listReturns,
  returnMedicineBatch,
  inspectReturnRecord,
  getPharmacyReport,
} from '../controllers/pharmacyOpsController.js';

const router = Router();
router.use(authenticate);

const PHARMACY_VIEW = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.PHARMACIST,
  USER_ROLES.INVENTORY_MANAGER,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
];

const PHARMACY_STAFF = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.PHARMACIST,
];

const PHARMACY_OR_INVENTORY = [
  ...PHARMACY_STAFF,
  USER_ROLES.INVENTORY_MANAGER,
];

// Dashboard & Alerts
router.get('/dashboard', authorizeRoles(...PHARMACY_VIEW), getPharmacyDashboard);
router.get('/alerts', authorizeRoles(...PHARMACY_VIEW), getPharmacyAlerts);
router.put('/alerts-config', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(pharmacyAlertsConfigSchema), updatePharmacyAlertsConfig);

// Medicine Categories
router.get('/categories', authorizeRoles(...PHARMACY_VIEW), listMedicineCategories);
router.post('/categories', authorizeRoles(...PHARMACY_STAFF), validateBody(medicineCategorySchema), createMedicineCategory);
router.patch('/categories/:id', authorizeRoles(...PHARMACY_STAFF), validateBody(medicineCategorySchema), updateMedicineCategory);

// Medicines Catalogue
router.get('/medicines', authorizeRoles(...PHARMACY_VIEW), listPharmacyMedicines);
router.post('/medicines', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(addMedicineSchema), addMedicineCatalogItem);
router.patch('/medicines/:id', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(updateMedicineSchema), updateMedicineCatalogItem);
router.get('/medicines/:id/history', authorizeRoles(...PHARMACY_VIEW), getMedicineHistory);

// Medicine Batches
router.get('/batches', authorizeRoles(...PHARMACY_VIEW), listBatches);
router.post('/batches', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(createBatchSchema), createBatch);
router.patch('/batches/:id', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(updateBatchSchema), updateBatch);

// Prescriptions & FEFO Dispensing
router.get('/prescriptions', authorizeRoles(...PHARMACY_VIEW), listPharmacyPrescriptions);
router.patch('/prescriptions/:id/status', authorizeRoles(...PHARMACY_STAFF), validateBody(rxStatusUpdateSchema), updatePrescriptionReviewStatus);
router.post('/dispense', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.PHARMACIST), validateBody(dispenseMedicineSchema), dispenseMedicineBatch);

// Stock Adjustments
router.get('/stock/adjustments', authorizeRoles(...PHARMACY_VIEW), listStockAdjustments);
router.post('/stock/adjust', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(pharmacyStockAdjustSchema), adjustPharmacyStock);

// Suppliers & Purchase Orders & GRN Receiving
router.get('/suppliers', authorizeRoles(...PHARMACY_VIEW), listSuppliers);
router.post('/suppliers', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(createSupplierSchema), upsertSupplier);
router.patch('/suppliers/:id', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(createSupplierSchema), upsertSupplier);

router.get('/purchase-orders', authorizeRoles(...PHARMACY_VIEW), listPharmacyPOs);
router.post('/purchase-orders', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(createPurchaseOrderSchema), createPharmacyPO);
router.patch('/purchase-orders/:id/status', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(pharmacyPoActionSchema), updatePharmacyPOStatus);
router.post('/purchase-orders/:id/receive', authorizeRoles(...PHARMACY_OR_INVENTORY), validateBody(pharmacyPoReceiveSchema), receivePharmacyPOStock);

// Medicine Returns & Inspection Clearance
router.get('/returns', authorizeRoles(...PHARMACY_VIEW), listReturns);
router.post('/returns', authorizeRoles(...PHARMACY_STAFF), validateBody(returnMedicineSchema), returnMedicineBatch);
router.patch('/returns/:id/inspect', authorizeRoles(...PHARMACY_STAFF), validateBody(inspectReturnSchema), inspectReturnRecord);

// Reports
router.get('/reports/:reportType', authorizeRoles(...PHARMACY_OR_INVENTORY, USER_ROLES.ACCOUNTANT), getPharmacyReport);

export default router;
