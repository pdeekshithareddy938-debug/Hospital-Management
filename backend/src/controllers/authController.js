import { asyncHandler } from '../utils/asyncHandler.js';
import {
  loginUser,
  refreshUserSession,
  registerUser,
  registerPatientSelf,
  requestPasswordReset,
  resetPasswordWithToken,
  changeUserPassword,
} from '../services/authService.js';
import { recordAuditLog } from '../services/auditService.js';
import { ROLE_PERMISSIONS } from '../config/roles.js';
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { generateOpaqueToken } from '../utils/jwt.js';

const REFRESH_COOKIE = 'micro360_refresh_token';
const CSRF_COOKIE = 'micro360_csrf';

function setAuthCookies(res, refreshToken, ttlMs, rememberMe) {
  const cookieBase = {
    secure: env.isProd,
    sameSite: env.isProd ? 'none' : 'lax',
    path: '/',
    ...(rememberMe ? { maxAge: ttlMs } : {}),
  };

  res.cookie(REFRESH_COOKIE, refreshToken, {
    ...cookieBase,
    httpOnly: true,
  });

  res.cookie(CSRF_COOKIE, generateOpaqueToken(24), {
    ...cookieBase,
    httpOnly: false,
  });
}

function clearAuthCookies(res) {
  res.clearCookie(REFRESH_COOKIE, { path: '/' });
  res.clearCookie(CSRF_COOKIE, { path: '/' });
}

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body, req);
  setAuthCookies(res, result.refreshToken, result.ttlMs, result.rememberMe);

  res.status(200).json({
    success: true,
    message: 'Authentication successful.',
    data: {
      accessToken: result.accessToken,
      rememberMe: result.rememberMe,
      user: result.user,
      permissions: ROLE_PERMISSIONS[result.user.role] || [],
    },
  });
});

export const refresh = asyncHandler(async (req, res) => {
  const cookieToken = req.cookies?.[REFRESH_COOKIE];
  const bodyToken = req.body?.refreshToken;
  const rawToken = cookieToken || bodyToken;

  // Enforce CSRF double-submit verification when authenticating via HttpOnly cookie
  if (cookieToken) {
    const csrfCookie = req.cookies?.[CSRF_COOKIE];
    const csrfHeader = req.get('x-csrf-token');
    if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
      return res.status(403).json({
        success: false,
        message: 'CSRF validation failed for cookie session refresh.',
      });
    }
  }

  try {
    const result = await refreshUserSession(rawToken, req);
    setAuthCookies(res, result.refreshToken, result.ttlMs, result.rememberMe);

    return res.status(200).json({
      success: true,
      message: 'Session refreshed.',
      data: {
        accessToken: result.accessToken,
        user: result.user,
        permissions: ROLE_PERMISSIONS[result.user.role] || [],
      },
    });
  } catch (error) {
    clearAuthCookies(res);
    throw error;
  }
});

export const register = asyncHandler(async (req, res) => {
  const user = await registerUser(req.body, req);
  res.status(201).json({
    success: true,
    message: 'User account provisioned successfully.',
    data: { user },
  });
});

export const registerPatient = asyncHandler(async (req, res) => {
  const result = await registerPatientSelf(req.body, req);
  res.status(201).json({
    success: true,
    message: 'Patient account registered successfully.',
    data: result,
  });
});

export const getCurrentUser = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
      permissions: ROLE_PERMISSIONS[req.user.role] || [],
    },
  });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const result = await requestPasswordReset(req.body, req);
  res.status(200).json({
    success: true,
    message: result.message,
    data: result,
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const result = await resetPasswordWithToken(req.body, req);
  clearAuthCookies(res);
  res.status(200).json({
    success: true,
    message: 'Password has been reset successfully. Please sign in.',
    data: result,
  });
});

export const changePassword = asyncHandler(async (req, res) => {
  await changeUserPassword(req.user.id, req.body, req);
  clearAuthCookies(res);
  res.status(200).json({ success: true, message: 'Password updated successfully.' });
});

export const getMyActivity = asyncHandler(async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: { userId: req.user.id },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  res.status(200).json({ success: true, data: { logs } });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.tokenId) {
    await prisma.userSession.updateMany({
      where: { tokenId: req.tokenId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  clearAuthCookies(res);
  await recordAuditLog({
    userId: req.user?.id,
    action: 'LOGOUT',
    resource: 'Auth',
    resourceId: req.user?.id,
    req,
  });
  res.status(200).json({ success: true, message: 'Session closed.' });
});
