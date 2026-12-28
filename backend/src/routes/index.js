import { Router } from 'express';
import { z } from 'zod';
import { PORTALS } from '../../../shared/portals.js';
import { prisma } from '../config/database.js';
import { getIntegrationStatus } from '../config/env.js';
import { authenticate, authorizeRoles, validateBody } from '../middleware/auth.js';
import { getPublicOverview, login, registerPatient, googleSignIn, forgotPassword, resetPassword, getMe, updateProfile, logout, refreshSession, listNotifications, markNotificationRead } from '../controllers/authController.js';
import { getPortalDashboard } from '../controllers/portalDashboardController.js';
import {
  listPatients,
  createPatient,
  getPatientChart,
  listDoctorsWithSlots,
  listAppointments,
  createAppointment,
  updateAppointmentAction,
  createConsultationAndPrescription,
  recordNursingEntry,
  listWardsAndBeds,
  updateBedStatus,
  listAdmissions,
  createAdmission,
  transferAdmissionBed,
  completeDischarge,
  listEmergencies,
  createEmergency,
  updateEmergency,
} from '../controllers/clinicalController.js';
import {
  listLabCatalog,
  createLabOrder,
  listLabOrders,
  progressLabOrder,
  listRadiologyOrders,
  createRadiologyOrder,
  progressRadiologyOrder,
  listPharmacyCatalogAndRx,
  createMedicine,
  dispensePrescription,
} from '../controllers/diagnosticsPharmacyController.js';
import {
  listInvoices,
  createInvoice,
  recordPayment,
  createRazorpayOrderForInvoice,
  verifyRazorpayPaymentForInvoice,
  handleRazorpayWebhook,
  createRefund,
  listInsuranceData,
  createInsuranceClaim,
  updateInsuranceClaim,
  listOperationTheatres,
  scheduleSurgery,
  updateSurgeryStatus,
  listInventoryAndProcurement,
  createInventoryItem,
  createPurchaseOrderAndReceive,
} from '../controllers/financeOperationsController.js';
import { listGovernanceData, createDepartment, createStaffUser, listHrRecords, createHrEntry, submitFeedback } from '../controllers/governanceHrController.js';

const router = Router();
const ALL_STAFF = PORTALS.map((p) => p.role).filter((r) => r !== 'PATIENT');

// Public & Auth
router.get('/health', async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({
    success: true,
    service: 'MICRO360 Smart Hospital API v2',
    databaseConnected: true,
    integrations: getIntegrationStatus(),
    timestamp: new Date().toISOString(),
  });
});
router.get('/public/overview', getPublicOverview);
router.post('/billing/razorpay/webhook', handleRazorpayWebhook);

router.post('/auth/login', validateBody(z.object({ identifier: z.string().min(2), password: z.string().min(6), portalKey: z.string().optional() })), login);
router.post('/auth/google', validateBody(z.object({ idToken: z.string().min(20), portalKey: z.string().optional() })), googleSignIn);
router.post('/auth/register-patient', validateBody(z.object({
  firstName: z.string().min(2),
  lastName: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(6),
  password: z.string().min(8),
  dateOfBirth: z.string().optional(),
  gender: z.string().optional(),
  bloodGroup: z.string().optional(),
  address: z.string().optional(),
  emergencyContact: z.string().optional(),
  emergencyPhone: z.string().optional(),
})), registerPatient);
router.post('/auth/refresh', refreshSession);
router.post('/auth/forgot-password', validateBody(z.object({ identifier: z.string().min(2), portalKey: z.string().optional() })), forgotPassword);
router.post('/auth/reset-password', validateBody(z.object({ identifier: z.string().min(2), code: z.string().min(4), newPassword: z.string().min(8), portalKey: z.string().optional() })), resetPassword);

router.use(authenticate);
router.get('/auth/me', getMe);
router.patch('/auth/profile', updateProfile);
router.post('/auth/logout', logout);
router.get('/notifications', listNotifications);
router.patch('/notifications/:id/read', markNotificationRead);
router.post('/feedback', submitFeedback);

