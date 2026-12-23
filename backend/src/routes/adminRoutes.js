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

const router = Router();
router.use(authenticate);

router.get('/branches', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN), getBranches);
router.post('/branches', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(createBranchSchema), createBranch);

router.get('/departments', getDepartments);
router.post('/departments', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN), validateBody(createDepartmentSchema), createDepartment);

router.get('/users', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.HR_MANAGER), getUsers);
router.post('/users', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN), validateBody(adminCreateUserSchema), createAdminUser);
router.patch('/users/:id', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(adminUpdateUserSchema), updateAdminUser);
router.patch('/users/:id/status', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), validateBody(adminUpdateUserStatusSchema), updateUserStatus);
router.post('/users/:id/reset-password', authorizeRoles(USER_ROLES.SUPER_ADMIN), validateBody(adminResetUserPasswordSchema), adminResetUserPassword);

router.get('/roles', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN), getRolesMatrix);
router.put('/roles/permissions', authorizeRoles(USER_ROLES.SUPER_ADMIN), validateBody(updateRolePermissionsSchema), updateRolePermissions);

router.get('/audit-logs', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.MEDICAL_RECORDS_OFFICER, USER_ROLES.QUALITY_MANAGER), getAuditLogs);

export default router;
