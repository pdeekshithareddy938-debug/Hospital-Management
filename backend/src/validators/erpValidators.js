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
  prescriptionNotes: z.string().optional().nullable(),
  prescriptionItems: z
    .array(
      z.object({
        medicineId: z.string().uuid().optional().nullable(),
        medicineName: z.string().trim().min(1),
        dosage: z.string().trim().min(1),
        frequency: z.string().trim().min(1),
        durationDays: z.coerce.number().int().positive().default(5),
        quantity: z.coerce.number().int().positive().default(10),
        instructions: z.string().optional().nullable(),
      })
    )
    .optional(),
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
  testCode: z.string().trim().min(1).optional(),
  testCodes: z.array(z.string().trim().min(1)).optional(),
  testName: z.string().optional(),
  clinicalNotes: z.string().trim().max(1000).optional().nullable(),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
  createInvoice: z.boolean().optional(),
});

export const updateLabOrderSchema = z.object({
  status: z.enum(['ORDERED', 'SAMPLE_COLLECTED', 'PROCESSING', 'VERIFIED', 'APPROVED', 'CANCELLED']),
  resultValue: z.string().optional().nullable(),
  isCritical: z.boolean().optional(),
  technicianName: z.string().optional(),
});

export const updateLabCatalogItemSchema = z.object({
  name: z.string().trim().min(2).optional(),
  category: z.string().trim().min(2).optional(),
  referenceRange: z.string().trim().min(1).optional(),
  unit: z.string().trim().min(1).optional(),
  price: z.coerce.number().nonnegative().optional(),
  sampleRequirement: z.string().trim().optional().nullable(),
  turnaroundHours: z.coerce.number().int().positive().optional(),
  isActive: z.boolean().optional(),
});

export const labSampleActionSchema = z.object({
  action: z.enum(['SCHEDULE', 'COLLECT', 'REJECT', 'RECOLLECT']),
  sampleType: z.string().trim().optional(),
  collectedBy: z.string().trim().optional(),
  rejectionReason: z.string().trim().optional().nullable(),
});

export const labResultEntrySchema = z.object({
  results: z.array(
    z.object({
      parameterName: z.string().trim().min(1),
      resultValue: z.string().trim().min(1),
      unit: z.string().trim().optional().nullable(),
      referenceRange: z.string().trim().optional().nullable(),
      isCritical: z.boolean().default(false),
    })
  ).min(1),
  notes: z.string().trim().optional().nullable(),
  documentRef: z.string().trim().max(500).optional().nullable(),
  submitForValidation: z.boolean().default(true),
});

export const labValidateReleaseSchema = z.object({
  action: z.enum(['VALIDATE', 'REQUEST_CORRECTION', 'RELEASE']),
  notes: z.string().trim().optional().nullable(),
});

export const imagingCatalogItemSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  modality: z.enum(['XRAY', 'CT', 'MRI', 'ULTRASOUND', 'DOPPLER']),
  category: z.string().trim().default('Radiology'),
  description: z.string().trim().optional().nullable(),
  price: z.coerce.number().nonnegative(),
  preparation: z.string().trim().optional().nullable(),
  turnaroundHours: z.coerce.number().int().positive().default(4),
  isActive: z.boolean().default(true),
});

export const createRadiologyOrderSchema = z.object({
  patientId: z.string().uuid(),
  modality: z.enum(['XRAY', 'CT', 'MRI', 'ULTRASOUND', 'DOPPLER']),
  studyName: z.string().trim().min(2),
  bodyPart: z.string().trim().optional().nullable(),
  clinicalIndication: z.string().trim().optional().nullable(),
  instructions: z.string().trim().optional().nullable(),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).optional(),
  scheduledSlot: z.string().optional().nullable(),
  equipmentCode: z.string().trim().optional().nullable(),
  createInvoice: z.boolean().optional(),
});

export const radiologyScheduleSchema = z.object({
  action: z.enum(['CONFIRM', 'RESCHEDULE', 'CANCEL']).default('CONFIRM'),
  scheduledSlot: z.string().optional().nullable(),
  equipmentCode: z.string().trim().optional().nullable(),
  technicianName: z.string().trim().optional().nullable(),
  preparation: z.string().trim().optional().nullable(),
});

