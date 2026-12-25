import bcrypt from 'bcryptjs';
import { prisma } from '../config/database.js';
import { PORTAL_BY_KEY } from '../../../shared/portals.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { signAccessToken, generateRefreshToken, hashToken } from '../utils/jwt.js';
import { recordAudit, createNotification } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';

function sanitizeUser(u) {
  const { passwordHash, ...rest } = u;
  return rest;
}

export const getPublicOverview = asyncHandler(async (_req, res) => {
  const [hospital, departments, doctors, counts] = await Promise.all([
    prisma.hospital.findFirst({ where: { isActive: true } }),
    prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.staffProfile.findMany({
      where: { user: { role: 'DOCTOR', isActive: true } },
      include: { user: { select: { firstName: true, lastName: true } }, department: { select: { id: true, name: true, code: true } } },
    }),
    Promise.all([
      prisma.patient.count(),
      prisma.bed.count({ where: { status: 'AVAILABLE' } }),
      prisma.appointment.count(),
      prisma.labTest.count(),
    ]),
  ]);

  res.json({
    success: true,
    data: {
      hospital,
      departments,
      doctors: doctors.map((d) => ({
        id: d.id,
        name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
        designation: d.designation,
        specialization: d.specialization,
        qualification: d.qualification,
        experienceYears: d.experienceYears,
        consultationFee: Number(d.consultationFee),
        departmentId: d.departmentId,
        departmentName: d.department.name,
        isAvailable: d.isAvailable,
      })),
      stats: {
        departments: departments.length,
        doctors: doctors.length,
        patients: counts[0],
        availableBeds: counts[1],
        appointments: counts[2],
        labServices: counts[3],
      },
    },
  });
});

export const login = asyncHandler(async (req, res) => {
  const { identifier, password, portalKey } = req.body;
  const ident = identifier.trim().toLowerCase();

  const user = await prisma.user.findFirst({
    where: { OR: [{ email: ident }, { username: ident }] },
    include: { staffProfile: { include: { department: true } }, patient: true },
  });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await recordAudit({ action: 'LOGIN_FAILED', resource: 'Auth', metadata: { identifier: ident } });
    throw new ApiError(401, 'Invalid email/username or password.');
  }
  if (!user.isActive) throw new ApiError(403, 'Account is disabled.');

  if (portalKey) {
    const targetPortal = PORTAL_BY_KEY[portalKey];
    if (!targetPortal) throw new ApiError(400, 'Invalid portal key.');
    const allowed = targetPortal.allowedRoles || [targetPortal.role];
    if (!allowed.includes(user.role)) {
      throw new ApiError(403, `Role ${user.role} cannot access the ${targetPortal.name}. Use your assigned portal.`);
    }
  }

  const accessToken = signAccessToken(user);
  const rawRefresh = generateRefreshToken();
  await prisma.$transaction([
    prisma.userSession.create({
      data: {
        userId: user.id,
        refreshTokenHash: hashToken(rawRefresh),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
    }),
    prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
  ]);

  await recordAudit({ userId: user.id, action: 'LOGIN_SUCCESS', resource: 'Auth', metadata: { portalKey: portalKey || user.role } });

  res.json({
    success: true,
    data: { accessToken, refreshToken: rawRefresh, user: sanitizeUser(user) },
  });
});