// Unified Portal Dashboards
router.get('/portals/:portalKey/dashboard', getPortalDashboard);

// Patients & Doctors & Appointments
router.get('/patients', authorizeRoles(...ALL_STAFF, 'PATIENT'), listPatients);
router.post('/patients', authorizeRoles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'OPD_COORDINATOR', 'DOCTOR', 'NURSE', 'EMERGENCY_COORDINATOR'), createPatient);
router.get('/patients/:id', authorizeRoles(...ALL_STAFF, 'PATIENT'), getPatientChart);
router.get('/doctors', listDoctorsWithSlots);
router.get('/appointments', authorizeRoles(...ALL_STAFF, 'PATIENT'), listAppointments);
router.post('/appointments', authorizeRoles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'OPD_COORDINATOR', 'DOCTOR', 'PATIENT'), createAppointment);
router.patch('/appointments/:id', authorizeRoles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'OPD_COORDINATOR', 'DOCTOR', 'PATIENT'), updateAppointmentAction);

// Clinical Consultation, Nursing & Admissions
router.post('/clinical/consultations', authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR'), createConsultationAndPrescription);
router.post('/clinical/nursing', authorizeRoles('HOSPITAL_ADMIN', 'NURSE', 'DOCTOR', 'IPD_COORDINATOR'), recordNursingEntry);

router.get('/wards-beds', authorizeRoles(...ALL_STAFF), listWardsAndBeds);
router.patch('/beds/:id/status', authorizeRoles('HOSPITAL_ADMIN', 'BED_MANAGER', 'RECEPTIONIST', 'NURSE', 'IPD_COORDINATOR'), updateBedStatus);

router.get('/admissions', authorizeRoles(...ALL_STAFF), listAdmissions);
router.post('/admissions', authorizeRoles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'IPD_COORDINATOR', 'DOCTOR', 'BED_MANAGER'), createAdmission);
router.post('/admissions/:id/transfer', authorizeRoles('HOSPITAL_ADMIN', 'IPD_COORDINATOR', 'BED_MANAGER', 'DOCTOR', 'NURSE'), transferAdmissionBed);
router.post('/admissions/:id/discharge', authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR'), completeDischarge);

router.get('/emergencies', authorizeRoles(...ALL_STAFF), listEmergencies);
router.post('/emergencies', authorizeRoles('HOSPITAL_ADMIN', 'RECEPTIONIST', 'DOCTOR', 'NURSE', 'EMERGENCY_COORDINATOR'), createEmergency);
router.patch('/emergencies/:id', authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR', 'NURSE', 'EMERGENCY_COORDINATOR'), updateEmergency);

// Lab, Radiology & Pharmacy
router.get('/lab/catalog', listLabCatalog);
router.get('/lab/orders', authorizeRoles(...ALL_STAFF, 'PATIENT'), listLabOrders);
router.post('/lab/orders', authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR', 'LAB_TECHNICIAN', 'EMERGENCY_COORDINATOR'), createLabOrder);
router.patch('/lab/orders/:id', authorizeRoles('HOSPITAL_ADMIN', 'LAB_TECHNICIAN', 'DOCTOR'), progressLabOrder);

router.get('/radiology/orders', authorizeRoles(...ALL_STAFF, 'PATIENT'), listRadiologyOrders);
router.post('/radiology/orders', authorizeRoles('HOSPITAL_ADMIN', 'DOCTOR', 'RADIOLOGIST', 'EMERGENCY_COORDINATOR'), createRadiologyOrder);
router.patch('/radiology/orders/:id', authorizeRoles('HOSPITAL_ADMIN', 'RADIOLOGIST'), progressRadiologyOrder);

router.get('/pharmacy', authorizeRoles(...ALL_STAFF, 'PATIENT'), listPharmacyCatalogAndRx);
router.post('/pharmacy/medicines', authorizeRoles('HOSPITAL_ADMIN', 'PHARMACIST', 'INVENTORY_MANAGER'), createMedicine);
router.post('/pharmacy/dispense', authorizeRoles('HOSPITAL_ADMIN', 'PHARMACIST'), dispensePrescription);

// Billing, Insurance, OT, Inventory, HR & Governance
router.get('/billing/invoices', authorizeRoles(...ALL_STAFF, 'PATIENT'), listInvoices);
router.post('/billing/invoices', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER', 'RECEPTIONIST'), createInvoice);
router.post('/billing/payments', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER', 'RECEPTIONIST', 'PATIENT'), recordPayment);
router.post('/billing/razorpay/order', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER', 'RECEPTIONIST', 'PATIENT'), validateBody(z.object({ invoiceId: z.string().uuid(), amount: z.number().positive().optional() })), createRazorpayOrderForInvoice);
router.post('/billing/razorpay/verify', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER', 'RECEPTIONIST', 'PATIENT'), validateBody(z.object({ invoiceId: z.string().uuid(), amountInr: z.number().positive().optional(), razorpayOrderId: z.string().min(6), razorpayPaymentId: z.string().min(6), razorpaySignature: z.string().min(10) })), verifyRazorpayPaymentForInvoice);
router.post('/billing/refunds', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER'), createRefund);

router.get('/integrations/status', authorizeRoles('HOSPITAL_ADMIN', 'BILLING_OFFICER'), async (_req, res) => {
  const emailLogs = await prisma.emailNotificationLog.findMany({ orderBy: { createdAt: 'desc' }, take: 20 });
  res.json({ success: true, data: { integrations: getIntegrationStatus(), recentEmailLogs: emailLogs } });
});

router.get('/insurance', authorizeRoles('HOSPITAL_ADMIN', 'INSURANCE_COORDINATOR', 'BILLING_OFFICER', 'ANALYTICS_OFFICER'), listInsuranceData);
router.post('/insurance/claims', authorizeRoles('HOSPITAL_ADMIN', 'INSURANCE_COORDINATOR', 'BILLING_OFFICER'), createInsuranceClaim);
router.patch('/insurance/claims/:id', authorizeRoles('HOSPITAL_ADMIN', 'INSURANCE_COORDINATOR', 'BILLING_OFFICER'), updateInsuranceClaim);

router.get('/ot', authorizeRoles(...ALL_STAFF), listOperationTheatres);
router.post('/ot/surgeries', authorizeRoles('HOSPITAL_ADMIN', 'OT_MANAGER', 'DOCTOR'), scheduleSurgery);
router.patch('/ot/surgeries/:id', authorizeRoles('HOSPITAL_ADMIN', 'OT_MANAGER', 'DOCTOR', 'NURSE'), updateSurgeryStatus);

router.get('/inventory', authorizeRoles(...ALL_STAFF), listInventoryAndProcurement);
router.post('/inventory/items', authorizeRoles('HOSPITAL_ADMIN', 'INVENTORY_MANAGER', 'PHARMACIST'), createInventoryItem);
router.post('/inventory/purchase-orders', authorizeRoles('HOSPITAL_ADMIN', 'INVENTORY_MANAGER', 'PHARMACIST'), createPurchaseOrderAndReceive);

router.get('/governance', authorizeRoles('HOSPITAL_ADMIN', 'ANALYTICS_OFFICER'), listGovernanceData);
router.post('/governance/departments', authorizeRoles('HOSPITAL_ADMIN'), createDepartment);
router.post('/governance/users', authorizeRoles('HOSPITAL_ADMIN'), createStaffUser);

router.get('/hr', authorizeRoles('HOSPITAL_ADMIN', 'HR_MANAGER', 'ANALYTICS_OFFICER'), listHrRecords);
router.post('/hr/entries', authorizeRoles('HOSPITAL_ADMIN', 'HR_MANAGER'), createHrEntry);

export default router;