export const radiologyWorkflowSchema = z.object({
  status: z.enum(['ORDERED', 'PROCESSING', 'VERIFIED', 'APPROVED', 'CANCELLED']),
  findings: z.string().trim().optional().nullable(),
  impression: z.string().trim().optional().nullable(),
  technicianName: z.string().trim().optional().nullable(),
  documentRef: z.string().trim().max(500).optional().nullable(),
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
  manufacturer: z.string().trim().optional().nullable(),
  dosageForm: z.string().optional(),
  strength: z.string().optional(),
  unit: z.string().trim().optional(),
  purchasePrice: z.coerce.number().nonnegative().optional(),
  unitPrice: z.coerce.number().positive(),
  taxPct: z.coerce.number().min(0).max(40).optional(),
  reorderLevel: z.coerce.number().int().nonnegative().optional(),
  storageInstructions: z.string().trim().optional().nullable(),
  prescriptionRequired: z.boolean().optional(),
  description: z.string().trim().optional().nullable(),
  batchNumber: z.string().optional(),
  expiryDate: z.string().optional(),
  quantity: z.coerce.number().int().nonnegative().optional(),
});

export const updateMedicineSchema = z.object({
  genericName: z.string().trim().min(2).optional(),
  brandName: z.string().trim().min(2).optional(),
  category: z.string().optional(),
  manufacturer: z.string().trim().optional().nullable(),
  dosageForm: z.string().optional(),
  strength: z.string().optional(),
  unit: z.string().trim().optional(),
  purchasePrice: z.coerce.number().nonnegative().optional(),
  unitPrice: z.coerce.number().positive().optional(),
  taxPct: z.coerce.number().min(0).max(40).optional(),
  reorderLevel: z.coerce.number().int().nonnegative().optional(),
  storageInstructions: z.string().trim().optional().nullable(),
  prescriptionRequired: z.boolean().optional(),
  description: z.string().trim().optional().nullable(),
  isActive: z.boolean().optional(),
});

export const medicineCategorySchema = z.object({
  code: z.string().trim().min(2).optional(),
  name: z.string().trim().min(2),
  description: z.string().trim().optional().nullable(),
});

export const createBatchSchema = z.object({
  medicineId: z.string().uuid(),
  supplierId: z.string().uuid().optional().nullable(),
  batchNumber: z.string().trim().min(2),
  manufacturer: z.string().trim().optional().nullable(),
  mfgDate: z.string().optional().nullable(),
  expiryDate: z.string().trim().min(8),
  quantity: z.coerce.number().int().positive(),
  purchasePrice: z.coerce.number().nonnegative().optional(),
  sellingPrice: z.coerce.number().positive().optional(),
});

export const updateBatchSchema = z.object({
  status: z.enum(['ACTIVE', 'QUARANTINED', 'RECALLED']).optional(),
  notes: z.string().trim().optional().nullable(),
  expiryDate: z.string().optional(),
});

export const rxStatusUpdateSchema = z.object({
  status: z.enum(['RECEIVED', 'UNDER_REVIEW', 'READY_FOR_DISPENSING', 'ON_HOLD', 'CANCELLED', 'CLARIFICATION_REQUESTED']),
  notes: z.string().trim().optional().nullable(),
});

export const dispenseMedicineSchema = z.object({
  batchId: z.string().uuid().optional(),
  quantity: z.coerce.number().int().positive().optional(),
  prescriptionId: z.string().uuid().optional().nullable(),
  patientId: z.string().uuid().optional().nullable(),
  createInvoice: z.boolean().optional(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().optional().nullable(),
  items: z.array(
    z.object({
      prescriptionItemId: z.string().uuid().optional().nullable(),
      medicineId: z.string().uuid().optional().nullable(),
      batchId: z.string().uuid().optional().nullable(),
      quantity: z.coerce.number().int().positive(),
    })
  ).optional(),
});

export const pharmacyStockAdjustSchema = z.object({
  batchId: z.string().uuid(),
  adjustmentType: z.enum(['STOCK_RECEIVED', 'STOCK_ISSUED', 'DAMAGED', 'EXPIRED_WRITE_OFF', 'QUARANTINE', 'TRANSFER', 'CORRECTION']),
  quantity: z.coerce.number().int().positive(),
  reason: z.string().trim().min(3),
});

export const pharmacyPoActionSchema = z.object({
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'ORDERED', 'CANCELLED']),
  notes: z.string().trim().optional().nullable(),
});

