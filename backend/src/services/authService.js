import { prisma } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { signAccessToken } from '../utils/jwt.js';
import { recordAuditLog } from './auditService.js';

function sanitizeUser(user) {
  return {
    id: user.id,
    hospitalId: user.hospitalId,
    branchId: user.branchId,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function loginUser({ email, password, rememberMe = false }, req) {
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized } });

  if (!user) {
    await recordAuditLog({
      action: 'LOGIN_FAILED',
      resource: 'Auth',
      req,
      metadata: { email: normalized, reason: 'USER_NOT_FOUND' },
    });
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'Account is disabled. Contact Super Administrator.');
  }

  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) {
    await recordAuditLog({
      userId: user.id,
      action: 'LOGIN_FAILED',
      resource: 'Auth',
      req,
      metadata: { reason: 'INVALID_PASSWORD' },
    });
    throw new ApiError(401, 'Invalid email or password.');
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const { token: accessToken, tokenId } = signAccessToken(updated, { rememberMe });
  const ttlMs = (rememberMe ? 7 * 24 : 8) * 60 * 60 * 1000;

  await prisma.userSession.create({
    data: {
      userId: updated.id,
      tokenId,
      ipAddress: req?.ip || null,
      userAgent: req?.get('user-agent') || null,
      expiresAt: new Date(Date.now() + ttlMs),
    },
  });

  await recordAuditLog({
    userId: updated.id,
    action: 'LOGIN_SUCCESS',
    resource: 'Auth',
    resourceId: updated.id,
    req,
    metadata: { rememberMe, tokenId },
  });

  return { accessToken, rememberMe, user: sanitizeUser(updated) };
}

export async function registerUser(payload, req) {
  const normalized = payload.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalized } });
  if (existing) {
    throw new ApiError(409, 'An account with this email address already exists.');
  }

  const hospitalId = payload.hospitalId || req.user?.hospitalId;
  let targetHospitalId = hospitalId;
  if (!targetHospitalId) {
    const firstHospital = await prisma.hospital.findFirst();
    if (!firstHospital) throw new ApiError(400, 'No hospital tenant configured.');
    targetHospitalId = firstHospital.id;
  }

  const passwordHash = await hashPassword(payload.password);

  const user = await prisma.user.create({
    data: {
      hospitalId: targetHospitalId,
      branchId: payload.branchId || req.user?.branchId || null,
      email: normalized,
      passwordHash,
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      phone: payload.phone || null,
      role: payload.role,
    },
  });

  await recordAuditLog({
    userId: req.user?.id || user.id,
    action: 'USER_CREATED',
    resource: 'User',
    resourceId: user.id,
    req,
    metadata: { role: user.role },
  });

  return sanitizeUser(user);
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, req) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, 'User not found.');

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  await recordAuditLog({
    userId,
    action: 'PASSWORD_CHANGED',
    resource: 'Auth',
    resourceId: userId,
    req,
  });

  return { changed: true };
}

export async function requestPasswordReset({ email }, req) {
  const normalized = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalized }, select: { id: true, isActive: true } });

  if (user?.isActive) {
    await recordAuditLog({
      userId: user.id,
      action: 'PASSWORD_RESET_REQUESTED',
      resource: 'Auth',
      resourceId: user.id,
      req,
    });
  }

  return {
    accepted: true,
    message:
      'If an active account exists for this email, a password reset audit request has been logged for administrator verification.',
  };
}
