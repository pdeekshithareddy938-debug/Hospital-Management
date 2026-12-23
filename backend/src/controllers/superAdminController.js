import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { resolveTenantScope } from '../middleware/roleMiddleware.js';
import { ALL_ROLES, USER_ROLES } from '../config/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { hashPassword } from '../utils/password.js';
import { recordAuditLog } from '../services/auditService.js';

// ============================================================================
// STAFF MANAGEMENT
// ============================================================================

export const listStaff = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const q = (req.query.q || '').trim();
  const role = (req.query.role || '').trim();
  const departmentId = (req.query.departmentId || '').trim();
  const isActiveParam = req.query.isActive;

  const staffUsers = await prisma.user.findMany({
    where: {
      hospitalId,
      role: role ? role : { notIn: ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'] },
      ...(req.user.role === USER_ROLES.BRANCH_ADMIN && branchId ? { branchId } : {}),
      ...(isActiveParam === 'true' ? { isActive: true } : isActiveParam === 'false' ? { isActive: false } : {}),
      ...(departmentId ? { staffProfile: { departmentId } } : {}),
      ...(q
        ? {
            OR: [
              { firstName: { contains: q, mode: 'insensitive' } },
              { lastName: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } },
              { username: { contains: q, mode: 'insensitive' } },
              { staffProfile: { employeeCode: { contains: q, mode: 'insensitive' } } },
            ],
          }
        : {}),
    },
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
      branch: { select: { id: true, name: true, code: true } },
      staffProfile: {
        include: {
          department: { select: { id: true, code: true, name: true } },
          specializationRef: { select: { id: true, code: true, name: true } },
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  res.status(200).json({ success: true, data: { staff: staffUsers } });
});

export const createStaffMember = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const {
    firstName,
    lastName,
    email,
    username,
    phone,
    role,
    password,
    departmentId,
    specializationId,
    specialization,
    designation,
    qualification,
    licenseNumber,
    consultationFee,
    shiftPattern,
    isAvailable,
    baseSalary,
  } = req.body;

  if (!ALL_ROLES.includes(role) || ['PATIENT', 'AUTHORIZED_PATIENT_ATTENDANT'].includes(role)) {
    throw new ApiError(400, 'Invalid hospital staff role selected.');
  }
  if (role === USER_ROLES.SUPER_ADMIN && req.user.role !== USER_ROLES.SUPER_ADMIN) {
    throw new ApiError(403, 'Only Super Administrator can provision another SUPER_ADMIN.');
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedUsername = username ? username.trim().toLowerCase() : null;

  const conflict = await prisma.user.findFirst({
    where: {
      OR: [{ email: normalizedEmail }, ...(normalizedUsername ? [{ username: normalizedUsername }] : [])],
    },
  });
  if (conflict) {
    throw new ApiError(409, 'Email or username is already registered.');
  }

  const targetBranchId = req.body.branchId || branchId || null;
  const passwordHash = await hashPassword(password);
  const employeeCode = `${role.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-6)}`;

  const created = await prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        hospitalId,
        branchId: targetBranchId,
        email: normalizedEmail,
        username: normalizedUsername,
        passwordHash,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone || null,
        role,
        isActive: true,
      },
    });

    const staffProfile = await tx.staffProfile.create({
      data: {
        userId: user.id,
        departmentId: departmentId || null,
        specializationId: specializationId || null,
        employeeCode,
        designation: designation.trim(),
        specialization: specialization || null,
        qualification: qualification || null,
        licenseNumber: licenseNumber || null,
        consultationFee: consultationFee ?? null,
        shiftPattern: shiftPattern || 'DAY',
        isAvailable: isAvailable !== undefined ? Boolean(isAvailable) : true,
        baseSalary: baseSalary ?? 0,
      },
      include: {
        department: { select: { id: true, code: true, name: true } },
        specializationRef: { select: { id: true, code: true, name: true } },
      },
    });

    return { user, staffProfile };
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'STAFF_CREATED',
    resource: 'StaffProfile',
    resourceId: created.staffProfile.id,
    req,
    metadata: { role, employeeCode },
  });

  res.status(201).json({
    success: true,
    message: 'Hospital staff member added cleanly.',
    data: { staff: { ...created.user, passwordHash: undefined, staffProfile: created.staffProfile } },
  });
});