export const pharmacyPoReceiveSchema = z.object({
  items: z.array(
    z.object({
      medicineId: z.string().uuid(),
      batchNumber: z.string().trim().min(2),
      expiryDate: z.string().trim().min(8),
      receivedQty: z.coerce.number().int().nonnegative(),
      damagedQty: z.coerce.number().int().nonnegative().default(0),
      shortageQty: z.coerce.number().int().nonnegative().default(0),
      purchasePrice: z.coerce.number().nonnegative().optional(),
    })
  ).min(1),
  notes: z.string().trim().optional().nullable(),
});

export const returnMedicineSchema = z.object({
  batchId: z.string().uuid().optional(),
  batchNumber: z.string().trim().optional(),
  medicineId: z.string().uuid().optional(),
  quantity: z.coerce.number().int().positive(),
  returnType: z.enum(['PATIENT_RETURN', 'SUPPLIER_RETURN', 'DAMAGED', 'EXPIRED']).default('PATIENT_RETURN'),
  reason: z.string().trim().min(3).default('Returned to pharmacy for inspection'),
  refundAmount: z.coerce.number().nonnegative().optional(),
});

export const inspectReturnSchema = z.object({
  decision: z.enum(['RESTOCK', 'DISCARD']),
  notes: z.string().trim().optional().nullable(),
});

export const pharmacyAlertsConfigSchema = z.object({
  expiryAlertDays: z.coerce.number().int().min(7).max(365).default(60),
  lowStockDefault: z.coerce.number().int().min(1).max(500).default(30),
});

export const createInvoiceSchema = z.object({
  patientId: z.string().uuid(),
  category: z.string().optional(),
  department: z.string().optional().nullable(),
  doctorName: z.string().optional().nullable(),
  dueDate: z.string().optional().nullable(),
  status: z.enum(['DRAFT', 'PENDING']).optional(),
  taxPct: z.coerce.number().min(0).max(100).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  discountReason: z.string().optional().nullable(),
  serviceRefs: z.array(z.string()).optional(),
  lineItems: z.array(
    z.object({
      description: z.string().min(1),
      amount: z.coerce.number().nonnegative(),
      qty: z.coerce.number().int().positive().optional(),
      category: z.string().optional(),
      serviceRef: z.string().optional().nullable(),
    })
  ).min(1),
});

export const updateInvoiceDraftSchema = z.object({
  category: z.string().optional(),
  department: z.string().optional().nullable(),
  taxPct: z.coerce.number().min(0).max(100).optional(),
  discountAmount: z.coerce.number().min(0).optional(),
  finalize: z.boolean().optional(),
  lineItems: z.array(
    z.object({
      description: z.string().min(1),
      amount: z.coerce.number().nonnegative(),
      qty: z.coerce.number().int().positive().optional(),
      category: z.string().optional(),
      serviceRef: z.string().optional().nullable(),
    })
  ).min(1).optional(),
});

export const cancelInvoiceSchema = z.object({
  reason: z.string().trim().min(3),
});

export const recordPaymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(['CASH', 'CARD', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING', 'BANK_TRANSFER', 'INSURANCE']).optional(),
  transactionRef: z.string().trim().max(120).optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
  isAdvance: z.boolean().optional(),
  isRefund: z.boolean().optional(),
}).strict();

export const serviceCatalogItemSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  department: z.string().trim().min(2),
  category: z.string().trim().min(2),
  basePrice: z.coerce.number().nonnegative(),
  taxPct: z.coerce.number().min(0).max(100).default(0),
  exempted: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

export const createProviderSchema = z.object({
  name: z.string().trim().min(2),
  tpaCode: z.string().trim().min(2),
  phone: z.string().trim().optional().nullable(),
});

export const patientPolicySchema = z.object({
  patientId: z.string().uuid(),
  providerId: z.string().uuid(),
  policyNumber: z.string().trim().min(3),
  coverageLimit: z.coerce.number().positive(),
  coPayPct: z.coerce.number().min(0).max(100).default(10),
  validUntil: z.string().trim().min(4),
  verified: z.boolean().default(false),
});

export const updateClaimStatusSchema = z.object({
  status: z.enum(['DRAFT', 'PRE_AUTH_REQUESTED', 'PRE_AUTH_APPROVED', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'PARTIALLY_APPROVED', 'REJECTED', 'SETTLED']),
  approvedAmount: z.coerce.number().nonnegative().optional(),
  rejectedAmount: z.coerce.number().nonnegative().optional(),
  rejectionReason: z.string().trim().optional().nullable(),
});

