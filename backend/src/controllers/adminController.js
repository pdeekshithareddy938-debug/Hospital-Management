import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { registerUser, sanitizeUser } from '../services/authService.js';
import { ALL_ROLES, ROLE_PERMISSIONS, USER_ROLES } from '../config/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword } from '../utils/password.js';
import { recordAuditLog } from '../services/auditService.js';

export const getBranches = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const where = { hospitalId, ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { id: branchId } : {}) };
  const branches = await prisma.branch.findMany({ where, orderBy: { isMainBranch: 'desc' } });
  res.status(200).json({ success: true, data: { branches } });
});

export const createBranch = asyncHandler(async (req, res) => {
  const branch = await prisma.branch.create({
    data: {
      ...req.body,
      hospitalId: req.user.hospitalId,
    },
  });
  res.status(201).json({ success: true, message: 'Branch created.', data: { branch } });
});

export const getDepartments = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const departments = await prisma.department.findMany({
    where: { hospitalId },
    orderBy: { name: 'asc' },
  });
  res.status(200).json({ success: true, data: { departments } });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const department = await prisma.department.create({
    data: {
      ...req.body,
      hospitalId,
      branchId,
    },
  });
  res.status(201).json({ success: true, message: 'Department created.', data: { department } });
});

export const getUsers = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const q = (req.query.q || '').trim();
  const role = (req.query.role || '').trim();
  const isActiveParam = req.query.isActive;

  const where = {
    hospitalId,
    ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
    ...(role ? { role } : {}),
    ...(isActiveParam === 'true' ? { isActive: true } : isActiveParam === 'false' ? { isActive: false } : {}),
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: 'insensitive' } },
            { username: { contains: q, mode: 'insensitive' } },
            { firstName: { contains: q, mode: 'insensitive' } },
            { lastName: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      username: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      branchId: true,
      lastLoginAt: true,
      createdAt: true,
      branch: { select: { name: true, code: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.status(200).json({ success: true, data: { users } });
});

export const createAdminUser = asyncHandler(async (req, res) => {
  if (req.body.role === USER_ROLES.SUPER_ADMIN && req.user.role !== USER_ROLES.SUPER_ADMIN) {
    throw new ApiError(403, 'Only a Super Administrator can create another Super Administrator.');
  }
  const user = await registerUser(req.body, req);
  res.status(201).json({ success: true, message: 'User created.', data: { user } });
});

export const updateAdminUser = asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'User not found.');
  }
  if (existing.id === req.user.id && req.body.role && req.body.role !== existing.role) {
    throw new ApiError(400, 'You cannot change your own active role.');
  }
  if (req.body.role === USER_ROLES.SUPER_ADMIN && req.user.role !== USER_ROLES.SUPER_ADMIN) {
    throw new ApiError(403, 'Only a Super Administrator can assign SUPER_ADMIN role.');
  }

  const updated = await prisma.user.update({
    where: { id: existing.id },
    data: {
      firstName: req.body.firstName?.trim() ?? existing.firstName,
      lastName: req.body.lastName?.trim() ?? existing.lastName,
      phone: req.body.phone !== undefined ? req.body.phone : existing.phone,
      username: req.body.username !== undefined ? req.body.username?.trim().toLowerCase() || null : existing.username,
      role: req.body.role ?? existing.role,
      branchId: req.body.branchId !== undefined ? req.body.branchId : existing.branchId,
    },
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'USER_UPDATED',
    resource: 'User',
    resourceId: updated.id,
    req,
    metadata: { role: updated.role },
  });

  res.status(200).json({ success: true, message: 'User updated.', data: { user: sanitizeUser(updated) } });
});

export const updateUserStatus = asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'User not found.');
  }
  if (existing.id === req.user.id && !req.body.isActive) {
    throw new ApiError(400, 'You cannot deactivate your own active Super Admin account.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: existing.id },
      data: { isActive: Boolean(req.body.isActive) },
    });
    if (!req.body.isActive) {
      await tx.userSession.updateMany({
        where: { userId: existing.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    return user;
  });

  await recordAuditLog({
    userId: req.user.id,
    action: updated.isActive ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
    resource: 'User',
    resourceId: updated.id,
    req,
  });

  res.status(200).json({
    success: true,
    message: `Account ${updated.isActive ? 'activated' : 'deactivated'}.`,
    data: { user: sanitizeUser(updated) },
  });
});

export const adminResetUserPassword = asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'User not found.');
  }

  const passwordHash = await hashPassword(req.body.newPassword);
  await prisma.$transaction([
    prisma.user.update({ where: { id: existing.id }, data: { passwordHash } }),
    prisma.userSession.updateMany({ where: { userId: existing.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);

  await recordAuditLog({
    userId: req.user.id,
    action: 'ADMIN_PASSWORD_RESET',
    resource: 'User',
    resourceId: existing.id,
    req,
  });

  res.status(200).json({ success: true, message: 'User password reset and active sessions revoked.' });
});

export const getRolesMatrix = asyncHandler(async (_req, res) => {
  const custom = await prisma.rolePermission.findMany();
  const customByRole = custom.reduce((acc, row) => {
    acc[row.role] = acc[row.role] || [];
    acc[row.role].push(row.permission);
    return acc;
  }, {});

  const roles = ALL_ROLES.map((role) => ({
    role,
    permissions: customByRole[role]?.length ? customByRole[role] : ROLE_PERMISSIONS[role] || [],
  }));
  res.status(200).json({ success: true, data: { roles } });
});

export const updateRolePermissions = asyncHandler(async (req, res) => {
  const { role, permissions } = req.body;
  if (!ALL_ROLES.includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid role specified.' });
  }
  await prisma.$transaction(async (tx) => {
    await tx.rolePermission.deleteMany({ where: { role } });
    if (Array.isArray(permissions) && permissions.length > 0) {
      await tx.rolePermission.createMany({
        data: permissions.map((perm) => ({
          role,
          permission: perm.trim(),
          module: perm.split(':')[0] || 'general',
        })),
      });
    }
  });
  res.status(200).json({ success: true, message: `Permissions updated for ${role}.` });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  const logs = await prisma.auditLog.findMany({
    where: {
      OR: [{ user: { hospitalId: req.user.hospitalId } }, { userId: null }],
    },
    include: {
      user: { select: { email: true, role: true, firstName: true, lastName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });
  res.status(200).json({ success: true, data: { logs } });
});
