import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword, verifyPassword } from '../utils/password.js';
import { generateOpaqueToken, hashOpaqueToken, signAccessToken } from '../utils/jwt.js';
import { recordAuditLog } from './auditService.js';
import { PORTAL_LOGIN_CONFIG } from '../config/roles.js';
import { ensurePatientRecordForUser } from '../utils/patientAccount.js';

export function sanitizeUser(user) {
  return {
    id: user.id,
    hospitalId: user.hospitalId,
    branchId: user.branchId,
    email: user.email,
    username: user.username || null,
    firstName: user.firstName,
    lastName: user.lastName,
    phone: user.phone,
    role: user.role,
    isActive: user.isActive,
    lastLoginAt: user.lastLoginAt,
  };
}

function getRefreshTtlMs(rememberMe) {
  return (rememberMe ? 7 * 24 : 24) * 60 * 60 * 1000;
}

export async function loginUser({ identifier, email, password, rememberMe = false, portalKey }, req) {
  const loginId = (identifier || email || '').trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: {
      OR: [{ email: loginId }, { username: loginId }],
    },
  });

  if (!user) {
    await recordAuditLog({
      action: 'LOGIN_FAILED',
      resource: 'Auth',
      req,
      metadata: { identifier: loginId, reason: 'USER_NOT_FOUND' },
    });
    throw new ApiError(401, 'Invalid credentials.');
  }

  if (!user.isActive) {
    await recordAuditLog({
      userId: user.id,
      action: 'LOGIN_BLOCKED_INACTIVE',
      resource: 'Auth',
      resourceId: user.id,
      req,
    });
    throw new ApiError(403, 'Account is deactivated. Contact Super Administrator.');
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
    throw new ApiError(401, 'Invalid credentials.');
  }

  if (portalKey) {
    const portalSpec = PORTAL_LOGIN_CONFIG[portalKey];
    if (!portalSpec || !portalSpec.allowedRoles.includes(user.role)) {
      await recordAuditLog({
        userId: user.id,
        action: 'PORTAL_LOGIN_ROLE_MISMATCH',
        resource: 'Auth',
        resourceId: user.id,
        req,
        metadata: { portalKey, userRole: user.role },
      });
      throw new ApiError(
        403,
        `Access denied for ${portalSpec?.label || portalKey}. Your role (${user.role}) must sign in through its assigned portal.`
      );
    }
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const { token: accessToken, tokenId } = signAccessToken(updated);
  const rawRefreshToken = generateOpaqueToken(48);
  const refreshTokenHash = hashOpaqueToken(rawRefreshToken);
  const familyId = crypto.randomUUID();
  const ttlMs = getRefreshTtlMs(Boolean(rememberMe));

  await prisma.userSession.create({
    data: {
      userId: updated.id,
      tokenId,
      familyId,
      refreshTokenHash,
      rememberMe: Boolean(rememberMe),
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
    metadata: { rememberMe: Boolean(rememberMe), tokenId },
  });

  return {
    accessToken,
    refreshToken: rawRefreshToken,
    rememberMe: Boolean(rememberMe),
    ttlMs,
    user: sanitizeUser(updated),
  };
}

export async function refreshUserSession(rawRefreshToken, req) {
  if (!rawRefreshToken) {
    throw new ApiError(401, 'Refresh token is required.');
  }

  const tokenHash = hashOpaqueToken(rawRefreshToken);
  const session = await prisma.userSession.findUnique({
    where: { refreshTokenHash: tokenHash },
    include: { user: true },
  });

  if (!session) {
    throw new ApiError(401, 'Invalid refresh session.');
  }

  // Detect refresh token reuse: revoke entire token family immediately
  if (session.revokedAt) {
    if (session.familyId) {
      await prisma.userSession.updateMany({
        where: { familyId: session.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    await recordAuditLog({
      userId: session.userId,
      action: 'REFRESH_TOKEN_REUSE_DETECTED',
      resource: 'Auth',
      resourceId: session.id,
      req,
      metadata: { familyId: session.familyId },
    });
    throw new ApiError(401, 'Refresh token reuse detected. Session family revoked.');
  }

  if (new Date(session.expiresAt) <= new Date()) {
    await prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date() },
    });
    throw new ApiError(401, 'Refresh token expired. Please sign in again.');
  }

  if (!session.user.isActive) {
    throw new ApiError(403, 'Account is deactivated. Contact Super Administrator.');
  }

  const { token: accessToken, tokenId: newTokenId } = signAccessToken(session.user);
  const newRawRefreshToken = generateOpaqueToken(48);
  const newRefreshTokenHash = hashOpaqueToken(newRawRefreshToken);
  const ttlMs = getRefreshTtlMs(session.rememberMe);

  await prisma.$transaction([
    prisma.userSession.update({
      where: { id: session.id },
      data: { revokedAt: new Date(), replacedByTokenId: newTokenId },
    }),
    prisma.userSession.create({
      data: {
        userId: session.userId,
        tokenId: newTokenId,
        familyId: session.familyId || crypto.randomUUID(),
        refreshTokenHash: newRefreshTokenHash,
        rememberMe: session.rememberMe,
        ipAddress: req?.ip || null,
        userAgent: req?.get('user-agent') || null,
        expiresAt: new Date(Date.now() + ttlMs),
      },
    }),
  ]);

  await recordAuditLog({
    userId: session.userId,
    action: 'SESSION_REFRESHED',
    resource: 'Auth',
    resourceId: newTokenId,
    req,
  });

  return {
    accessToken,
    refreshToken: newRawRefreshToken,
    rememberMe: session.rememberMe,
    ttlMs,
    user: sanitizeUser(session.user),
  };
}

export async function registerUser(payload, req) {
  const normalized = payload.email.trim().toLowerCase();
  const usernameNorm = payload.username ? payload.username.trim().toLowerCase() : null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: normalized },
        ...(usernameNorm ? [{ username: usernameNorm }] : []),
      ],
    },
  });
  if (existing) {
    throw new ApiError(409, 'An account with this email or username already exists.');
  }

  const hospitalId = payload.hospitalId || req.user?.hospitalId;
  let targetHospitalId = hospitalId;
  if (!targetHospitalId) {
    const firstHospital = await prisma.hospital.findFirst();
    if (!firstHospital) throw new ApiError(400, 'No hospital tenant configured.');
    targetHospitalId = firstHospital.id;
  }

  const passwordHash = await hashPassword(payload.password);

  const user = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        hospitalId: targetHospitalId,
        branchId: payload.branchId || req.user?.branchId || null,
        email: normalized,
        username: usernameNorm,
        passwordHash,
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        phone: payload.phone || null,
        role: payload.role,
      },
    });
    if (createdUser.role === 'PATIENT') {
      await ensurePatientRecordForUser(tx, createdUser);
    }
    return createdUser;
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