export const refundRequestSchema = z.object({
  invoiceId: z.string().uuid(),
  paymentId: z.string().uuid().optional().nullable(),
  amount: z.coerce.number().positive(),
  reason: z.string().trim().min(3),
  method: z.enum(['CASH', 'UPI', 'DEBIT_CARD', 'CREDIT_CARD', 'NET_BANKING', 'BANK_TRANSFER', 'INSURANCE', 'CARD']).default('BANK_TRANSFER'),
});

export const refundDecisionSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  notes: z.string().trim().optional().nullable(),
});

export const createExpenseSchema = z.object({
  category: z.string().trim().min(2),
  department: z.string().trim().optional().nullable(),
  description: z.string().trim().min(2),
  amount: z.coerce.number().positive(),
  method: z.string().trim().optional().nullable(),
  incurredAt: z.string().optional().nullable(),
  supportingDocRef: z.string().trim().optional().nullable(),
});

export const expenseDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().trim().optional().nullable(),
});

export const taxDiscountConfigSchema = z.object({
  defaultTaxPct: z.coerce.number().min(0).max(40),
  gstRegistration: z.string().trim().optional().nullable(),
  requireDiscountApproval: z.boolean().default(true),
  maxStaffDiscountPct: z.coerce.number().min(0).max(50).default(10),
  exemptCategories: z.array(z.string()).default([]),
});

export const createClaimSchema = z.object({
  invoiceId: z.string().uuid(),
  patientId: z.string().uuid(),
  providerId: z.string().uuid(),
  policyNumber: z.string().trim().min(2),
  claimedAmount: z.coerce.number().positive(),
  coverageVerified: z.boolean().optional(),
});

// Phase 10: Patient Portal Validators
export const patientProfileUpdateSchema = z.object({
  phone: z.string().trim().min(7).max(20).optional(),
  email: z.string().trim().email().optional().nullable(),
  address: z.string().trim().max(400).optional().nullable(),
  emergencyContact: z.string().trim().max(120).optional().nullable(),
  emergencyPhone: z.string().trim().max(20).optional().nullable(),
  photoUrl: z.string().trim().max(500000).optional().nullable(),
}).passthrough();

export const patientBookAppointmentSchema = z.object({
  doctorId: z.string().uuid(),
  departmentId: z.string().uuid().optional(),
  scheduledAt: z.string().trim().min(8),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const patientRescheduleSchema = z.object({
  scheduledAt: z.string().trim().min(8),
  reason: z.string().trim().max(500).optional().nullable(),
});

export const patientCancelAppointmentSchema = z.object({
  reason: z.string().trim().min(3).max(300).optional(),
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
  code: z.string().trim().min(2).optional(),
  name: z.string().trim().min(2),
  contactName: z.string().trim().optional().nullable(),
  phone: z.string().trim().optional().nullable(),
  email: z.string().trim().email().optional().nullable(),
  address: z.string().trim().optional().nullable(),
  taxRegNo: z.string().trim().optional().nullable(),
  suppliedCategories: z.string().trim().optional().nullable(),
  outstandingPayable: z.coerce.number().nonnegative().optional(),
  isActive: z.boolean().optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().uuid().optional().nullable(),
  vendorName: z.string().trim().min(2).optional(),
  itemsSummary: z.string().trim().min(2),
  totalValue: z.coerce.number().positive(),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'REQUESTED', 'APPROVED', 'ORDERED']).optional(),
});

export const createLabCatalogSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  category: z.string().trim().min(2),
  referenceRange: z.string().trim().min(1),
  unit: z.string().trim().min(1),
  price: z.coerce.number().nonnegative(),
  sampleRequirement: z.string().trim().optional().nullable(),
  turnaroundHours: z.coerce.number().int().positive().optional(),
  isActive: z.boolean().optional(),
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

// Phase 8: Nurse Portal Validators
export const nurseVitalSchema = z.object({
  patientId: z.string().uuid(),
  admissionId: z.string().uuid().optional().nullable(),
  bpSystolic: z.coerce.number().int().min(40).max(300).optional().nullable(),
  bpDiastolic: z.coerce.number().int().min(20).max(200).optional().nullable(),
  heartRate: z.coerce.number().int().min(20).max(260).optional().nullable(),
  temperature: z.coerce.number().min(30).max(45).optional().nullable(),
  respiratoryRate: z.coerce.number().int().min(4).max(70).optional().nullable(),
  spo2: z.coerce.number().int().min(40).max(100).optional().nullable(),
  heightCm: z.coerce.number().min(25).max(260).optional().nullable(),
  weightKg: z.coerce.number().min(0.5).max(400).optional().nullable(),
  bloodGlucose: z.coerce.number().min(15).max(1200).optional().nullable(),
  notes: z.string().trim().max(1500).optional().nullable(),
});

