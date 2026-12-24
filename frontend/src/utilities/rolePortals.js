import {
  Activity,
  AlertTriangle,
  BedDouble,
  Building2,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  Clock,
  CreditCard,
  FileBarChart2,
  FileCheck2,
  FileText,
  FlaskConical,
  HeartPulse,
  LayoutDashboard,
  Package,
  Percent,
  Pill,
  Receipt,
  RefreshCcw,
  Settings,
  ShieldCheck,
  Stethoscope,
  Syringe,
  Tag,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
  Wallet,
  Bell,
} from 'lucide-react';
import { USER_ROLES } from './roles';

export const ROLE_PORTAL_KEYS = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  DOCTOR: 'DOCTOR',
  NURSE: 'NURSE',
  RECEPTION: 'RECEPTION',
  BILLING: 'BILLING',
  PATIENT: 'PATIENT',
};

export const ROLE_PORTALS = {
  SUPER_ADMIN: {
    key: 'SUPER_ADMIN',
    slug: 'super-admin',
    name: 'Super Admin Portal',
    shortName: 'Super Admin',
    icon: ShieldCheck,
    loginPath: '/super-admin/login',
    dashboardPath: '/super-admin/dashboard',
    description: 'Central hospital governance, department performance, staff provisioning, and enterprise oversight.',
    accentBg: 'bg-[#183B56]',
    accentText: 'text-[#183B56]',
    badgeTone: 'brand',
    loginAllowedRoles: [USER_ROLES.SUPER_ADMIN],
    routeAllowedRoles: [USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN],
    navItems: [
      { slug: 'dashboard', label: 'Hospital Overview', path: '/super-admin/dashboard', icon: LayoutDashboard },
      { slug: 'users', label: 'User Management', path: '/super-admin/users', portalId: 'administration', submoduleSlug: 'user-management', icon: ShieldCheck },
      { slug: 'staff', label: 'Staff', path: '/super-admin/staff', portalId: 'administration', submoduleSlug: 'staff-management', icon: Users },
      { slug: 'departments', label: 'Departments', path: '/super-admin/departments', portalId: 'administration', submoduleSlug: 'department-management', icon: Building2 },
      { slug: 'patients', label: 'Patients', path: '/super-admin/patients', portalId: 'patient-care', submoduleSlug: 'patient-directory', icon: UserCheck },
      { slug: 'appointments', label: 'Appointments', path: '/super-admin/appointments', portalId: 'patient-care', submoduleSlug: 'appointment-management', icon: Calendar },
      { slug: 'wards', label: 'Wards', path: '/super-admin/wards', portalId: 'patient-care', submoduleSlug: 'ward-management', icon: Building2 },
      { slug: 'beds', label: 'Beds', path: '/super-admin/beds', portalId: 'patient-care', submoduleSlug: 'bed-allocation', icon: BedDouble },
      { slug: 'pharmacy', label: 'Pharmacy', path: '/super-admin/pharmacy', portalId: 'pharmacy-inventory', submoduleSlug: 'medicine-dispensing', icon: Pill },
      { slug: 'laboratory', label: 'Laboratory', path: '/super-admin/laboratory', portalId: 'diagnostics-clinical', submoduleSlug: 'laboratory-management', icon: FlaskConical },
      { slug: 'inventory', label: 'Inventory', path: '/super-admin/inventory', portalId: 'pharmacy-inventory', submoduleSlug: 'inventory-management', icon: Package },
      { slug: 'billing', label: 'Billing & Finance', path: '/super-admin/billing', portalId: 'finance-insurance', submoduleSlug: 'patient-billing', icon: Receipt },
      { slug: 'reports', label: 'Reports & Analytics', path: '/super-admin/reports', portalId: 'analytics-intelligence', submoduleSlug: 'automated-reports', icon: FileBarChart2 },
      { slug: 'notifications', label: 'Notifications', path: '/super-admin/notifications', portalId: 'administration', submoduleSlug: 'notification-management', icon: Bell },
      { slug: 'audit-logs', label: 'Audit Logs', path: '/super-admin/audit-logs', portalId: 'administration', submoduleSlug: 'audit-logs', icon: FileText },
      { slug: 'settings', label: 'Hospital Settings', path: '/super-admin/settings', portalId: 'administration', submoduleSlug: 'system-settings', icon: Settings },
    ],
  },
  DOCTOR: {
    key: 'DOCTOR',
    slug: 'doctor',
    name: 'Doctor Portal',
    shortName: 'Doctor',
    icon: Stethoscope,
    loginPath: '/doctor/login',
    dashboardPath: '/doctor/dashboard',
    description: 'Consultant workspace for today’s appointments, OPD/IPD consultations, prescriptions, and lab reviews.',
    accentBg: 'bg-[#0F766E]',
    accentText: 'text-[#0F766E]',
    badgeTone: 'teal',
    loginAllowedRoles: [USER_ROLES.DOCTOR],
    routeAllowedRoles: [USER_ROLES.DOCTOR],
    navItems: [
      { slug: 'dashboard', label: 'Dashboard', path: '/doctor/dashboard', icon: LayoutDashboard },
      { slug: 'patients', label: 'My Patients', path: '/doctor/patients', portalId: 'patient-care', submoduleSlug: 'patient-directory', icon: Users },
      { slug: 'appointments', label: 'Appointments', path: '/doctor/appointments', portalId: 'patient-care', submoduleSlug: 'appointment-management', icon: Calendar },
      { slug: 'consultations', label: 'Consultations', path: '/doctor/consultations', portalId: 'patient-care', submoduleSlug: 'opd-management', icon: Stethoscope },
      { slug: 'diagnosis', label: 'Diagnosis', path: '/doctor/diagnosis', portalId: 'patient-care', submoduleSlug: 'diagnosis-management', icon: ClipboardList },
      { slug: 'prescriptions', label: 'Prescriptions', path: '/doctor/prescriptions', portalId: 'patient-care', submoduleSlug: 'prescription-management', icon: Pill },
      { slug: 'lab-reports', label: 'Laboratory Reports', path: '/doctor/lab-reports', portalId: 'diagnostics-clinical', submoduleSlug: 'laboratory-management', icon: FlaskConical },
      { slug: 'medical-records', label: 'Medical Records', path: '/doctor/medical-records', portalId: 'diagnostics-clinical', submoduleSlug: 'medical-records', icon: FileText },
      { slug: 'follow-ups', label: 'Follow-ups', path: '/doctor/follow-ups', portalId: 'patient-care', submoduleSlug: 'follow-up-management', icon: RefreshCcw },
    ],
  },
  NURSE: {
    key: 'NURSE',
    slug: 'nurse',
    name: 'Nurse Portal',
    shortName: 'Nurse',
    icon: HeartPulse,
    loginPath: '/nurse/login',
    dashboardPath: '/nurse/dashboard',
    description: 'Bedside patient care, ward management, vitals charting, medication administration, and nursing notes.',
    accentBg: 'bg-[#0D9488]',
    accentText: 'text-[#0D9488]',
    badgeTone: 'teal',
    loginAllowedRoles: [USER_ROLES.NURSE],
    routeAllowedRoles: [USER_ROLES.NURSE],
    navItems: [
      { slug: 'dashboard', label: 'Dashboard', path: '/nurse/dashboard', icon: LayoutDashboard },
      { slug: 'patients', label: 'Assigned Patients', path: '/nurse/patients', portalId: 'patient-care', submoduleSlug: 'nurse-patients', icon: Users },
      { slug: 'vitals', label: 'Vital Signs Monitoring', path: '/nurse/vitals', portalId: 'patient-care', submoduleSlug: 'nurse-vitals', icon: HeartPulse },
      { slug: 'medications', label: 'Medication Administration', path: '/nurse/medications', portalId: 'patient-care', submoduleSlug: 'nurse-medications', icon: Syringe },
      { slug: 'care-plans', label: 'Nursing Care Plans', path: '/nurse/care-plans', portalId: 'patient-care', submoduleSlug: 'nurse-care-plans', icon: ClipboardCheck },
      { slug: 'instructions', label: 'Doctor Instructions', path: '/nurse/instructions', portalId: 'patient-care', submoduleSlug: 'nurse-instructions', icon: Stethoscope },
      { slug: 'wards', label: 'Wards & Beds', path: '/nurse/wards', portalId: 'patient-care', submoduleSlug: 'nurse-wards', icon: BedDouble },
      { slug: 'tasks', label: 'Tasks & Schedule', path: '/nurse/tasks', portalId: 'patient-care', submoduleSlug: 'nurse-tasks', icon: ClipboardList },
      { slug: 'handovers', label: 'Shift & Handover', path: '/nurse/handovers', portalId: 'patient-care', submoduleSlug: 'nurse-handovers', icon: Clock },
      { slug: 'emergencies', label: 'Emergency Alerts', path: '/nurse/emergencies', portalId: 'patient-care', submoduleSlug: 'nurse-emergencies', icon: AlertTriangle },
      { slug: 'discharge-support', label: 'Admission & Discharge', path: '/nurse/discharge-support', portalId: 'patient-care', submoduleSlug: 'nurse-admission-discharge', icon: FileCheck2 },
      { slug: 'notifications', label: 'Notifications', path: '/nurse/notifications', portalId: 'patient-care', submoduleSlug: 'nurse-notifications', icon: Bell },
      { slug: 'reports', label: 'Nursing Reports', path: '/nurse/reports', portalId: 'patient-care', submoduleSlug: 'nurse-reports', icon: FileBarChart2 },
    ],
  },
  RECEPTION: {
    key: 'RECEPTION',
    slug: 'reception',
    name: 'Reception / Front Desk Portal',
    shortName: 'Reception',
    icon: ClipboardList,
    loginPath: '/reception/login',
    dashboardPath: '/reception/dashboard',
    description: 'Front desk operations for registration, token queues, OPD appointments, admissions, and discharges.',
    accentBg: 'bg-[#2563EB]',
    accentText: 'text-[#2563EB]',
    badgeTone: 'brand',
    loginAllowedRoles: [USER_ROLES.RECEPTIONIST],
    routeAllowedRoles: [USER_ROLES.RECEPTIONIST],
    navItems: [
      { slug: 'dashboard', label: 'Dashboard', path: '/reception/dashboard', icon: LayoutDashboard },
      { slug: 'registration', label: 'Patient Registration', path: '/reception/registration', portalId: 'patient-care', submoduleSlug: 'reception-registration', icon: UserPlus },
      { slug: 'patient-search', label: 'Patient Search & Records', path: '/reception/patient-search', portalId: 'patient-care', submoduleSlug: 'reception-search', icon: Users },
      { slug: 'walk-in', label: 'Walk-in Intake', path: '/reception/walk-in', portalId: 'patient-care', submoduleSlug: 'reception-walkin', icon: UserCheck },
      { slug: 'appointments', label: 'Appointments', path: '/reception/appointments', portalId: 'patient-care', submoduleSlug: 'reception-appointments', icon: Calendar },
      { slug: 'check-in', label: 'Patient Check-in', path: '/reception/check-in', portalId: 'patient-care', submoduleSlug: 'reception-checkin', icon: FileCheck2 },
      { slug: 'token-queue', label: 'Live Token Queue', path: '/reception/token-queue', portalId: 'patient-care', submoduleSlug: 'reception-queue', icon: ClipboardList },
      { slug: 'admissions', label: 'Admissions & Beds', path: '/reception/admissions', portalId: 'patient-care', submoduleSlug: 'reception-admissions', icon: BedDouble },
      { slug: 'discharges', label: 'Discharge Coordination', path: '/reception/discharges', portalId: 'patient-care', submoduleSlug: 'reception-discharges', icon: RefreshCcw },
      { slug: 'emergency', label: 'Emergency Registration', path: '/reception/emergency', portalId: 'patient-care', submoduleSlug: 'reception-emergency', icon: HeartPulse },
      { slug: 'doctor-availability', label: 'Doctor Availability', path: '/reception/doctor-availability', portalId: 'patient-doctor-services', submoduleSlug: 'reception-doctors', icon: Stethoscope },
      { slug: 'reports', label: 'Reception Reports', path: '/reception/reports', portalId: 'patient-care', submoduleSlug: 'reception-reports', icon: FileBarChart2 },
    ],
  },
  BILLING: {
    key: 'BILLING',
    slug: 'billing',
    name: 'Billing & Finance Portal',
    shortName: 'Billing & Finance',
    icon: Receipt,
    loginPath: '/billing/login',
    dashboardPath: '/billing/dashboard',
    description: 'Patient invoicing, multi-mode payments, TPA insurance claims, refunds, and financial reports.',
    accentBg: 'bg-[#B45309]',
    accentText: 'text-[#B45309]',
    badgeTone: 'amber',
    loginAllowedRoles: [USER_ROLES.BILLING_STAFF, USER_ROLES.ACCOUNTANT],
    routeAllowedRoles: [USER_ROLES.BILLING_STAFF, USER_ROLES.ACCOUNTANT, USER_ROLES.INSURANCE_MANAGER],
    navItems: [
      { slug: 'dashboard', label: 'Finance Dashboard', path: '/billing/dashboard', icon: LayoutDashboard },
      { slug: 'patient-billing', label: 'Patient Billing', path: '/billing/patient-billing', portalId: 'finance-insurance', submoduleSlug: 'billing-patients', icon: Users },
      { slug: 'invoices', label: 'Invoices & PDF', path: '/billing/invoices', portalId: 'finance-insurance', submoduleSlug: 'billing-invoices', icon: Receipt },
      { slug: 'service-charges', label: 'Service Charges', path: '/billing/service-charges', portalId: 'finance-insurance', submoduleSlug: 'billing-services', icon: Tag },
      { slug: 'payments', label: 'Payments', path: '/billing/payments', portalId: 'finance-insurance', submoduleSlug: 'billing-payments', icon: CreditCard },
      { slug: 'receipts', label: 'Receipts', path: '/billing/receipts', portalId: 'finance-insurance', submoduleSlug: 'billing-receipts', icon: FileCheck2 },
      { slug: 'insurance', label: 'Insurance & Claims', path: '/billing/insurance', portalId: 'finance-insurance', submoduleSlug: 'billing-insurance', icon: ShieldCheck },
      { slug: 'refunds', label: 'Refunds', path: '/billing/refunds', portalId: 'finance-insurance', submoduleSlug: 'billing-refunds', icon: RefreshCcw },
      { slug: 'discounts-tax', label: 'Discounts & Tax', path: '/billing/discounts-tax', portalId: 'finance-insurance', submoduleSlug: 'billing-tax', icon: Percent },
      { slug: 'expenses', label: 'Hospital Expenses', path: '/billing/expenses', portalId: 'finance-insurance', submoduleSlug: 'billing-expenses', icon: Wallet },
      { slug: 'reports', label: 'Financial Reports', path: '/billing/reports', portalId: 'finance-insurance', submoduleSlug: 'billing-reports', icon: FileBarChart2 },
    ],
  },
  PATIENT: {
    key: 'PATIENT',
    slug: 'patient',
    name: 'Patient Portal',
    shortName: 'Patient',
    icon: UserCheck,
    loginPath: '/patient/login',
    dashboardPath: '/patient/dashboard',
    description: 'Self-service portal for appointments, live token status, prescriptions, lab reports, and bills.',
    accentBg: 'bg-[#0284C7]',
    accentText: 'text-[#0284C7]',
    badgeTone: 'teal',
    loginAllowedRoles: [USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT],
    routeAllowedRoles: [USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT],
    navItems: [
      { slug: 'dashboard', label: 'Dashboard', path: '/patient/dashboard', icon: LayoutDashboard },
      { slug: 'profile', label: 'My Profile', path: '/patient/profile', portalId: 'patient-doctor-services', submoduleSlug: 'patient-portal', icon: UserCog },
      { slug: 'appointments', label: 'Appointments', path: '/patient/appointments', portalId: 'patient-doctor-services', submoduleSlug: 'appointment-booking', icon: Calendar },
      { slug: 'queue', label: 'Live Token & Queue', path: '/patient/queue', portalId: 'patient-doctor-services', submoduleSlug: 'patient-queue', icon: ClipboardList },
      { slug: 'medical-records', label: 'Medical Records', path: '/patient/medical-records', portalId: 'patient-doctor-services', submoduleSlug: 'pds-medical-history', icon: FileText },
      { slug: 'prescriptions', label: 'Prescriptions', path: '/patient/prescriptions', portalId: 'patient-doctor-services', submoduleSlug: 'electronic-prescriptions', icon: Pill },
      { slug: 'reports', label: 'Lab & Radiology Reports', path: '/patient/reports', portalId: 'patient-doctor-services', submoduleSlug: 'laboratory-reports', icon: FlaskConical },
      { slug: 'bills', label: 'Bills & Payments', path: '/patient/bills', portalId: 'patient-doctor-services', submoduleSlug: 'online-payments', icon: Receipt },
      { slug: 'notifications', label: 'Notifications & Feedback', path: '/patient/notifications', portalId: 'patient-doctor-services', submoduleSlug: 'patient-notifications', icon: Bell },
    ],
  },
};

export const ROLE_PORTAL_LIST = Object.values(ROLE_PORTALS);

export function getPortalConfigFromPath(pathname = '') {
  return ROLE_PORTAL_LIST.find((p) => pathname.startsWith(`/${p.slug}`)) || null;
}

export function getRolePortalByRole(role) {
  switch (role) {
    case USER_ROLES.SUPER_ADMIN:
    case USER_ROLES.HOSPITAL_ADMIN:
    case USER_ROLES.BRANCH_ADMIN:
      return ROLE_PORTALS.SUPER_ADMIN;
    case USER_ROLES.DOCTOR:
      return ROLE_PORTALS.DOCTOR;
    case USER_ROLES.NURSE:
      return ROLE_PORTALS.NURSE;
    case USER_ROLES.RECEPTIONIST:
      return ROLE_PORTALS.RECEPTION;
    case USER_ROLES.BILLING_STAFF:
    case USER_ROLES.ACCOUNTANT:
    case USER_ROLES.INSURANCE_MANAGER:
      return ROLE_PORTALS.BILLING;
    case USER_ROLES.PATIENT:
    case USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT:
      return ROLE_PORTALS.PATIENT;
    default:
      return null;
  }
}
