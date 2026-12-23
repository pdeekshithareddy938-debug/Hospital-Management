import { Router } from 'express';
import { z } from 'zod';
import { login, register, getCurrentUser, logout, forgotPassword, changePassword, getMyActivity } from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { ALL_ROLES, USER_ROLES } from '../config/roles.js';

const router = Router();

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  rememberMe: z.boolean().optional(),
});

const forgotSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
});

const registerSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(8),
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  phone: z.string().optional(),
  role: z.enum(ALL_ROLES),
  branchId: z.string().optional(),
});

router.post('/login', validateBody(loginSchema), login);
router.post('/forgot-password', validateBody(forgotSchema), forgotPassword);
router.post(
  '/register',
  authenticate,
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN),
  validateBody(registerSchema),
  register
);
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

router.get('/me', authenticate, getCurrentUser);
router.get('/activity', authenticate, getMyActivity);
router.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
router.post('/logout', authenticate, logout);

export default router;