export const nurseMedicationAdminSchema = z.object({
  admissionId: z.string().uuid(),
  patientId: z.string().uuid().optional(),
  prescriptionItemId: z.string().uuid().optional().nullable(),
  medicineName: z.string().trim().min(1),
  doseGiven: z.string().trim().min(1),
  route: z.string().trim().min(1).default('ORAL'),
  status: z.enum(['ADMINISTERED', 'MISSED', 'DELAYED', 'HELD']).default('ADMINISTERED'),
  reason: z.string().trim().max(500).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  correctionOfId: z.string().uuid().optional().nullable(),
});

export const nurseCarePlanSchema = z.object({
  patientId: z.string().uuid(),
  admissionId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(3),
  careRequirements: z.string().trim().min(3),
  interventions: z.string().trim().min(3),
  schedule: z.string().trim().min(2),
  observations: z.string().trim().optional().nullable(),
  progressNotes: z.string().trim().optional().nullable(),
  status: z.enum(['ACTIVE', 'COMPLETED', 'ON_HOLD']).default('ACTIVE'),
});

export const nurseInstructionAckSchema = z.object({
  action: z.enum(['ACKNOWLEDGE', 'IN_PROGRESS', 'COMPLETED', 'CLARIFICATION_REQUIRED']),
  observations: z.string().trim().max(1000).optional().nullable(),
});

export const nurseTaskSchema = z.object({
  patientId: z.string().uuid().optional().nullable(),
  admissionId: z.string().uuid().optional().nullable(),
  wardId: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(3),
  description: z.string().trim().optional().nullable(),
  priority: z.enum(['LOW', 'ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
  dueAt: z.string().trim().optional().nullable(),
  status: z.enum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'DELAYED', 'CANCELLED']).default('PENDING'),
  completionNotes: z.string().trim().optional().nullable(),
});

export const nurseShiftHandoverSchema = z.object({
  shiftType: z.enum(['DAY', 'EVENING', 'NIGHT', 'MORNING', 'ROTATIONAL']).default('DAY'),
  actionType: z.enum(['SHIFT_START', 'SHIFT_END', 'HANDOVER']).default('HANDOVER'),
  wardId: z.string().uuid().optional().nullable(),
  incomingNurseName: z.string().trim().optional().nullable(),
  sbarSituation: z.string().trim().min(3),
  sbarBackground: z.string().trim().optional().nullable(),
  sbarAssessment: z.string().trim().optional().nullable(),
  sbarRecommendation: z.string().trim().optional().nullable(),
  pendingMedsSummary: z.string().trim().optional().nullable(),
  outstandingTasksSummary: z.string().trim().optional().nullable(),
});

export const nurseEmergencyEscalateSchema = z.object({
  observations: z.string().trim().min(3),
  escalateToDoctor: z.boolean().default(true),
  responseStatus: z.enum(['ASSESSING', 'DOCTOR_NOTIFIED', 'STABILIZING', 'RESOLVED']).default('DOCTOR_NOTIFIED'),
});

export const nurseAdmissionAssessmentSchema = z.object({
  assessmentSummary: z.string().trim().min(5),
  fallRisk: z.enum(['LOW', 'MODERATE', 'HIGH']).default('LOW'),
  painScore: z.coerce.number().int().min(0).max(10).default(0),
  orientedStatus: z.string().trim().default('Alert & Oriented x3'),
});

export const nurseDischargePrepSchema = z.object({
  checklist: z.array(
    z.object({
      item: z.string().trim().min(2),
      done: z.boolean(),
    }),
  ).min(1),
  nursingCleared: z.boolean().default(false),
  handoverNotes: z.string().trim().optional().nullable(),
});

// Phase 14: Complete Inventory, Procurement, Supplier & Asset Validators
export const inventoryCategorySchema = z.object({
  code: z.string().trim().min(2).max(32),
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().nullable(),
});

