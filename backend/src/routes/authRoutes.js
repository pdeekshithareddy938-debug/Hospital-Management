import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  login,
  refresh,
  register,
  registerPatient,
  getCurrentUser,
  logout,
  forgotPassword,
  resetPassword,
  changePassword,
  getMyActivity,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { ALL_ROLES, USER_ROLES } from '../config/roles.js';
import { env } from '../config/env.js';

const router = Router();

const authBruteForceLimiter = rateLimit({
  windowMs: env.rateLimitWindowMs,
  max: env.authRateLimitMax,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

const loginSchema = z
  .object({
    identifier: z.string().trim().min(2).optional(),
    email: z.string().trim().min(2).optional(),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    rememberMe: z.boolean().optional(),
    portalKey: z.enum(['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTION', 'BILLING', 'PATIENT']).optional(),
  })
  .refine((d) => Boolean((d.identifier || d.email || '').trim()), {
    message: 'Email or username is required.',
    path: ['identifier'],
  });

const forgotSchema = z
  .object({
    email: z.string().trim().min(2).optional(),
    identifier: z.string().trim().min(2).optional(),
  })
  .refine((d) => Boolean((d.identifier || d.email || '').trim()), {
    message: 'Email or username is required.',
    path: ['email'],
  });

const resetPasswordSchema = z.object({
  token: z.string().trim().min(10, 'Valid reset token is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

const registerSchema = z.object({
  email: z.string().trim().email(),
  username: z.string().trim().min(3).max(40).optional(),
  password: z.string().min(8),
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  phone: z.string().optional(),
  role: z.enum(ALL_ROLES),
  branchId: z.string().optional(),
});

const patientSelfRegisterSchema = z.object({
  email: z.string().trim().email('Valid email is required.'),
  username: z.string().trim().min(3).max(40).optional(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  firstName: z.string().trim().min(2, 'First name is required.'),
  lastName: z.string().trim().min(2, 'Last name is required.'),
  phone: z.string().trim().min(6, 'Phone number is required.'),
  dateOfBirth: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']).optional(),
  bloodGroup: z.string().trim().max(10).optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  emergencyContact: z.string().trim().max(120).optional().nullable(),
  emergencyPhone: z.string().trim().max(30).optional().nullable(),
  role: z.string().optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

router.post('/login', authBruteForceLimiter, validateBody(loginSchema), login);
router.post('/refresh', refresh);
router.post('/forgot-password', authBruteForceLimiter, validateBody(forgotSchema), forgotPassword);
router.post('/reset-password', authBruteForceLimiter, validateBody(resetPasswordSchema), resetPassword);
router.post('/register-patient', authBruteForceLimiter, validateBody(patientSelfRegisterSchema), registerPatient);

router.post(
  '/register',
  authenticate,
  authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN),
  validateBody(registerSchema),
  register
);

router.get('/me', authenticate, getCurrentUser);
router.get('/activity', authenticate, getMyActivity);
router.post('/change-password', authenticate, validateBody(changePasswordSchema), changePassword);
router.post('/logout', authenticate, logout);

export default router;
