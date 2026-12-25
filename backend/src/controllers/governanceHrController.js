import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { recordAudit } from '../utils/audit.js';

export const listGovernanceData = asyncHandler(async (req, res) => {
  const [branches, departments, users, staff, roles, auditLogs] = await Promise.all([
    prisma.branch.findMany({ where: { hospitalId: req.user.hospitalId } }),
    prisma.department.findMany({ where: { hospitalId: req.user.hospitalId }, orderBy: { name: 'asc' } }),
    prisma.user.findMany({
      where: { hospitalId: req.user.hospitalId },
      select: { id: true, email: true, username: true, firstName: true, lastName: true, role: true, isActive: true, lastLoginAt: true, branchId: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.staffProfile.findMany({
      where: { user: { hospitalId: req.user.hospitalId } },
      include: { user: { select: { firstName: true, lastName: true, email: true, role: true, isActive: true } }, department: true },
      orderBy: { employeeCode: 'asc' },
    }),
    prisma.role.findMany({ include: { permissions: { include: { permission: true } } } }),
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 40, include: { user: { select: { firstName: true, lastName: true, role: true } } } }),
  ]);
  res.json({ success: true, data: { branches, departments, users, staff, roles, auditLogs } });
});

export const createDepartment = asyncHandler(async (req, res) => {
  const dept = await prisma.department.create({
    data: { hospitalId: req.user.hospitalId, code: req.body.code.toUpperCase(), name: req.body.name, category: req.body.category || 'CLINICAL', floor: req.body.floor || '1st Floor', description: req.body.description || '' },
  });
  await recordAudit({ userId: req.user.id, action: 'DEPARTMENT_CREATED', resource: 'Department', resourceId: dept.id });
  res.status(201).json({ success: true, message: `Department ${dept.name} created.`, data: { department: dept } });
});

export const createStaffUser = asyncHandler(async (req, res) => {
  const { email, firstName, lastName, phone, role, departmentId, password, designation } = req.body;
  const emailNorm = email.trim().toLowerCase();
  const exists = await prisma.user.findUnique({ where: { email: emailNorm } });
  if (exists) throw new ApiError(409, 'Email already registered.');

  const hash = await bcrypt.hash(password || 'Micro360@Demo1', 10);
  const branch = await prisma.branch.findFirst({ where: { hospitalId: req.user.hospitalId, isMain: true } });

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: { hospitalId: req.user.hospitalId, branchId: branch.id, email: emailNorm, username: emailNorm.split('@')[0], passwordHash: hash, firstName, lastName, phone: phone || '+91-90000-00000', role },
    });
    if (departmentId) {
      await tx.staffProfile.create({
        data: { userId: u.id, departmentId, employeeCode: `EMP-${String(Date.now()).slice(-5)}`, designation: designation || role },
      });
    }
    return u;
  });

  await recordAudit({ userId: req.user.id, action: 'STAFF_USER_CREATED', resource: 'User', resourceId: user.id });
  res.status(201).json({ success: true, message: `Account ${user.email} provisioned under ${role}.`, data: { user } });
});

export const listHrRecords = asyncHandler(async (req, res) => {
  const [staff, attendance, leaves, payroll, training] = await Promise.all([
    prisma.staffProfile.findMany({ where: { user: { hospitalId: req.user.hospitalId } }, include: { user: { select: { firstName: true, lastName: true, role: true } }, department: true } }),
    prisma.attendance.findMany({ include: { staff: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { date: 'desc' }, take: 30 }),
    prisma.leaveRequest.findMany({ include: { staff: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { startDate: 'desc' } }),
    prisma.payrollRecord.findMany({ include: { staff: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { payPeriod: 'desc' } }),
    prisma.trainingRecord.findMany({ include: { staff: { include: { user: { select: { firstName: true, lastName: true } } } } }, orderBy: { completedOn: 'desc' } }),
  ]);
  res.json({ success: true, data: { staff, attendance, leaves, payroll, training } });
});

export const createHrEntry = asyncHandler(async (req, res) => {
  const { type } = req.body;
  if (type === 'ATTENDANCE') {
    const rec = await prisma.attendance.create({ data: { staffId: req.body.staffId, date: new Date(), shift: req.body.shift || 'DAY', status: req.body.status || 'PRESENT', notes: req.body.notes || null } });
    return res.status(201).json({ success: true, data: { record: rec } });
  }
  if (type === 'LEAVE_DECISION') {
    const rec = await prisma.leaveRequest.update({ where: { id: req.body.leaveId }, data: { status: req.body.status } });
    return res.json({ success: true, data: { record: rec } });
  }
  const gross = Number(req.body.grossPay || 60000);
  const ded = Number(req.body.deductions || 5000);
  const rec = await prisma.payrollRecord.create({
    data: { staffId: req.body.staffId, payPeriod: req.body.payPeriod || '2026-12', grossPay: gross, deductions: ded, netPay: gross - ded },
  });
  return res.status(201).json({ success: true, data: { record: rec } });
});

export const submitFeedback = asyncHandler(async (req, res) => {
  const fb = await prisma.patientFeedback.create({
    data: { patientId: req.user?.patient?.id || null, authorName: req.body.authorName, department: req.body.department, rating: Number(req.body.rating || 5), comment: req.body.comment },
  });
  res.status(201).json({ success: true, message: 'Thank you for your feedback.', data: { feedback: fb } });
});