export const inventoryItemFullSchema = z.object({
  itemCode: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2),
  categoryId: z.string().uuid().optional().nullable(),
  description: z.string().trim().max(500).optional().nullable(),
  manufacturer: z.string().trim().max(120).optional().nullable(),
  brand: z.string().trim().max(120).optional().nullable(),
  itemType: z.string().trim().default('CONSUMABLE'),
  unit: z.string().trim().default('Unit'),
  sku: z.string().trim().max(64).optional().nullable(),
  stockQty: z.coerce.number().int().nonnegative().default(0),
  minStockLevel: z.coerce.number().int().nonnegative().default(10),
  maxStockLevel: z.coerce.number().int().positive().default(500),
  reorderLevel: z.coerce.number().int().nonnegative().default(20),
  unitCost: z.coerce.number().nonnegative(),
  purchasePrice: z.coerce.number().nonnegative().optional().nullable(),
  sellingPrice: z.coerce.number().nonnegative().optional().nullable(),
  storageLocation: z.string().trim().default('Central Medical Store'),
  departmentCode: z.string().trim().default('CENTRAL_STORE'),
  supplierId: z.string().uuid().optional().nullable(),
  isActive: z.boolean().default(true),
  batchNumber: z.string().trim().optional().nullable(),
  expiryDate: z.string().trim().optional().nullable(),
  mfgDate: z.string().trim().optional().nullable(),
});

export const inventoryItemUpdateSchema = inventoryItemFullSchema.omit({ itemCode: true }).partial();

export const inventoryBatchCreateSchema = z.object({
  inventoryItemId: z.string().uuid(),
  supplierId: z.string().uuid().optional().nullable(),
  batchNumber: z.string().trim().min(2).max(64),
  purchaseDate: z.string().trim().optional().nullable(),
  mfgDate: z.string().trim().optional().nullable(),
  expiryDate: z.string().trim().optional().nullable(),
  receivedQty: z.coerce.number().int().positive(),
  unitCost: z.coerce.number().nonnegative().optional(),
  storageLocation: z.string().trim().optional().nullable(),
});

export const inventoryBatchActionSchema = z.object({
  action: z.enum(['QUARANTINE', 'EXPIRED', 'DAMAGED', 'ACTIVATE', 'ADJUST']),
  availableQty: z.coerce.number().int().nonnegative().optional(),
  reason: z.string().trim().min(3).max(400),
});

