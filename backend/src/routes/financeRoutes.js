import { Router } from 'express';
import { authenticate } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';
import { validateBody } from '../middleware/validateMiddleware.js';
import { USER_ROLES } from '../config/roles.js';
import {
  createInvoiceSchema,
  recordPaymentSchema,
  createExpenseSchema,
  createClaimSchema,
} from '../validators/erpValidators.js';
import { listInvoices, createInvoice, recordPayment, listClaims, createClaim, listExpenses, createExpense } from '../controllers/financeController.js';

const router = Router();
router.use(authenticate);

router.get('/invoices', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF, USER_ROLES.RECEPTIONIST, USER_ROLES.INSURANCE_MANAGER, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT), listInvoices);
router.post('/invoices', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF, USER_ROLES.RECEPTIONIST), validateBody(createInvoiceSchema), createInvoice);
router.post('/payments', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF, USER_ROLES.RECEPTIONIST, USER_ROLES.PATIENT), validateBody(recordPaymentSchema), recordPayment);

router.get('/expenses', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF), listExpenses);
router.post('/expenses', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF), validateBody(createExpenseSchema), createExpense);

router.get('/insurance-claims', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF, USER_ROLES.INSURANCE_MANAGER), listClaims);
router.post('/insurance-claims', authorizeRoles(USER_ROLES.SUPER_ADMIN, USER_ROLES.INSURANCE_MANAGER, USER_ROLES.ACCOUNTANT, USER_ROLES.BILLING_STAFF), validateBody(createClaimSchema), createClaim);

export default router;
