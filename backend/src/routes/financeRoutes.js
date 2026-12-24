import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createInvoiceSchema,
  updateInvoiceDraftSchema,
  cancelInvoiceSchema,
  recordPaymentSchema,
  serviceCatalogItemSchema,
  createProviderSchema,
  patientPolicySchema,
  createClaimSchema,
  updateClaimStatusSchema,
  refundRequestSchema,
  refundDecisionSchema,
  createExpenseSchema,
  expenseDecisionSchema,
  taxDiscountConfigSchema,
} from '../validators/erpValidators.js';
import {
  getServiceCatalog,
  upsertServiceCatalogItem,
  searchPatientsBilling,
  getPatientBillingProfile,
  listInvoices,
  createInvoice,
  updateDraftInvoice,
  cancelInvoice,
  recordPayment,
  listReceipts,
} from '../controllers/financeController.js';
import {
  listProviders,
  createProvider,
  listPatientPolicies,
  upsertPatientPolicy,
  listClaims,
  createClaim,
  updateClaimStatus,
  listRefunds,
  requestRefund,
  decideRefund,
  listExpenses,
  createExpense,
  decideExpense,
  getTaxDiscountConfig,
  updateTaxDiscountConfig,
  getFinanceReport,
} from '../controllers/financeOpsController.js';

const router = Router();
router.use(authenticate);

const BILLING_STAFF_AND_ADMIN = [
  USER_ROLES.SUPER_ADMIN,
  USER_ROLES.HOSPITAL_ADMIN,
  USER_ROLES.BRANCH_ADMIN,
  USER_ROLES.ACCOUNTANT,
  USER_ROLES.BILLING_STAFF,
];

const CLINICAL_AND_FINANCE_VIEW = [
  ...BILLING_STAFF_AND_ADMIN,
  USER_ROLES.RECEPTIONIST,
  USER_ROLES.INSURANCE_MANAGER,
];

// Service Catalogue & Patient Billing
router.get('/services', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW), getServiceCatalog);
router.post('/services', authorizeRoles(...BILLING_STAFF_AND_ADMIN), validateBody(serviceCatalogItemSchema), upsertServiceCatalogItem);

router.get('/patients', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW), searchPatientsBilling);
router.get('/patients/:id', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), getPatientBillingProfile);

// Invoices
router.get('/invoices', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listInvoices);
router.post('/invoices', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.RECEPTIONIST), validateBody(createInvoiceSchema), createInvoice);
router.patch('/invoices/:id', authorizeRoles(...BILLING_STAFF_AND_ADMIN), validateBody(updateInvoiceDraftSchema), updateDraftInvoice);
router.post('/invoices/:id/cancel', authorizeRoles(...BILLING_STAFF_AND_ADMIN), validateBody(cancelInvoiceSchema), cancelInvoice);

// Payments & Receipts
router.post('/payments', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.RECEPTIONIST, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), validateBody(recordPaymentSchema), recordPayment);
router.get('/receipts', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listReceipts);

// Insurance Providers, Policies & Claims
router.get('/providers', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT), listProviders);
router.post('/providers', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.INSURANCE_MANAGER), validateBody(createProviderSchema), createProvider);
router.get('/policies', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listPatientPolicies);
router.post('/policies', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.INSURANCE_MANAGER), validateBody(patientPolicySchema), upsertPatientPolicy);

router.get('/insurance-claims', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listClaims);
router.post('/insurance-claims', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.INSURANCE_MANAGER), validateBody(createClaimSchema), createClaim);
router.patch('/insurance-claims/:id/status', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.INSURANCE_MANAGER), validateBody(updateClaimStatusSchema), updateClaimStatus);

// Refunds (Request vs Approval separation)
router.get('/refunds', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listRefunds);
router.post('/refunds/request', authorizeRoles(...BILLING_STAFF_AND_ADMIN), validateBody(refundRequestSchema), requestRefund);
router.patch('/refunds/:id/decision', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.ACCOUNTANT), validateBody(refundDecisionSchema), decideRefund);

// Expenses
router.get('/expenses', authorizeRoles(...BILLING_STAFF_AND_ADMIN), listExpenses);
router.post('/expenses', authorizeRoles(...BILLING_STAFF_AND_ADMIN), validateBody(createExpenseSchema), createExpense);
router.patch('/expenses/:id/decision', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.ACCOUNTANT), validateBody(expenseDecisionSchema), decideExpense);

// Discounts & Tax Policy
router.get('/tax-config', authorizeRoles(...CLINICAL_AND_FINANCE_VIEW), getTaxDiscountConfig);
router.put('/tax-config', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT), validateBody(taxDiscountConfigSchema), updateTaxDiscountConfig);

// Financial Reports
router.get('/reports/:reportType', authorizeRoles(...BILLING_STAFF_AND_ADMIN, USER_ROLES.INSURANCE_MANAGER), getFinanceReport);

export default router;
