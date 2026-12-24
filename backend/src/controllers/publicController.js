import { prisma } from '../config/database.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { emitHospitalEvent } from '../config/socket.js';
import { ApiError } from '../utils/ApiError.js';
import { generateNextPatientMrn } from '../utils/patientAccount.js';

export const getPublicHomeData = asyncHandler(async (_req, res) => {
  const [hospital, branches, departments, doctors, notices, healthPackages, feedbacks, patientCount, availableBeds] =
    await Promise.all([
      prisma.hospital.findFirst({ where: { isActive: true } }),
      prisma.branch.findMany({ where: { isActive: true }, orderBy: { isMainBranch: 'desc' } }),
      prisma.department.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
      prisma.staffProfile.findMany({
        where: { user: { role: 'DOCTOR', isActive: true } },
        include: {
          user: { select: { firstName: true, lastName: true } },
          department: { select: { name: true, code: true } },
        },
        take: 6,
      }),
      prisma.publicNotice.findMany({ where: { isLive: true }, orderBy: { publishedAt: 'desc' }, take: 5 }),
      prisma.healthPackage.findMany({ take: 6 }),
      prisma.patientFeedback.findMany({ where: { isPublic: true }, orderBy: { submittedAt: 'desc' }, take: 4 }),
      prisma.patient.count(),
      prisma.bed.count({ where: { status: 'AVAILABLE' } }),
    ]);

  res.status(200).json({
    success: true,
    data: {
      hospital,
      branches,
      departments,
      doctors: doctors.map((d) => ({
        id: d.id,
        name: `Dr. ${d.user.firstName} ${d.user.lastName}`,
        designation: d.designation,
        specialization: d.specialization,
        qualification: d.qualification,
        department: d.department?.name || 'General Medicine',
        departmentId: d.departmentId,
        consultationFee: Number(d.consultationFee || 800),
      })),
      notices,
      healthPackages,
      feedbacks,
      liveStats: {
        sampleNotice: 'Counts reflect live development database records (synthetic sample patients).',
        registeredPatients: patientCount,
        availableBeds,
        activeDepartments: departments.length,
        branchesCount: branches.length,
      },
    },
  });
});

export const bookPublicAppointment = asyncHandler(async (req, res) => {
  const { firstName, lastName, phone, email, branchId, departmentId, doctorId, scheduledAt, reason } = req.body;

  const hospital = await prisma.hospital.findFirst({ where: { isActive: true } });
  if (!hospital) throw new ApiError(500, 'Hospital configuration missing.');

  const targetBranch =
    branchId || (await prisma.branch.findFirst({ where: { hospitalId: hospital.id, isMainBranch: true } }))?.id;

  const result = await prisma.$transaction(async (tx) => {
    let patient = await tx.patient.findFirst({
      where: { hospitalId: hospital.id, phone: phone.trim() },
    });

    if (!patient) {
      const mrn = await generateNextPatientMrn(tx);
      patient = await tx.patient.create({
        data: {
          hospitalId: hospital.id,
          branchId: targetBranch,
          mrn,
          qrToken: `QR-${mrn}-${Date.now()}`,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          dateOfBirth: new Date('1992-01-01'),
          gender: 'PREFER_NOT_TO_SAY',
          phone: phone.trim(),
          email: email || null,
          consentSigned: true,
        },
      });
    }

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayCount = await tx.appointment.count({ where: { createdAt: { gte: todayStart } } });
    const tokenNumber = todayCount + 101;
    const appointmentNo = `APT-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;

    const appointment = await tx.appointment.create({
      data: {
        branchId: targetBranch,
        appointmentNo,
        tokenNumber,
        patientId: patient.id,
        doctorId,
        departmentId,
        scheduledAt: new Date(scheduledAt),
        bookingSource: 'ONLINE',
        status: 'SCHEDULED',
        reason: reason || 'Online OPD Booking',
      },
      include: {
        department: { select: { name: true } },
        doctor: { include: { user: { select: { firstName: true, lastName: true } } } },
      },
    });

    return { patient, appointment };
  });

  emitHospitalEvent({
    hospitalId: hospital.id,
    branchId: targetBranch,
    roles: ['SUPER_ADMIN', 'HOSPITAL_ADMIN', 'RECEPTIONIST', 'DOCTOR'],
    event: 'appointment:created',
    payload: {
      appointmentNo: result.appointment.appointmentNo,
      tokenNumber: result.appointment.tokenNumber,
      patientName: `${result.patient.firstName} ${result.patient.lastName}`,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Appointment booked successfully.',
    data: {
      appointmentNo: result.appointment.appointmentNo,
      tokenNumber: result.appointment.tokenNumber,
      mrn: result.patient.mrn,
      scheduledAt: result.appointment.scheduledAt,
      department: result.appointment.department.name,
      doctor: `Dr. ${result.appointment.doctor.user.firstName} ${result.appointment.doctor.user.lastName}`,
    },
  });
});

export const submitPublicFeedback = asyncHandler(async (req, res) => {
  const feedback = await prisma.patientFeedback.create({
    data: {
      authorName: req.body.authorName.trim(),
      department: req.body.department.trim(),
      rating: Number(req.body.rating),
      comment: req.body.comment.trim(),
      isPublic: true,
    },
  });

  res.status(201).json({
    success: true,
    message: 'Thank you for submitting your feedback.',
    data: { feedback },
  });
});