export const registerPatient = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, phone, password, dateOfBirth, gender, bloodGroup, address, emergencyContact, emergencyPhone } = req.body;
  const emailNorm = email.trim().toLowerCase();

  const existing = await prisma.user.findUnique({ where: { email: emailNorm } });
  if (existing) throw new ApiError(409, 'An account with this email already exists.');

  const hospital = await prisma.hospital.findFirst({ where: { isActive: true } });
  const branch = await prisma.branch.findFirst({ where: { hospitalId: hospital.id, isMain: true } });
  const passwordHash = await bcrypt.hash(password, 10);

  const created = await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(88001)');
    const maxRow = await tx.$queryRawUnsafe(`SELECT COALESCE(MAX(CAST(NULLIF(SUBSTRING(mrn FROM '([0-9]+)$'), '') AS BIGINT)), 0) AS n FROM "Patient"`);
    const mrn = `M360-2026-${String(Number(maxRow?.[0]?.n || 0) + 1).padStart(4, '0')}`;

    const user = await tx.user.create({
      data: {
        hospitalId: hospital.id,
        branchId: branch.id,
        email: emailNorm,
        username: `${firstName.toLowerCase().replace(/[^a-z0-9]/g, '')}.${mrn.slice(-4)}`,
        passwordHash,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        role: 'PATIENT',
      },
    });

    const patient = await tx.patient.create({
      data: {
        hospitalId: hospital.id,
        branchId: branch.id,
        userId: user.id,
        mrn,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : new Date('1995-01-01'),
        gender: gender || 'OTHER',
        bloodGroup: bloodGroup || null,
        phone: phone.trim(),
        email: emailNorm,
        address: address || null,
        emergencyContact: emergencyContact || null,
        emergencyPhone: emergencyPhone || null,
      },
    });

    return { user, patient };
  });

  await createNotification({
    role: 'RECEPTIONIST',
    title: `New Patient Registered (${created.patient.mrn})`,
    message: `${created.patient.firstName} ${created.patient.lastName} self-registered online.`,
  });
  await recordAudit({ userId: created.user.id, action: 'PATIENT_REGISTERED', resource: 'Patient', resourceId: created.patient.id });
  emitSyncEvent({ hospitalId: hospital.id, roles: ['RECEPTIONIST', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'], event: 'patient:registered', payload: { mrn: created.patient.mrn } });

  res.status(201).json({
    success: true,
    message: `Registration complete. Assigned Patient ID ${created.patient.mrn}.`,
    data: { user: sanitizeUser(created.user), patient: created.patient },
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: sanitizeUser(req.user) } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { phone, address, emergencyContact, emergencyPhone } = req.body;
  const user = await prisma.user.update({
    where: { id: req.user.id },
    data: { phone: phone?.trim() || req.user.phone },
  });
  if (req.user.patient) {
    await prisma.patient.update({
      where: { id: req.user.patient.id },
      data: {
        phone: phone?.trim() || undefined,
        address: address !== undefined ? address : undefined,
        emergencyContact: emergencyContact !== undefined ? emergencyContact : undefined,
        emergencyPhone: emergencyPhone !== undefined ? emergencyPhone : undefined,
      },
    });
  }
  await recordAudit({ userId: req.user.id, action: 'PROFILE_UPDATED', resource: 'User', resourceId: req.user.id });
  res.json({ success: true, message: 'Profile updated cleanly.', data: { user: sanitizeUser(user) } });
});

export const logout = asyncHandler(async (req, res) => {
  if (req.body?.refreshToken) {
    await prisma.userSession.updateMany({
      where: { userId: req.user.id, refreshTokenHash: hashToken(req.body.refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  await recordAudit({ userId: req.user.id, action: 'LOGOUT', resource: 'Auth' });
  res.json({ success: true, message: 'Signed out cleanly.' });
});

export const refreshSession = asyncHandler(async (req, res) => {
  const { refreshToken } = req.body;
  if (!refreshToken) throw new ApiError(400, 'Refresh token required.');
  const sess = await prisma.userSession.findUnique({
    where: { refreshTokenHash: hashToken(refreshToken) },
    include: { user: true },
  });
  if (!sess || sess.revokedAt || new Date(sess.expiresAt) <= new Date() || !sess.user.isActive) {
    throw new ApiError(401, 'Session expired or revoked.');
  }
  const accessToken = signAccessToken(sess.user);
  res.json({ success: true, data: { accessToken, user: sanitizeUser(sess.user) } });
});

export const listNotifications = asyncHandler(async (req, res) => {
  const notifications = await prisma.notification.findMany({
    where: {
      OR: [{ userId: req.user.id }, { role: req.user.role }, { userId: null, role: null }],
    },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });
  res.json({ success: true, data: { notifications } });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  const notif = await prisma.notification.update({
    where: { id: req.params.id },
    data: { isRead: true },
  });
  res.json({ success: true, data: { notification: notif } });
});