export const updateStaffMember = asyncHandler(async (req, res) => {
  const existing = await prisma.user.findUnique({
    where: { id: req.params.id },
    include: { staffProfile: true },
  });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Staff member not found.');
  }
  if (req.body.role && req.body.role === USER_ROLES.SUPER_ADMIN && req.user.role !== USER_ROLES.SUPER_ADMIN) {
    throw new ApiError(403, 'Only Super Administrator can assign SUPER_ADMIN role.');
  }
  if (existing.id === req.user.id && req.body.role && req.body.role !== existing.role) {
    throw new ApiError(400, 'You cannot alter your own active role.');
  }

  const updated = await prisma.$transaction(async (tx) => {
    const user = await tx.user.update({
      where: { id: existing.id },
      data: {
        firstName: req.body.firstName?.trim() ?? existing.firstName,
        lastName: req.body.lastName?.trim() ?? existing.lastName,
        phone: req.body.phone !== undefined ? req.body.phone : existing.phone,
        role: req.body.role ?? existing.role,
        branchId: req.body.branchId !== undefined ? req.body.branchId : existing.branchId,
      },
    });

    const profileData = {
      departmentId: req.body.departmentId !== undefined ? req.body.departmentId || null : existing.staffProfile?.departmentId || null,
      specializationId: req.body.specializationId !== undefined ? req.body.specializationId || null : existing.staffProfile?.specializationId || null,
      designation: req.body.designation?.trim() ?? existing.staffProfile?.designation ?? existing.role,
      specialization: req.body.specialization !== undefined ? req.body.specialization : existing.staffProfile?.specialization || null,
      qualification: req.body.qualification !== undefined ? req.body.qualification : existing.staffProfile?.qualification || null,
      licenseNumber: req.body.licenseNumber !== undefined ? req.body.licenseNumber : existing.staffProfile?.licenseNumber || null,
      consultationFee: req.body.consultationFee !== undefined ? req.body.consultationFee : existing.staffProfile?.consultationFee ?? null,
      shiftPattern: req.body.shiftPattern ?? existing.staffProfile?.shiftPattern ?? 'DAY',
      isAvailable: req.body.isAvailable !== undefined ? Boolean(req.body.isAvailable) : existing.staffProfile?.isAvailable ?? true,
      baseSalary: req.body.baseSalary !== undefined ? req.body.baseSalary : existing.staffProfile?.baseSalary ?? 0,
    };

    const staffProfile = existing.staffProfile
      ? await tx.staffProfile.update({
          where: { userId: existing.id },
          data: profileData,
          include: { department: true, specializationRef: true },
        })
      : await tx.staffProfile.create({
          data: {
            ...profileData,
            userId: existing.id,
            employeeCode: `${user.role.slice(0, 3).toUpperCase()}-${String(Date.now()).slice(-6)}`,
          },
          include: { department: true, specializationRef: true },
        });

    return { user, staffProfile };
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'STAFF_UPDATED',
    resource: 'StaffProfile',
    resourceId: updated.staffProfile.id,
    req,
    metadata: { role: updated.user.role, isAvailable: updated.staffProfile.isAvailable },
  });

  res.status(200).json({
    success: true,
    message: 'Staff profile updated.',
    data: { staff: { ...updated.user, passwordHash: undefined, staffProfile: updated.staffProfile } },
  });
});

export const getStaffActivity = asyncHandler(async (req, res) => {
  const user = await prisma.user.findUnique({ where: { id: req.params.id } });
  if (!user || user.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Staff member not found.');
  }
  const logs = await prisma.auditLog.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: 40,
  });
  res.status(200).json({ success: true, data: { logs } });
});

// ============================================================================
// DEPARTMENT & SPECIALIZATION MANAGEMENT
// ============================================================================

export const listDepartmentsFull = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const [departments, specializations] = await Promise.all([
    prisma.department.findMany({
      where: { hospitalId },
      include: {
        _count: { select: { staff: true, appointments: true, wards: true, specializations: true } },
        specializations: true,
        staff: {
          include: {
            user: { select: { id: true, firstName: true, lastName: true, role: true, isActive: true } },
          },
        },
      },
      orderBy: { name: 'asc' },
    }),
    prisma.specialization.findMany({ orderBy: { name: 'asc' } }),
  ]);

  res.status(200).json({ success: true, data: { departments, specializations } });
});

export const updateDepartment = asyncHandler(async (req, res) => {
  const existing = await prisma.department.findUnique({ where: { id: req.params.id } });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Department not found.');
  }
  const department = await prisma.department.update({
    where: { id: existing.id },
    data: {
      name: req.body.name?.trim() ?? existing.name,
      category: req.body.category?.trim() ?? existing.category,
      floor: req.body.floor !== undefined ? req.body.floor : existing.floor,
      description: req.body.description !== undefined ? req.body.description : existing.description,
      isActive: req.body.isActive !== undefined ? Boolean(req.body.isActive) : existing.isActive,
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'DEPARTMENT_UPDATED', resource: 'Department', resourceId: department.id, req });
  res.status(200).json({ success: true, message: 'Department updated.', data: { department } });
});

