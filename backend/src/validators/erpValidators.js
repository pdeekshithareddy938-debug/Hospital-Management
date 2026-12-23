import { z } from 'zod';
import { ALL_ROLES } from '../config/roles.js';

export const createBranchSchema = z.object({
  code: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2),
  city: z.string().trim().min(2),
  state: z.string().trim().min(2),
  address: z.string().trim().min(4),
  phone: z.string().trim().min(6),
  isMainBranch: z.boolean().optional(),
});

export const createDepartmentSchema = z.object({
  code: z.string().trim().min(2).max(16),
  name: z.string().trim().min(2),
  category: z.enum(['CLINICAL', 'DIAGNOSTIC', 'SUPPORT', 'ADMIN']).optional(),
  floor: z.string().optional(),
  description: z.string().optional(),
});

export const updateRolePermissionsSchema = z.object({
  role: z.enum(ALL_ROLES),
  permissions: z.array(z.string().trim().min(1)).min(1),
});

export const adminCreateUserSchema = z.object({
  email: z.string().trim().email('Valid email is required.'),
  username: z.string().trim().min(3).max(40).optional().nullable(),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  phone: z.string().optional().nullable(),
  role: z.enum(ALL_ROLES),
  branchId: z.string().uuid().optional().nullable(),
});

export const adminUpdateUserSchema = z.object({
  firstName: z.string().trim().min(2).optional(),
  lastName: z.string().trim().min(2).optional(),
  phone: z.string().optional().nullable(),
  username: z.string().trim().min(3).max(40).optional().nullable(),
  role: z.enum(ALL_ROLES).optional(),
  branchId: z.string().uuid().optional().nullable(),
});

export const adminUpdateUserStatusSchema = z.object({
  isActive: z.boolean(),
});

export const adminResetUserPasswordSchema = z.object({
  newPassword: z.string().min(8, 'New password must be at least 8 characters.'),
});

export const createPatientSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.'),
  lastName: z.string().trim().min(1, 'Last name is required.'),
  dateOfBirth: z.string().min(4, 'Date of birth is required.'),
  gender: z.enum(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY']),
  bloodGroup: z.string().optional().nullable(),
  phone: z.string().trim().min(6, 'Phone number is required.'),
  email: z.string().email().optional().nullable().or(z.literal('')),
  address: z.string().optional().nullable(),
  emergencyContact: z.string().optional().nullable(),
  emergencyPhone: z.string().optional().nullable(),
  allergies: z.string().optional().nullable(),
  existingDiseases: z.string().optional().nullable(),
  medicalHistory: z.string().optional().nullable(),
  consentSigned: z.boolean().optional(),
  allowDuplicate: z.boolean().optional(),
});

export const updatePatientSchema = createPatientSchema.partial();

export const createAppointmentSchema = z.object({
  patientId: z.string().uuid(),
  doctorId: z.string().uuid(),
  departmentId: z.string().uuid(),
  scheduledAt: z.string().min(4),
  bookingSource: z.enum(['ONLINE', 'WALK_IN', 'PORTAL']).optional(),
  reason: z.string().optional().nullable(),
});

export const updateAppointmentStatusSchema = z.object({
  status: z.enum(['SCHEDULED', 'CONFIRMED', 'CHECKED_IN', 'IN_CONSULTATION', 'COMPLETED', 'CANCELLED', 'NO_SHOW']),
});

export const rescheduleAppointmentSchema = z.object({
  scheduledAt: z.string().min(4),
  doctorId: z.string().uuid().optional(),
  departmentId: z.string().uuid().optional(),
  reason: z.string().optional().nullable(),
});

export const walkInSchema = z.object({
  patientId: z.string().uuid().optional().nullable(),
  patient: createPatientSchema.optional(),
  doctorId: z.string().uuid(),
  departmentId: z.string().uuid(),
  reason: z.string().optional().nullable(),
});

export const queueActionSchema = z.object({
  action: z.enum(['CALL_NEXT', 'RECALL', 'SKIP', 'COMPLETE']),
  doctorId: z.string().uuid().optional().nullable(),
  appointmentId: z.string().uuid().optional().nullable(),
});

export const createOpdVisitSchema = z.object({
  appointmentId: z.string().uuid().optional().nullable(),
  patientId: z.string().uuid(),
  doctorId: z.string().uuid(),
  vitalsJson: z.record(z.any()).optional().nullable(),
  symptoms: z.string().optional().nullable(),
  diagnosis: z.string().optional().nullable(),
  treatmentPlan: z.string().optional().nullable(),
  followUpDate: z.string().optional().nullable(),
});

