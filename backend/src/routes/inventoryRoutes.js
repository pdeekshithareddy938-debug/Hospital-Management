import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  inventoryCategorySchema,
  inventoryItemFullSchema,
  inventoryItemUpdateSchema,
  inventoryBatchCreateSchema,
  inventoryBatchActionSchema,
  inventoryStockTxnSchema,
  inventoryAlertAckSchema,
  supplierFullSchema,
  purchaseRequestCreateSchema,
  purchaseRequestDecisionSchema,
  purchaseOrderFullSchema,
  poStatusFullSchema,
  grnCreateSchema,
  supplierInvoiceCreateSchema,
  supplierPaymentSchema,
  assetCreateSchema,
  assetActionSchema,
} from '../validators/erpValidators.js';
import {
  getInventoryDashboard,
  listInventoryCategories,
  upsertInventoryCategory,
  listInventoryItems,
  createInventoryItemFull,
  updateInventoryItemFull,
  listInventoryBatches,
  createInventoryBatch,
  updateInventoryBatch,
  recordStockTransaction,
  listDepartmentStocks,
  listStockMovements,
  getInventoryAlerts,
  handleInventoryAlert,
} from '../controllers/inventoryController.js';
import {
  listSuppliersFull,
  createOrUpdateSupplierFull,
  getSupplierProfile,
  listPurchaseRequests,
  createPurchaseRequest,
  decidePurchaseRequest,
  listPurchaseOrdersFull,
  createPurchaseOrderFull,
  updatePurchaseOrderStatusFull,
  listGoodsReceipts,
  createGoodsReceiptNote,
  listSupplierInvoices,
  createSupplierInvoice,
  recordSupplierPayment,
  listAssets,
  createAsset,
  performAssetAction,
  getInventoryReport,
} from '../controllers/procurementAssetsController.js';

const router = Router();
router.use(authenticate);

const INVENTORY_READ = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.INVENTORY_MANAGER,
  USER_ROLES.PHARMACIST,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
  USER_ROLES.LAB_TECHNICIAN,
  USER_ROLES.RADIOLOGIST,
  USER_ROLES.OT_MANAGER,
  USER_ROLES.AMBULANCE_MANAGER,
  USER_ROLES.MAINTENANCE_MANAGER,
  USER_ROLES.ACCOUNTANT,
  USER_ROLES.BILLING_STAFF,
];

const INVENTORY_MANAGE = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.INVENTORY_MANAGER,
  USER_ROLES.PHARMACIST,
];

const APPROVERS = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.INVENTORY_MANAGER,
];

const DEPT_ISSUE_OR_CONSUME = [
  ...INVENTORY_MANAGE,
  USER_ROLES.DOCTOR,
  USER_ROLES.NURSE,
  USER_ROLES.LAB_TECHNICIAN,
  USER_ROLES.RADIOLOGIST,
  USER_ROLES.OT_MANAGER,
  USER_ROLES.MAINTENANCE_MANAGER,
];

const FINANCE_ROLES = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.INVENTORY_MANAGER,
  USER_ROLES.ACCOUNTANT,
  USER_ROLES.BILLING_STAFF,
];

// Dashboard & Alerts
router.get('/dashboard', authorizeRoles(...INVENTORY_READ), getInventoryDashboard);
router.get('/alerts', authorizeRoles(...INVENTORY_READ), getInventoryAlerts);
router.post('/alerts/action', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryAlertAckSchema), handleInventoryAlert);

// Categories & Items
router.get('/categories', authorizeRoles(...INVENTORY_READ), listInventoryCategories);
router.post('/categories', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryCategorySchema), upsertInventoryCategory);

router.get('/items', authorizeRoles(...INVENTORY_READ), listInventoryItems);
router.post('/items', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryItemFullSchema), createInventoryItemFull);
router.patch('/items/:id', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryItemUpdateSchema), updateInventoryItemFull);

// Batch Stock & Movements & Department Stock
router.get('/batches', authorizeRoles(...INVENTORY_READ), listInventoryBatches);
router.post('/batches', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryBatchCreateSchema), createInventoryBatch);
router.patch('/batches/:id', authorizeRoles(...INVENTORY_MANAGE), validateBody(inventoryBatchActionSchema), updateInventoryBatch);

router.get('/department-stock', authorizeRoles(...INVENTORY_READ), listDepartmentStocks);
router.get('/movements', authorizeRoles(...INVENTORY_READ), listStockMovements);
router.post('/stock-transaction', authorizeRoles(...DEPT_ISSUE_OR_CONSUME), validateBody(inventoryStockTxnSchema), recordStockTransaction);

// Suppliers
router.get('/suppliers', authorizeRoles(...INVENTORY_READ), listSuppliersFull);
router.post('/suppliers', authorizeRoles(...INVENTORY_MANAGE), validateBody(supplierFullSchema), createOrUpdateSupplierFull);
router.patch('/suppliers/:id', authorizeRoles(...INVENTORY_MANAGE), validateBody(supplierFullSchema.partial()), createOrUpdateSupplierFull);
router.get('/suppliers/:id', authorizeRoles(...INVENTORY_READ), getSupplierProfile);

// Purchase Requests & Approvals
router.get('/purchase-requests', authorizeRoles(...INVENTORY_READ), listPurchaseRequests);
router.post('/purchase-requests', authorizeRoles(...DEPT_ISSUE_OR_CONSUME), validateBody(purchaseRequestCreateSchema), createPurchaseRequest);
router.patch('/purchase-requests/:id/decide', authorizeRoles(...APPROVERS), validateBody(purchaseRequestDecisionSchema), decidePurchaseRequest);

// Purchase Orders & GRN
router.get('/purchase-orders', authorizeRoles(...INVENTORY_READ), listPurchaseOrdersFull);
router.post('/purchase-orders', authorizeRoles(...INVENTORY_MANAGE), validateBody(purchaseOrderFullSchema), createPurchaseOrderFull);
router.patch('/purchase-orders/:id/status', authorizeRoles(...APPROVERS), validateBody(poStatusFullSchema), updatePurchaseOrderStatusFull);

router.get('/grn', authorizeRoles(...INVENTORY_READ), listGoodsReceipts);
router.post('/grn', authorizeRoles(...INVENTORY_MANAGE), validateBody(grnCreateSchema), createGoodsReceiptNote);

// Supplier Invoices & Finance Payments
router.get('/supplier-invoices', authorizeRoles(...FINANCE_ROLES), listSupplierInvoices);
router.post('/supplier-invoices', authorizeRoles(...FINANCE_ROLES), validateBody(supplierInvoiceCreateSchema), createSupplierInvoice);
router.post('/supplier-invoices/:id/payments', authorizeRoles(...FINANCE_ROLES), validateBody(supplierPaymentSchema), recordSupplierPayment);

// Biomedical Equipment & Hospital Assets
router.get('/assets', authorizeRoles(...INVENTORY_READ), listAssets);
router.post('/assets', authorizeRoles(...INVENTORY_MANAGE, USER_ROLES.MAINTENANCE_MANAGER), validateBody(assetCreateSchema), createAsset);
router.post('/assets/:id/action', authorizeRoles(...DEPT_ISSUE_OR_CONSUME), validateBody(assetActionSchema), performAssetAction);

// Reports (all 15)
router.get('/reports/:reportType', authorizeRoles(...FINANCE_ROLES, USER_ROLES.OT_MANAGER, USER_ROLES.MAINTENANCE_MANAGER), getInventoryReport);

export default router;
