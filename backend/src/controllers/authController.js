import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { prisma } from '../config/database.js';
import { PORTAL_BY_KEY } from '../../../shared/portals.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { signAccessToken, generateRefreshToken, hashToken } from '../utils/jwt.js';
import { recordAudit, createNotification } from '../utils/audit.js';
import { emitSyncEvent } from '../config/socket.js';
import { verifyFirebaseIdToken } from '../services/firebaseService.js';
import { sendTransactionalEmail } from '../services/brevoService.js';

const resetCodeStore = new Map();

async function findUserByPortalIdentifier(identifier) {
  const raw = identifier.trim();
  const normalized = raw.toLowerCase();
  return prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: normalized, mode: 'insensitive' } },
        { username: { equals: normalized, mode: 'insensitive' } },
        { phone: raw },
        { patient: { is: { mrn: { equals: raw, mode: 'insensitive' } } } },
        { staffProfile: { is: { employeeCode: { equals: raw, mode: 'insensitive' } } } },
      ],
    },
    include: { staffProfile: { include: { department: true } }, patient: true },
  });
}

function sanitizeUser(u) {
  const { passwordHash, ...rest } = u;
  return rest;
}

export const getPublicOverview = asyncHandler(async (_req, res) => {
  const [hospital, departments, doctors, counts] = await Promise.all([
    prisma.hospital.findFirst({ where: { isActive: true } }),
    prisma.department.findMany({ where: { isActive: true }, include: { _count: { select: { staff: true, appointments: true } } }, orderBy: { name: 'asc' } }),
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

  const user = await findUserByPortalIdentifier(identifier);

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await recordAudit({ action: 'LOGIN_FAILED', resource: 'Auth', metadata: { identifier: ident } });
    throw new ApiError(401, 'Invalid credentials or unrecognized ID for this portal.');
  }
  if (!user.isActive) throw new ApiError(403, 'Account is disabled.');

  if (portalKey) {
    const targetPortal = PORTAL_BY_KEY[portalKey];
    if (!targetPortal) throw new ApiError(400, 'Invalid portal key.');
    if (user.role !== targetPortal.role) {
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
  await sendTransactionalEmail({
    userId: created.user.id,
    toEmail: created.user.email,
    toName: `${created.user.firstName} ${created.user.lastName}`,
    templateKey: 'PATIENT_WELCOME',
    params: { mrn: created.patient.mrn },
    resourceType: 'Patient',
    resourceId: created.patient.id,
  });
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

export const forgotPassword = asyncHandler(async (req, res) => {
  const { identifier, portalKey } = req.body;
  const user = await findUserByPortalIdentifier(identifier);
  if (!user || !user.isActive) {
    throw new ApiError(404, 'No active hospital account matches that ID, phone, or email.');
  }
  if (portalKey) {
    const targetPortal = PORTAL_BY_KEY[portalKey];
    if (targetPortal && user.role !== targetPortal.role) {
      throw new ApiError(403, `This account belongs to role ${user.role}, not ${targetPortal.name}.`);
    }
  }
  const code = String(crypto.randomInt(100000, 999999));
  resetCodeStore.set(user.id, {
    codeHash: hashToken(code),
    expiresAt: Date.now() + 10 * 60 * 1000,
  });
  await recordAudit({
    userId: user.id,
    action: 'PASSWORD_RESET_REQUESTED',
    resource: 'Auth',
    metadata: { portalKey: portalKey || user.role },
  });
  await sendTransactionalEmail({
    userId: user.id,
    toEmail: user.email,
    toName: `${user.firstName} ${user.lastName}`,
    templateKey: 'PASSWORD_RESET',
    params: { code },
    resourceType: 'Auth',
    resourceId: user.id,
  });
  res.json({
    success: true,
    message: 'Password reset verification code generated.',
    data: {
      maskedEmail: user.email.replace(/(^..).*(@.*$)/, '$1***$2'),
      expiresInMinutes: 10,
      ...(env.nodeEnv !== 'production' ? { devResetCode: code } : {}),
    },
  });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { identifier, code, newPassword, portalKey } = req.body;
  const user = await findUserByPortalIdentifier(identifier);
  if (!user || !user.isActive) {
    throw new ApiError(404, 'Account not found or disabled.');
  }
  if (portalKey) {
    const targetPortal = PORTAL_BY_KEY[portalKey];
    if (targetPortal && user.role !== targetPortal.role) {
      throw new ApiError(403, `Role mismatch for ${targetPortal.name}.`);
    }
  }
  const entry = resetCodeStore.get(user.id);
  if (!entry || entry.expiresAt < Date.now() || entry.codeHash !== hashToken(code.trim())) {
    throw new ApiError(400, 'Invalid or expired verification code.');
  }
  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { passwordHash } }),
    prisma.userSession.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  resetCodeStore.delete(user.id);
  await recordAudit({ userId: user.id, action: 'PASSWORD_RESET_COMPLETED', resource: 'Auth' });
  res.json({ success: true, message: 'Password updated cleanly. You may now sign in with your new password.' });
});

export const googleSignIn = asyncHandler(async (req, res) => {
  const { idToken, portalKey } = req.body;
  const fb = await verifyFirebaseIdToken(idToken);
  const targetPortal = portalKey ? PORTAL_BY_KEY[portalKey] : null;
  if (portalKey && !targetPortal) {
    throw new ApiError(400, 'Invalid portal key.');
  }

  let user = await prisma.user.findFirst({
    where: { OR: [{ firebaseUid: fb.uid }, { email: { equals: fb.email, mode: 'insensitive' } }] },
    include: { staffProfile: { include: { department: true } }, patient: true },
  });

  if (user) {
    if (!user.isActive || user.deletedAt) throw new ApiError(403, 'Account is disabled.');
    if (targetPortal && user.role !== targetPortal.role) {
      throw new ApiError(403, `Role ${user.role} cannot access the ${targetPortal.name}. Use your assigned portal.`);
    }
    user = await prisma.user.update({
      where: { id: user.id },
      data: {
        firebaseUid: fb.uid,
        authProvider: user.authProvider === 'LOCAL' ? 'BOTH' : user.authProvider,
        emailVerified: user.emailVerified || fb.emailVerified,
        avatarUrl: user.avatarUrl || fb.picture,
        lastLoginAt: new Date(),
      },
      include: { staffProfile: { include: { department: true } }, patient: true },
    });
  } else {
    if (targetPortal && targetPortal.key !== 'PATIENT') {
      throw new ApiError(
        403,
        `No pre-authorized ${targetPortal.shortName} account matches ${fb.email}. Staff accounts are provisioned by Hospital Administration.`
      );
    }

    const hospital = await prisma.hospital.findFirst({ where: { isActive: true } });
    const branch = await prisma.branch.findFirst({ where: { hospitalId: hospital.id, isMain: true } });
    const nameParts = (fb.name || fb.email.split('@')[0]).trim().split(/\s+/);
    const firstName = nameParts[0] || 'Patient';
    const lastName = nameParts.slice(1).join(' ') || 'Member';
    const randomPwdHash = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);

    const created = await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(88001)');
      const dupPatient = await tx.patient.findFirst({
        where: { hospitalId: hospital.id, email: { equals: fb.email, mode: 'insensitive' } },
      });
      const maxRow = await tx.$queryRawUnsafe(`SELECT COALESCE(MAX(CAST(NULLIF(SUBSTRING(mrn FROM '([0-9]+)$'), '') AS BIGINT)), 0) AS n FROM "Patient"`);
      const mrn = `M360-2026-${String(Number(maxRow?.[0]?.n || 0) + 1).padStart(4, '0')}`;

      const newUser = await tx.user.create({
        data: {
          hospitalId: hospital.id,
          branchId: branch.id,
          email: fb.email,
          username: `${firstName.toLowerCase().replace(/[^a-z0-9]/g, '')}.${mrn.slice(-4)}`,
          passwordHash: randomPwdHash,
          firstName,
          lastName,
          phone: 'Pending Update',
          role: 'PATIENT',
          firebaseUid: fb.uid,
          authProvider: 'GOOGLE',
          emailVerified: fb.emailVerified,
          avatarUrl: fb.picture,
          lastLoginAt: new Date(),
        },
      });

      const patient = dupPatient
        ? await tx.patient.update({ where: { id: dupPatient.id }, data: { userId: newUser.id } })
        : await tx.patient.create({
            data: {
              hospitalId: hospital.id,
              branchId: branch.id,
              userId: newUser.id,
              mrn,
              firstName,
              lastName,
              dateOfBirth: new Date('1995-01-01'),
              gender: 'OTHER',
              phone: 'Pending Update',
              email: fb.email,
            },
          });

      return { newUser, patient };
    });

    user = await prisma.user.findUnique({
      where: { id: created.newUser.id },
      include: { staffProfile: { include: { department: true } }, patient: true },
    });

    await createNotification({
      role: 'RECEPTIONIST',
      title: `New Google Patient (${created.patient.mrn})`,
      message: `${firstName} ${lastName} signed in with Google.`,
    });
    await sendTransactionalEmail({
      userId: user.id,
      toEmail: user.email,
      toName: `${user.firstName} ${user.lastName}`,
      templateKey: 'PATIENT_WELCOME',
      params: { mrn: created.patient.mrn },
      resourceType: 'Patient',
      resourceId: created.patient.id,
    });
    emitSyncEvent({
      hospitalId: hospital.id,
      roles: ['RECEPTIONIST', 'HOSPITAL_ADMIN', 'SUPER_ADMIN'],
      event: 'patient:registered',
      payload: { mrn: created.patient.mrn },
    });
  }

  const accessToken = signAccessToken(user);
  const rawRefresh = generateRefreshToken();
  await prisma.userSession.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashToken(rawRefresh),
      expiresAt: new Date(Date.now() + 7 * 86400000),
    },
  });

  await recordAudit({
    userId: user.id,
    action: 'GOOGLE_LOGIN_SUCCESS',
    resource: 'Auth',
    metadata: { portalKey: portalKey || user.role },
  });

  res.json({
    success: true,
    data: { accessToken, refreshToken: rawRefresh, user: sanitizeUser(user) },
  });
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