export const updateBedStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'MAINTENANCE']),
});

export const createAdmissionSchema = z.object({
  patientId: z.string().uuid(),
  attendingDoctorId: z.string().uuid(),
  bedId: z.string().uuid(),
  admissionDiagnosis: z.string().optional().nullable(),
});

export const transferAdmissionSchema = z.object({
  newBedId: z.string().uuid(),
  reason: z.string().optional().nullable(),
});

export const dischargeSchema = z.object({
  doctorCleared: z.boolean().optional(),
  nursingCleared: z.boolean().optional(),
  pharmacyCleared: z.boolean().optional(),
  billingCleared: z.boolean().optional(),
  insuranceCleared: z.boolean().optional(),
  dischargeSummary: z.string().optional(),
});

export const createEmergencySchema = z.object({
  patientId: z.string().uuid().optional().nullable(),
  walkInName: z.string().optional().nullable(),
  triageLevel: z.enum(['RESUSCITATION', 'EMERGENT', 'URGENT', 'LESS_URGENT', 'NON_URGENT']),
  chiefComplaint: z.string().trim().min(2),
  assignedDoctor: z.string().optional().nullable(),
  bedCode: z.string().optional().nullable(),
});

export const createLabOrderSchema = z.object({
  patientId: z.string().uuid(),
  testCode: z.string().trim().min(1),
  testName: z.string().optional(),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
});

export const updateLabOrderSchema = z.object({
  status: z.enum(['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'VERIFIED', 'APPROVED', 'CANCELLED']),
  resultValue: z.string().optional().nullable(),
  isCritical: z.boolean().optional(),
  technicianName: z.string().optional(),
});

export const createRadiologyOrderSchema = z.object({
  patientId: z.string().uuid(),
  modality: z.enum(['XRAY', 'CT', 'MRI', 'ULTRASOUND']),
  studyName: z.string().trim().min(2),
});

export const updateRadiologyOrderSchema = z.object({
  status: z.enum(['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'VERIFIED', 'APPROVED', 'CANCELLED']),
  findings: z.string().optional().nullable(),
});

export const addMedicineSchema = z.object({
  sku: z.string().trim().min(2),
  genericName: z.string().trim().min(2),
  brandName: z.string().trim().min(2),
  category: z.string().optional(),
  dosageForm: z.string().optional(),
  strength: z.string().optional(),
  unitPrice: z.coerce.number().positive(),
  reorderLevel: z.coerce.number().int().nonnegative().optional(),
  batchNumber: z.string().optional(),
  expiryDate: z.string().optional(),
  quantity: z.coerce.number().int().nonnegative().optional(),
});

export const dispenseMedicineSchema = z.object({
  batchId: z.string().uuid(),
  quantity: z.coerce.number().int().positive(),
  prescriptionId: z.string().uuid().optional().nullable(),
  patientId: z.string().uuid().optional().nullable(),
  createInvoice: z.boolean().optional(),
});

export const returnMedicineSchema = z.object({
  batchId: z.string().uuid(),
  quantity: z.coerce.number().int().positive(),
});

export const createInvoiceSchema = z.object({
  patientId: z.string().uuid(),
  category: z.string().optional(),
  taxPct: z.coerce.number().min(0).max(100).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  lineItems: z.array(
    z.object({
      description: z.string().min(1),
      amount: z.coerce.number().nonnegative(),
      qty: z.coerce.number().int().positive().optional(),
    })
  ).min(1),
});

export const recordPaymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(['CASH', 'CARD', 'UPI', 'BANK_TRANSFER', 'INSURANCE']).optional(),
  isAdvance: z.boolean().optional(),
  isRefund: z.boolean().optional(),
});

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2),
  description: z.string().trim().min(2),
  amount: z.coerce.number().positive(),
});

export const createClaimSchema = z.object({
  invoiceId: z.string().uuid(),
  patientId: z.string().uuid(),
  providerId: z.string().uuid(),
  policyNumber: z.string().trim().min(2),
  claimedAmount: z.coerce.number().positive(),
});

export const createModuleRecordSchema = z.object({
  title: z.string().trim().min(2),
  category: z.string().trim().optional(),
  status: z.enum(['ACTIVE', 'PENDING', 'COMPLETED', 'ARCHIVED']).optional(),
  priority: z.enum(['ROUTINE', 'URGENT', 'CRITICAL']).optional(),
  detailsJson: z.record(z.any()).optional().nullable(),
});

