import { prisma } from '../config/database.js';

export async function generateNextPatientMrn(tx = prisma) {
  await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(73601)');
  const rows = await tx.$queryRawUnsafe(
    `SELECT COALESCE(MAX(CAST(NULLIF(SUBSTRING(mrn FROM '([0-9]+)$'), '') AS BIGINT)), 0) AS max_num FROM "Patient"`
  );
  const nextNum = Number(rows?.[0]?.max_num || 0) + 1;
  return `M360-PAT-${String(nextNum).padStart(4, '0')}`;
}

export async function resolveOrLinkPatientForUser(user, client = prisma) {
  if (!user?.id || !user?.hospitalId) return null;

  let patient = await client.patient.findFirst({
    where: {
      hospitalId: user.hospitalId,
      OR: [
        { userId: user.id },
        ...(user.role === 'AUTHORIZED_PATIENT_ATTENDANT'
          ? [{ attendants: { some: { attendantUserId: user.id } } }]
          : []),
      ],
    },
  });
  if (patient) return patient;

  if (user.role !== 'PATIENT') return null;

  // Match an unlinked Patient row created earlier at Reception/Admin using verified email or phone+firstName
  const matchFilters = [];
  if (user.email) {
    matchFilters.push({ email: { equals: user.email.trim().toLowerCase(), mode: 'insensitive' } });
  }
  if (user.phone && user.firstName) {
    matchFilters.push({
      AND: [
        { phone: user.phone.trim() },
        { firstName: { equals: user.firstName.trim(), mode: 'insensitive' } },
      ],
    });
  }

  if (matchFilters.length > 0) {
    const candidate = await client.patient.findFirst({
      where: { hospitalId: user.hospitalId, userId: null, OR: matchFilters },
      orderBy: { createdAt: 'desc' },
    });
    if (candidate) {
      patient = await client.patient.update({
        where: { id: candidate.id },
        data: {
          userId: user.id,
          email: candidate.email || user.email?.trim().toLowerCase() || null,
        },
      });
      return patient;
    }
  }

  return null;
}

export async function ensurePatientRecordForUser(tx, user, extra = {}) {
  const existing = await resolveOrLinkPatientForUser(user, tx);
  if (existing) return existing;

  const targetBranchId =
    user.branchId ||
    extra.branchId ||
    (await tx.branch.findFirst({ where: { hospitalId: user.hospitalId, isMainBranch: true } }))?.id;
  if (!targetBranchId) return null;

  const mrn = await generateNextPatientMrn(tx);
  return tx.patient.create({
    data: {
      hospitalId: user.hospitalId,
      branchId: targetBranchId,
      mrn,
      qrToken: `QR-${mrn}-${Date.now()}`,
      userId: user.id,
      firstName: (extra.firstName || user.firstName || 'Patient').trim(),
      lastName: (extra.lastName || user.lastName || 'User').trim(),
      dateOfBirth: extra.dateOfBirth ? new Date(extra.dateOfBirth) : new Date('1995-01-01'),
      gender: extra.gender || 'PREFER_NOT_TO_SAY',
      bloodGroup: extra.bloodGroup || null,
      phone: (extra.phone || user.phone || '0000000000').trim(),
      email: (extra.email || user.email || '').trim().toLowerCase() || null,
      address: extra.address || null,
      emergencyContact: extra.emergencyContact || null,
      emergencyPhone: extra.emergencyPhone || null,
      consentSigned: true,
    },
  });
}