export const inventoryStockTxnSchema = z.object({
  inventoryItemId: z.string().uuid(),
  batchId: z.string().uuid().optional().nullable(),
  movementType: z.enum(['IN', 'OUT', 'TRANSFER', 'ADJUSTMENT', 'RETURN', 'DAMAGED', 'EXPIRED', 'DISPOSAL', 'CONSUMPTION']),
  quantity: z.coerce.number().int().positive(),
  fromLocation: z.string().trim().optional().nullable(),
  toLocation: z.string().trim().optional().nullable(),
  departmentCode: z.string().trim().optional().nullable(),
  reason: z.string().trim().min(3).max(400),
  notes: z.string().trim().max(500).optional().nullable(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
});

export const inventoryAlertAckSchema = z.object({
  action: z.enum(['ACKNOWLEDGE', 'CREATE_PR', 'QUARANTINE']),
  itemId: z.string().uuid().optional().nullable(),
  batchId: z.string().uuid().optional().nullable(),
  itemName: z.string().trim().optional().nullable(),
  departmentCode: z.string().trim().default('CENTRAL_STORE'),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const supplierFullSchema = createSupplierSchema.extend({
  category: z.string().trim().optional().nullable(),
  paymentTerms: z.string().trim().optional().nullable(),
  bankReference: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  documentRef: z.string().trim().max(400).optional().nullable(),
});

export const purchaseRequestCreateSchema = z.object({
  departmentCode: z.string().trim().min(2),
  supplierId: z.string().uuid().optional().nullable(),
  items: z.array(
    z.object({
      inventoryItemId: z.string().uuid().optional().nullable(),
      itemCode: z.string().trim().optional().nullable(),
      itemName: z.string().trim().min(2),
      quantity: z.coerce.number().int().positive(),
      unitCost: z.coerce.number().nonnegative().default(100),
    })
  ).min(1),
  requiredDate: z.string().trim().optional().nullable(),
  priority: z.enum(['ROUTINE', 'URGENT', 'STAT']).default('ROUTINE'),
  reason: z.string().trim().min(3).max(500),
  submitImmediately: z.boolean().default(true),
});

export const purchaseRequestDecisionSchema = z.object({
  action: z.enum(['SUBMIT', 'REVIEW', 'APPROVE', 'REJECT']),
  rejectionReason: z.string().trim().max(400).optional().nullable(),
  approvalLimit: z.coerce.number().positive().optional().nullable(),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const purchaseOrderFullSchema = z.object({
  purchaseRequestId: z.string().uuid().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  vendorName: z.string().trim().min(2).optional(),
  itemsSummary: z.string().trim().min(2),
  items: z.array(
    z.object({
      inventoryItemId: z.string().uuid().optional().nullable(),
      medicineId: z.string().uuid().optional().nullable(),
      itemCode: z.string().trim().optional().nullable(),
      itemName: z.string().trim().min(2),
      quantity: z.coerce.number().int().positive(),
      unitPrice: z.coerce.number().nonnegative(),
    })
  ).optional(),
  taxPct: z.coerce.number().min(0).max(40).default(0),
  totalValue: z.coerce.number().positive().optional(),
  deliveryNotes: z.string().trim().max(400).optional().nullable(),
  paymentTerms: z.string().trim().max(120).optional().nullable(),
  expectedDate: z.string().trim().optional().nullable(),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_SUPPLIER']).default('PENDING_APPROVAL'),
});

export const poStatusFullSchema = z.object({
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT_TO_SUPPLIER', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED', 'CLOSED']),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const grnCreateSchema = z.object({
  purchaseOrderId: z.string().uuid(),
  idempotencyKey: z.string().trim().max(120).optional().nullable(),
  documentRef: z.string().trim().max(400).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  items: z.array(
    z.object({
      inventoryItemId: z.string().uuid().optional().nullable(),
      medicineId: z.string().uuid().optional().nullable(),
      itemName: z.string().trim().min(1),
      batchNumber: z.string().trim().min(2),
      mfgDate: z.string().trim().optional().nullable(),
      expiryDate: z.string().trim().optional().nullable(),
      acceptedQty: z.coerce.number().int().nonnegative(),
      damagedQty: z.coerce.number().int().nonnegative().default(0),
      missingQty: z.coerce.number().int().nonnegative().default(0),
      unitCost: z.coerce.number().nonnegative().default(0),
      storageLocation: z.string().trim().optional().nullable(),
    })
  ).min(1),
});

export const supplierInvoiceCreateSchema = z.object({
  invoiceNo: z.string().trim().min(2).max(80),
  supplierId: z.string().uuid(),
  purchaseOrderId: z.string().uuid().optional().nullable(),
  grnId: z.string().uuid().optional().nullable(),
  invoiceDate: z.string().trim().optional().nullable(),
  dueDate: z.string().trim().optional().nullable(),
  taxAmount: z.coerce.number().nonnegative().default(0),
  totalAmount: z.coerce.number().positive(),
});

export const supplierPaymentSchema = z.object({
  amount: z.coerce.number().positive(),
  paymentMethod: z.enum(['BANK_TRANSFER', 'NEFT_RTGS', 'UPI', 'CHEQUE', 'CASH']),
  referenceNo: z.string().trim().min(3).max(120),
  notes: z.string().trim().max(400).optional().nullable(),
});

export const assetCreateSchema = z.object({
  assetCode: z.string().trim().min(2).max(60),
  name: z.string().trim().min(2).max(160),
  category: z.string().trim().min(2).max(80),
  manufacturer: z.string().trim().max(120).optional().nullable(),
  model: z.string().trim().max(120).optional().nullable(),
  serialNumber: z.string().trim().min(2).max(120),
  purchaseDate: z.string().trim().optional().nullable(),
  purchaseCost: z.coerce.number().nonnegative().default(0),
  warrantyUntil: z.string().trim().optional().nullable(),
  supplierId: z.string().uuid().optional().nullable(),
  assignedDepartment: z.string().trim().min(2),
  location: z.string().trim().min(2),
  condition: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'RETIRED']).default('GOOD'),
  nextMaintenanceAt: z.string().trim().optional().nullable(),
});

export const assetActionSchema = z.object({
  action: z.enum(['ASSIGN', 'TRANSFER', 'MAINTENANCE', 'CALIBRATION', 'RETIRE']),
  assignedDepartment: z.string().trim().optional().nullable(),
  location: z.string().trim().optional().nullable(),
  condition: z.enum(['EXCELLENT', 'GOOD', 'FAIR', 'NEEDS_REPAIR', 'RETIRED']).optional(),
  maintenanceType: z.enum(['PREVENTIVE', 'CORRECTIVE', 'CALIBRATION', 'TRANSFER', 'RETIREMENT']).optional(),
  cost: z.coerce.number().nonnegative().default(0),
  notes: z.string().trim().min(3).max(500),
  nextScheduledAt: z.string().trim().optional().nullable(),
});

// Phase 15: Emergency, OT & Ambulance Integration Validators
export const updateEmergencyCaseSchema = z.object({
  triageLevel: z.enum(['RESUSCITATION', 'EMERGENT', 'URGENT', 'LESS_URGENT', 'NON_URGENT']).optional(),
  assignedDoctor: z.string().trim().optional().nullable(),
  bedId: z.string().uuid().optional().nullable(),
  bedCode: z.string().trim().optional().nullable(),
  status: z.enum(['ACTIVE', 'IN_TREATMENT', 'ADMITTED', 'DISCHARGED', 'RESOLVED']).optional(),
  treatmentNotes: z.string().trim().max(1000).optional().nullable(),
  createInvoice: z.boolean().optional(),
  emergencyFee: z.coerce.number().nonnegative().optional(),
});

export const upsertOtSchema = z.object({
  otCode: z.string().trim().min(2).max(20),
  name: z.string().trim().min(2).max(120),
  status: z.enum(['AVAILABLE', 'IN_SURGERY', 'CLEANING', 'MAINTENANCE']).default('AVAILABLE'),
});

export const scheduleSurgerySchema = z.object({
  otId: z.string().uuid(),
  patientId: z.string().uuid(),
  procedureName: z.string().trim().min(3).max(160),
  surgeonName: z.string().trim().min(2).max(120),
  anaesthetist: z.string().trim().min(2).max(120),
  scheduledStart: z.string().trim().min(8),
  consentVerified: z.boolean().optional(),
  createInvoice: z.boolean().optional(),
  otFee: z.coerce.number().nonnegative().optional(),
});

export const updateSurgeryWorkflowSchema = z.object({
  status: z.enum(['SCHEDULED', 'IN_PROGRESS', 'RECOVERY', 'COMPLETED', 'CANCELLED']).optional(),
  checklistPassed: z.boolean().optional(),
  postOpNotes: z.string().trim().max(1500).optional().nullable(),
});

export const ambulanceDispatchSchema = z.object({
  ambulanceId: z.string().uuid(),
  callerName: z.string().trim().min(2).max(120),
  pickupLocation: z.string().trim().min(3).max(300),
  priority: z.enum(['EMERGENCY', 'URGENT', 'TRANSFER']).default('EMERGENCY'),
});

export const createDirectPrescriptionSchema = z.object({
  patientId: z.string().uuid(),
  prescriberId: z.string().uuid().optional().nullable(),
  opdVisitId: z.string().uuid().optional().nullable(),
  admissionId: z.string().uuid().optional().nullable(),
  notes: z.string().max(1000).optional().nullable(),
  items: z
    .array(
      z.object({
        medicineId: z.string().uuid().optional().nullable(),
        medicineName: z.string().trim().min(1),
        dosage: z.string().trim().min(1),
        frequency: z.string().trim().min(1),
        durationDays: z.coerce.number().int().positive().default(5),
        quantity: z.coerce.number().int().positive().default(10),
        instructions: z.string().optional().nullable(),
      })
    )
    .min(1, 'At least one medicine item is required.'),
});

export const createMedicalRecordEntrySchema = z.object({
  patientId: z.string().uuid(),
  entryType: z.enum(['RECORD', 'DIAGNOSIS', 'TREATMENT_PLAN', 'ALLERGY']).default('RECORD'),
  title: z.string().trim().min(2).max(200).optional(),
  summary: z.string().trim().min(2).max(2000).optional(),
  recordType: z.string().trim().optional(),
  icdCode: z.string().trim().max(30).optional().nullable(),
  isPrimary: z.boolean().optional(),
  goals: z.string().trim().max(1000).optional().nullable(),
  allergen: z.string().trim().min(2).max(160).optional(),
  reaction: z.string().trim().max(300).optional().nullable(),
  severity: z.enum(['MILD', 'MODERATE', 'SEVERE', 'CRITICAL']).optional(),
});

export const createBloodUnitSchema = z.object({
  bagNumber: z.string().trim().min(3).max(60),
  bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']),
  component: z.enum(['WHOLE_BLOOD', 'PRBC', 'FFP', 'PLATELETS', 'CRYO']),
  expiresAt: z.string().trim().min(8),
});

export const updateBloodUnitSchema = z.object({
  status: z.enum(['AVAILABLE', 'RESERVED', 'ISSUED', 'QUARANTINED', 'EXPIRED']),
});
