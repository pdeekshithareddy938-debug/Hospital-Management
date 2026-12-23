import { asyncHandler } from '../utils/asyncHandler.js';
import { loginUser, registerUser, requestPasswordReset, changeUserPassword } from '../services/authService.js';
import { recordAuditLog } from '../services/auditService.js';
import { ROLE_PERMISSIONS } from '../config/roles.js';
import { prisma } from '../config/database.js';

export const login = asyncHandler(async (req, res) => {
  const result = await loginUser(req.body, req);
  res.status(200).json({
    success: true,
    message: 'Authentication successful.',
    data: {
      ...result,
      permissions: ROLE_PERMISSIONS[result.user.role] || [],
    },
  });
});

export const register = asyncHandler(async (req, res) => {
  const user = await registerUser(req.body, req);
  res.status(201).json({
    success: true,
    message: 'User account provisioned successfully.',
    data: { user },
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

export const changePassword = asyncHandler(async (req, res) => {
  await changeUserPassword(req.user.id, req.body, req);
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
  await recordAuditLog({
    userId: req.user?.id,
    action: 'LOGOUT',
    resource: 'Auth',
    resourceId: req.user?.id,
    req,
  });
  res.status(200).json({ success: true, message: 'Session closed.' });
});