// Public self-registration: STRICTLY forces role='PATIENT' and rejects privileged role attempts
export async function registerPatientSelf(payload, req) {
  if (payload.role && payload.role !== 'PATIENT') {
    await recordAuditLog({
      action: 'PRIVILEGE_ESCALATION_BLOCKED',
      resource: 'Auth',
      req,
      metadata: { attemptedRole: payload.role, email: payload.email },
    });
    throw new ApiError(403, 'Public registration can only create PATIENT accounts.');
  }

  const normalized = payload.email.trim().toLowerCase();
  const usernameNorm = payload.username ? payload.username.trim().toLowerCase() : null;

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: normalized },
        ...(usernameNorm ? [{ username: usernameNorm }] : []),
      ],
    },
  });
  if (existing) {
    throw new ApiError(409, 'An account with this email or username already exists.');
  }

  const hospital = await prisma.hospital.findFirst({ where: { isActive: true } });
  const branch = hospital
    ? await prisma.branch.findFirst({ where: { hospitalId: hospital.id, isMainBranch: true } })
    : null;
  if (!hospital || !branch) {
    throw new ApiError(500, 'Hospital configuration missing.');
  }

  const passwordHash = await hashPassword(payload.password);

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        hospitalId: hospital.id,
        branchId: branch.id,
        email: normalized,
        username: usernameNorm,
        passwordHash,
        firstName: payload.firstName.trim(),
        lastName: payload.lastName.trim(),
        phone: payload.phone.trim(),
        role: 'PATIENT',
        isActive: true,
      },
    });

    const patient = await ensurePatientRecordForUser(tx, user, {
      branchId: branch.id,
      firstName: payload.firstName,
      lastName: payload.lastName,
      dateOfBirth: payload.dateOfBirth,
      gender: payload.gender,
      bloodGroup: payload.bloodGroup || null,
      phone: payload.phone,
      email: normalized,
      address: payload.address || null,
      emergencyContact: payload.emergencyContact || null,
      emergencyPhone: payload.emergencyPhone || null,
    });

    return { user, patient };
  });

  await recordAuditLog({
    userId: created.user.id,
    action: 'PATIENT_SELF_REGISTERED',
    resource: 'User',
    resourceId: created.user.id,
    req,
  });

  return {
    user: sanitizeUser(created.user),
    mrn: created.patient.mrn,
  };
}

export async function changeUserPassword(userId, { currentPassword, newPassword }, req) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new ApiError(404, 'User not found.');

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    throw new ApiError(401, 'Current password is incorrect.');
  }

  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { passwordHash } }),
    prisma.userSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

  await recordAuditLog({
    userId,
    action: 'PASSWORD_CHANGED',
    resource: 'Auth',
    resourceId: userId,
    req,
  });

  return { changed: true };
}

export async function requestPasswordReset({ email, identifier }, req) {
  const lookup = (identifier || email || '').trim().toLowerCase();
  const user = await prisma.user.findFirst({
    where: { OR: [{ email: lookup }, { username: lookup }] },
    select: { id: true, isActive: true },
  });

  let devToken = null;
  if (user?.isActive) {
    const rawToken = generateOpaqueToken(24);
    const tokenHash = hashOpaqueToken(rawToken);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
    });
    if (process.env.NODE_ENV !== 'production') {
      devToken = rawToken;
    }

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
    // Generic message prevents user enumeration
    message:
      'If an active hospital account matches your request, password reset instructions have been processed.',
    ...(devToken && process.env.EXPOSE_DEV_RESET_TOKEN === 'true' ? { devResetToken: devToken } : {}),
  };
}

export async function resetPasswordWithToken({ token, newPassword }, req) {
  const tokenHash = hashOpaqueToken(token.trim());
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || record.usedAt || new Date(record.expiresAt) <= new Date()) {
    throw new ApiError(400, 'Invalid or expired password reset token.');
  }

  const passwordHash = await hashPassword(newPassword);

  await prisma.$transaction([
    prisma.user.update({ where: { id: record.userId }, data: { passwordHash } }),
    prisma.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } }),
    prisma.userSession.updateMany({ where: { userId: record.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

  await recordAuditLog({
    userId: record.userId,
    action: 'PASSWORD_RESET_COMPLETED',
    resource: 'Auth',
    resourceId: record.userId,
    req,
  });

  return { reset: true };
}