export const deleteDepartmentSafe = asyncHandler(async (req, res) => {
  const existing = await prisma.department.findUnique({
    where: { id: req.params.id },
    include: { _count: { select: { staff: true, appointments: true, wards: true } } },
  });
  if (!existing || existing.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Department not found.');
  }

  const reassignId = req.query.reassignDepartmentId || req.body?.reassignDepartmentId || null;
  const { staff, appointments, wards } = existing._count;
  const hasDependencies = staff + appointments + wards > 0;

  if (hasDependencies && !reassignId) {
    throw new ApiError(
      409,
      `Cannot delete ${existing.name}: it has ${staff} staff, ${appointments} appointments, and ${wards} wards. Reassign dependent records first or deactivate the department.`
    );
  }

  if (reassignId) {
    const target = await prisma.department.findUnique({ where: { id: reassignId } });
    if (!target || target.hospitalId !== req.user.hospitalId || target.id === existing.id) {
      throw new ApiError(400, 'Invalid target department for reassignment.');
    }
  }

  await prisma.$transaction(async (tx) => {
    if (reassignId) {
      await tx.staffProfile.updateMany({ where: { departmentId: existing.id }, data: { departmentId: reassignId } });
      await tx.appointment.updateMany({ where: { departmentId: existing.id }, data: { departmentId: reassignId } });
      await tx.ward.updateMany({ where: { departmentId: existing.id }, data: { departmentId: reassignId } });
      await tx.specialization.updateMany({ where: { departmentId: existing.id }, data: { departmentId: reassignId } });
    }
    await tx.department.delete({ where: { id: existing.id } });
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'DEPARTMENT_DELETED',
    resource: 'Department',
    resourceId: existing.id,
    req,
    metadata: { code: existing.code, reassignId },
  });

  res.status(200).json({ success: true, message: 'Department safely removed.' });
});

export const createSpecialization = asyncHandler(async (req, res) => {
  const specialization = await prisma.specialization.create({
    data: {
      code: req.body.code.trim().toUpperCase(),
      name: req.body.name.trim(),
      departmentId: req.body.departmentId || null,
      description: req.body.description || null,
    },
  });
  res.status(201).json({ success: true, message: 'Specialization added.', data: { specialization } });
});

// ============================================================================
// WARD, ROOM & BED INFRASTRUCTURE MANAGEMENT
// ============================================================================

export const createWard = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const targetBranchId = branchId || (await prisma.branch.findFirst({ where: { hospitalId, isMainBranch: true } }))?.id;
  const ward = await prisma.ward.create({
    data: {
      branchId: targetBranchId,
      departmentId: req.body.departmentId || null,
      code: req.body.code.trim().toUpperCase(),
      name: req.body.name.trim(),
      wardType: req.body.wardType,
      floor: req.body.floor.trim(),
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'WARD_CREATED', resource: 'Ward', resourceId: ward.id, req });
  res.status(201).json({ success: true, message: 'Ward created.', data: { ward } });
});

export const createRoom = asyncHandler(async (req, res) => {
  const ward = await prisma.ward.findUnique({ where: { id: req.body.wardId }, include: { branch: true } });
  if (!ward || ward.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Ward not found.');
  }
  const room = await prisma.room.create({
    data: {
      wardId: ward.id,
      roomNumber: req.body.roomNumber.trim(),
      roomType: req.body.roomType,
      floor: req.body.floor || ward.floor,
    },
  });
  res.status(201).json({ success: true, message: 'Room added to ward.', data: { room } });
});

