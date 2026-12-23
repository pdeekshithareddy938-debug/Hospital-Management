import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { registerUser } from '../services/authService.js';
import { ALL_ROLES, ROLE_PERMISSIONS } from '../config/roles.js';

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
  const where = {
    hospitalId,
    ...(req.user.role === 'BRANCH_ADMIN' && branchId ? { branchId } : {}),
  };
  const users = await prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      firstName: true,
      lastName: true,
      phone: true,
      role: true,
      isActive: true,
      branchId: true,
      lastLoginAt: true,
      branch: { select: { name: true, code: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.status(200).json({ success: true, data: { users } });
});

export const createAdminUser = asyncHandler(async (req, res) => {
  const user = await registerUser(req.body, req);
  res.status(201).json({ success: true, message: 'User created.', data: { user } });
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
