import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createBranchSchema,
  createDepartmentSchema,
  updateRolePermissionsSchema,
  adminCreateUserSchema,
  adminUpdateUserSchema,
  adminUpdateUserStatusSchema,
  adminResetUserPasswordSchema,
  createStaffSchema,
  updateStaffSchema,
  updateDepartmentSchema,
  createSpecializationSchema,
  createWardSchema,
  createRoomSchema,
  createBedSchema,
  updateBedSchema,
  createInventoryItemSchema,
  createStockMovementSchema,
  createSupplierSchema,
  createPurchaseOrderSchema,
  createLabCatalogSchema,
  createNotificationSchema,
  updateHospitalSettingsSchema,
} from '../validators/erpValidators.js';
import {
  getBranches,
  createBranch,
  getDepartments,
  createDepartment,
  getUsers,
  createAdminUser,
  updateAdminUser,
  updateUserStatus,
  adminResetUserPassword,
  getRolesMatrix,
  updateRolePermissions,
  getAuditLogs,
} from '../controllers/adminController.js';
import {
  listStaff,
  createStaffMember,
  updateStaffMember,
  getStaffActivity,
  listDepartmentsFull,
  updateDepartment,
  deleteDepartmentSafe,
  createSpecialization,
  createWard,
  createRoom,
  createBed,
  updateBedDetails,
  listBedAllocations,
  listAllNotifications,
  createNotificationBroadcast,
  getHospitalSettings,
  updateHospitalSettings,
} from '../controllers/superAdminController.js';
import {
  getInventoryOverview,
  createInventoryItem,
  recordStockMovement,
  createSupplier,
  createPurchaseOrder,
  getLabOverview,
  createLabCatalogItem,
  getFinanceOverview,
  generateAdminReport,
} from '../controllers/superAdminOverviewController.js';

const router = Router();
router.use(authenticate);

const ADMIN_STAFF_ROLES = [USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN];

router.get('/branches', authorizeRoles(...ADMIN_STAFF_ROLES), getBranches);
router.post('/branches', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(createBranchSchema), createBranch);

router.get('/departments', getDepartments);
router.get('/departments/full', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.HR_MANAGER), listDepartmentsFull);
router.post('/departments', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(createDepartmentSchema), createDepartment);
router.patch('/departments/:id', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(updateDepartmentSchema), updateDepartment);
router.delete('/departments/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), deleteDepartmentSafe);
router.post('/specializations', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(createSpecializationSchema), createSpecialization);

router.get('/staff', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.HR_MANAGER), listStaff);
router.post('/staff', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(createStaffSchema), createStaffMember);
router.patch('/staff/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(updateStaffSchema), updateStaffMember);
router.get('/staff/:id/activity', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.HR_MANAGER), getStaffActivity);

router.post('/wards', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(createWardSchema), createWard);
router.post('/rooms', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(createRoomSchema), createRoom);
router.post('/beds', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(createBedSchema), createBed);
router.patch('/beds/:id', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.NURSE), validateBody(updateBedSchema), updateBedDetails);
router.get('/bed-allocations', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.DOCTOR, USER_ROLES.NURSE, USER_ROLES.RECEPTIONIST), listBedAllocations);

router.get('/inventory-overview', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.PHARMACIST, USER_ROLES.INVENTORY_MANAGER), getInventoryOverview);
router.post('/inventory-items', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.INVENTORY_MANAGER), validateBody(createInventoryItemSchema), createInventoryItem);
router.post('/inventory-movements', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.INVENTORY_MANAGER), validateBody(createStockMovementSchema), recordStockMovement);
router.post('/suppliers', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.INVENTORY_MANAGER), validateBody(createSupplierSchema), createSupplier);
router.post('/purchase-orders', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.INVENTORY_MANAGER), validateBody(createPurchaseOrderSchema), createPurchaseOrder);

router.get('/lab-overview', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.DOCTOR, USER_ROLES.LAB_TECHNICIAN), getLabOverview);
router.post('/lab-catalog', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.LAB_TECHNICIAN), validateBody(createLabCatalogSchema), createLabCatalogItem);

router.get('/finance-overview', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF), getFinanceOverview);
router.get('/reports/:reportType', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.QUALITY_MANAGER, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF), generateAdminReport);

router.get('/notifications', authorizeRoles(...ADMIN_STAFF_ROLES), listAllNotifications);
router.post('/notifications', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(createNotificationSchema), createNotificationBroadcast);

router.get('/hospital-settings', authorizeRoles(...ADMIN_STAFF_ROLES), getHospitalSettings);
router.put('/hospital-settings', authorizeRoles(USER_ROLES.SUPER_ADMIN), validateBody(updateHospitalSettingsSchema), updateHospitalSettings);

router.get('/users', authorizeRoles(...ADMIN_STAFF_ROLES, USER_ROLES.HR_MANAGER), getUsers);
router.post('/users', authorizeRoles(...ADMIN_STAFF_ROLES), validateBody(adminCreateUserSchema), createAdminUser);
router.patch('/users/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(adminUpdateUserSchema), updateAdminUser);
router.patch('/users/:id/status', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(adminUpdateUserStatusSchema), updateUserStatus);
router.post('/users/:id/reset-password', authorizeRoles(USER_ROLES.SUPER_ADMIN), validateBody(adminResetUserPasswordSchema), adminResetUserPassword);

router.get('/roles', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), getRolesMatrix);
router.put('/roles/permissions', authorizeRoles(USER_ROLES.SUPER_ADMIN), validateBody(updateRolePermissionsSchema), updateRolePermissions);

router.get('/audit-logs', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.MEDICAL_RECORDS_OFFICER, USER_ROLES.QUALITY_MANAGER), getAuditLogs);

export default router;