export const createBed = asyncHandler(async (req, res) => {
  const ward = await prisma.ward.findUnique({ where: { id: req.body.wardId }, include: { branch: true } });
  if (!ward || ward.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Ward not found.');
  }
  const bed = await prisma.bed.create({
    data: {
      wardId: ward.id,
      roomId: req.body.roomId || null,
      bedNumber: req.body.bedNumber.trim(),
      bedType: req.body.bedType,
      dailyRate: req.body.dailyRate,
      status: req.body.status || 'AVAILABLE',
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'BED_CREATED', resource: 'Bed', resourceId: bed.id, req });
  res.status(201).json({ success: true, message: 'Bed created.', data: { bed } });
});

export const updateBedDetails = asyncHandler(async (req, res) => {
  const existing = await prisma.bed.findUnique({
    where: { id: req.params.id },
    include: { ward: { include: { branch: true } } },
  });
  if (!existing || existing.ward.branch.hospitalId !== req.user.hospitalId) {
    throw new ApiError(404, 'Bed not found.');
  }
  const bed = await prisma.bed.update({
    where: { id: existing.id },
    data: {
      bedNumber: req.body.bedNumber?.trim() ?? existing.bedNumber,
      bedType: req.body.bedType ?? existing.bedType,
      dailyRate: req.body.dailyRate !== undefined ? req.body.dailyRate : existing.dailyRate,
      status: req.body.status ?? existing.status,
      roomId: req.body.roomId !== undefined ? req.body.roomId || null : existing.roomId,
    },
  });
  await recordAuditLog({ userId: req.user.id, action: 'BED_UPDATED', resource: 'Bed', resourceId: bed.id, req });
  res.status(200).json({ success: true, message: 'Bed details updated.', data: { bed } });
});

export const listBedAllocations = asyncHandler(async (req, res) => {
  const allocations = await prisma.bedAllocation.findMany({
    where: { admission: { branch: { hospitalId: req.user.hospitalId } } },
    include: {
      bed: { include: { ward: { select: { name: true, code: true } } } },
      admission: {
        include: {
          patient: { select: { mrn: true, firstName: true, lastName: true } },
        },
      },
    },
    orderBy: { allocatedAt: 'desc' },
    take: 60,
  });
  res.status(200).json({ success: true, data: { allocations } });
});

// ============================================================================
// NOTIFICATIONS & HOSPITAL SETTINGS
// ============================================================================

export const listAllNotifications = asyncHandler(async (_req, res) => {
  const notifications = await prisma.notification.findMany({
    orderBy: { createdAt: 'desc' },
    take: 60,
  });
  res.status(200).json({ success: true, data: { notifications } });
});

export const createNotificationBroadcast = asyncHandler(async (req, res) => {
  const targetRole = req.body.role && req.body.role !== 'ALL' ? req.body.role : null;
  const notification = await prisma.notification.create({
    data: {
      role: targetRole,
      title: req.body.title.trim(),
      message: req.body.message.trim(),
      severity: req.body.category || 'ANNOUNCEMENT',
    },
  });
  await recordAuditLog({
    userId: req.user.id,
    action: 'NOTIFICATION_BROADCAST',
    resource: 'Notification',
    resourceId: notification.id,
    req,
    metadata: { targetRole: targetRole || 'ALL' },
  });
  res.status(201).json({ success: true, message: 'Announcement dispatched.', data: { notification } });
});

export const getHospitalSettings = asyncHandler(async (req, res) => {
  const { hospitalId, branchId } = resolveTenantScope(req);
  const [hospital, settingsRows, workingHours] = await Promise.all([
    prisma.hospital.findUnique({ where: { id: hospitalId } }),
    prisma.hospitalSetting.findMany({ where: { hospitalId } }),
    prisma.workingHour.findMany({ where: { branch: { hospitalId } }, orderBy: { dayOfWeek: 'asc' } }),
  ]);
  const settings = Object.fromEntries(settingsRows.map((s) => [s.settingKey, s.settingValue]));
  res.status(200).json({ success: true, data: { hospital, settings, workingHours, branchId } });
});

export const updateHospitalSettings = asyncHandler(async (req, res) => {
  const { hospitalId } = resolveTenantScope(req);
  const { hospital, settings = {} } = req.body;

  const updated = await prisma.$transaction(async (tx) => {
    const h = await tx.hospital.update({
      where: { id: hospitalId },
      data: {
        name: hospital.name.trim(),
        tagline: hospital.tagline || null,
        registrationNo: hospital.registrationNo || null,
        abdmFacilityId: hospital.abdmFacilityId || null,
        phone: hospital.phone.trim(),
        emergencyPhone: hospital.emergencyPhone.trim(),
        email: hospital.email.trim(),
        website: hospital.website || null,
        address: hospital.address.trim(),
        primaryColor: hospital.primaryColor || '#183B56',
        accentColor: hospital.accentColor || '#2563EB',
      },
    });

    for (const [settingKey, settingValue] of Object.entries(settings)) {
      await tx.hospitalSetting.upsert({
        where: { hospitalId_settingKey: { hospitalId, settingKey } },
        update: { settingValue: String(settingValue), updatedBy: req.user.email },
        create: { hospitalId, settingKey, settingValue: String(settingValue), category: 'SYSTEM', updatedBy: req.user.email },
      });
    }

    return h;
  });

  await recordAuditLog({
    userId: req.user.id,
    action: 'HOSPITAL_SETTINGS_UPDATED',
    resource: 'Hospital',
    resourceId: hospitalId,
    req,
  });

  res.status(200).json({ success: true, message: 'Hospital settings saved to PostgreSQL.', data: { hospital: updated } });
});