export const updateModuleRecordSchema = createModuleRecordSchema.partial();

export const createStaffSchema = z.object({
  firstName: z.string().trim().min(2),
  lastName: z.string().trim().min(2),
  email: z.string().trim().email(),
  username: z.string().trim().min(3).max(40).optional(),
  phone: z.string().trim().optional(),
  role: z.string().trim().min(2),
  branchId: z.string().uuid().optional().nullable(),
  password: z.string().min(8),
  departmentId: z.string().uuid().optional().nullable(),
  specializationId: z.string().uuid().optional().nullable(),
  specialization: z.string().trim().optional().nullable(),
  designation: z.string().trim().min(2),
  qualification: z.string().trim().optional().nullable(),
  licenseNumber: z.string().trim().optional().nullable(),
  consultationFee: z.coerce.number().nonnegative().optional().nullable(),
  shiftPattern: z.enum(['DAY', 'EVENING', 'NIGHT']).optional(),
  isAvailable: z.boolean().optional(),
  baseSalary: z.coerce.number().nonnegative().optional(),
});

export const updateStaffSchema = createStaffSchema.omit({ email: true, password: true }).partial();

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z.string().trim().optional(),
  floor: z.string().trim().optional().nullable(),
  description: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const createSpecializationSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  departmentId: z.string().uuid().optional().nullable(),
  description: z.string().trim().optional().nullable(),
});

export const createWardSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  wardType: z.enum(['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY']),
  floor: z.string().trim().min(1),
  departmentId: z.string().uuid().optional().nullable(),
});

export const createRoomSchema = z.object({
  wardId: z.string().uuid(),
  roomNumber: z.string().trim().min(1),
  roomType: z.enum(['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY']),
  floor: z.string().trim().optional().nullable(),
});

export const createBedSchema = z.object({
  wardId: z.string().uuid(),
  roomId: z.string().uuid().optional().nullable(),
  bedNumber: z.string().trim().min(1),
  bedType: z.enum(['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU', 'EMERGENCY']),
  dailyRate: z.coerce.number().nonnegative(),
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'RESERVED', 'CLEANING', 'MAINTENANCE']).optional(),
});

export const updateBedSchema = createBedSchema.omit({ wardId: true }).partial();

export const createInventoryItemSchema = z.object({
  itemCode: z.string().trim().min(2),
  name: z.string().trim().min(2),
  category: z.string().trim().min(2),
  stockQty: z.coerce.number().int().nonnegative(),
  reorderLevel: z.coerce.number().int().nonnegative().optional(),
  unitCost: z.coerce.number().nonnegative(),
});

export const createStockMovementSchema = z.object({
  inventoryItemId: z.string().uuid(),
  movementType: z.enum(['IN', 'OUT', 'TRANSFER', 'ADJUSTMENT']),
  quantity: z.coerce.number().int().positive(),
  notes: z.string().trim().optional().nullable(),
});

export const createSupplierSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  contactName: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email().optional().nullable(),
  address: z.string().trim().optional().nullable(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  vendorName: z.string().trim().min(2),
  itemsSummary: z.string().trim().min(2),
  totalValue: z.coerce.number().positive(),
});

export const createLabCatalogSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  category: z.string().trim().min(2),
  referenceRange: z.string().trim().min(1),
  unit: z.string().trim().min(1),
  price: z.coerce.number().nonnegative(),
});

export const createNotificationSchema = z.object({
  title: z.string().trim().min(2),
  message: z.string().trim().min(2),
  category: z.string().trim().optional(),
  role: z.string().trim().optional().nullable(),
});

export const updateHospitalSettingsSchema = z.object({
  hospital: z.object({
    name: z.string().trim().min(2),
    tagline: z.string().trim().optional().nullable(),
    registrationNo: z.string().trim().optional().nullable(),
    abdmFacilityId: z.string().trim().optional().nullable(),
    phone: z.string().trim().min(5),
    emergencyPhone: z.string().trim().min(5),
    email: z.string().trim().email(),
    website: z.string().trim().optional().nullable(),
    address: z.string().trim().min(4),
    primaryColor: z.string().trim().optional(),
    accentColor: z.string().trim().optional(),
  }),
  settings: z.record(z.string()).optional(),
});
