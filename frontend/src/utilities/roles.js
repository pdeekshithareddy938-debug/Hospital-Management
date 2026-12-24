export const USER_ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  HOSPITAL_ADMIN: 'HOSPITAL_ADMIN',
  BRANCH_ADMIN: 'BRANCH_ADMIN',
  DOCTOR: 'DOCTOR',
  NURSE: 'NURSE',
  RECEPTIONIST: 'RECEPTIONIST',
  LAB_TECHNICIAN: 'LAB_TECHNICIAN',
  RADIOLOGIST: 'RADIOLOGIST',
  PHARMACIST: 'PHARMACIST',
  ACCOUNTANT: 'ACCOUNTANT',
  BILLING_STAFF: 'BILLING_STAFF',
  HR_MANAGER: 'HR_MANAGER',
  INVENTORY_MANAGER: 'INVENTORY_MANAGER',
  INSURANCE_MANAGER: 'INSURANCE_MANAGER',
  BLOOD_BANK_TECHNICIAN: 'BLOOD_BANK_TECHNICIAN',
  DIETICIAN: 'DIETICIAN',
  MAINTENANCE_MANAGER: 'MAINTENANCE_MANAGER',
  AMBULANCE_MANAGER: 'AMBULANCE_MANAGER',
  OT_MANAGER: 'OT_MANAGER',
  MEDICAL_RECORDS_OFFICER: 'MEDICAL_RECORDS_OFFICER',
  QUALITY_MANAGER: 'QUALITY_MANAGER',
  PATIENT: 'PATIENT',
  AUTHORIZED_PATIENT_ATTENDANT: 'AUTHORIZED_PATIENT_ATTENDANT',
};

export const ROLE_META = {
  SUPER_ADMIN: { label: 'Super Administrator', department: 'Enterprise Governance', tone: 'brand' },
  HOSPITAL_ADMIN: { label: 'Hospital Administrator', department: 'Central Hospital Administration', tone: 'brand' },
  BRANCH_ADMIN: { label: 'Branch Administrator', department: 'Branch Operations', tone: 'teal' },
  DOCTOR: { label: 'Doctor', department: 'Medical Staff & OPD/IPD', tone: 'teal' },
  NURSE: { label: 'Nurse', department: 'Nursing & Critical Care', tone: 'teal' },
  RECEPTIONIST: { label: 'Receptionist', department: 'Front Desk & Triage', tone: 'brand' },
  LAB_TECHNICIAN: { label: 'Lab Technician', department: 'Pathology & Diagnostics', tone: 'brand' },
  RADIOLOGIST: { label: 'Radiologist', department: 'Radiology & Imaging', tone: 'brand' },
  PHARMACIST: { label: 'Pharmacist', department: 'Clinical Pharmacy', tone: 'teal' },
  ACCOUNTANT: { label: 'Accountant', department: 'Billing & Finance', tone: 'amber' },
  BILLING_STAFF: { label: 'Billing Staff', department: 'Patient Billing & Collections', tone: 'amber' },
  HR_MANAGER: { label: 'HR Manager', department: 'Human Resources & Payroll', tone: 'brand' },
  INVENTORY_MANAGER: { label: 'Inventory Manager', department: 'Supply Chain & Procurement', tone: 'amber' },
  INSURANCE_MANAGER: { label: 'Insurance Manager', department: 'TPA & Claims Desk', tone: 'amber' },
  BLOOD_BANK_TECHNICIAN: { label: 'Blood Bank Technician', department: 'Blood Bank & Transfusion', tone: 'rose' },
  DIETICIAN: { label: 'Dietician', department: 'Clinical Nutrition & Kitchen', tone: 'teal' },
  MAINTENANCE_MANAGER: { label: 'Maintenance Manager', department: 'Facilities & Biomedical', tone: 'amber' },
  AMBULANCE_MANAGER: { label: 'Ambulance Manager', department: 'Emergency Fleet Dispatch', tone: 'rose' },
  OT_MANAGER: { label: 'OT Manager', department: 'Operation Theatre & CSSD', tone: 'brand' },
  MEDICAL_RECORDS_OFFICER: { label: 'Medical Records Officer', department: 'EMR, Coding & Audit', tone: 'neutral' },
  QUALITY_MANAGER: { label: 'Quality Manager', department: 'NABH, Infection & Experience', tone: 'teal' },
  PATIENT: { label: 'Patient', department: 'Patient Self Portal', tone: 'neutral' },
  AUTHORIZED_PATIENT_ATTENDANT: { label: 'Authorized Patient Attendant', department: 'Authorized Family Portal', tone: 'neutral' },
};

export function hasRoleAccess(userRole, allowedRoles = []) {
  if (!userRole) return false;
  if (userRole === USER_ROLES.SUPER_ADMIN) return true;
  if (!allowedRoles || allowedRoles.length === 0) return true;
  return allowedRoles.includes(userRole);
}

export function getDefaultPortalPath(role) {
  switch (role) {
    case USER_ROLES.SUPER_ADMIN:
      return '/super-admin/dashboard';
    case USER_ROLES.DOCTOR:
      return '/doctor/dashboard';
    case USER_ROLES.NURSE:
      return '/nurse/dashboard';
    case USER_ROLES.RECEPTIONIST:
      return '/reception/dashboard';
    case USER_ROLES.BILLING_STAFF:
    case USER_ROLES.ACCOUNTANT:
      return '/billing/dashboard';
    case USER_ROLES.PATIENT:
      return '/patient/dashboard';
    case USER_ROLES.HOSPITAL_ADMIN:
    case USER_ROLES.BRANCH_ADMIN:
    case USER_ROLES.HR_MANAGER:
      return '/erp/portal/administration/hospital-dashboard';
    case USER_ROLES.LAB_TECHNICIAN:
    case USER_ROLES.RADIOLOGIST:
    case USER_ROLES.BLOOD_BANK_TECHNICIAN:
    case USER_ROLES.MEDICAL_RECORDS_OFFICER:
      return '/erp/portal/diagnostics-clinical/diagnostics-dashboard';
    case USER_ROLES.PHARMACIST:
      return '/erp/portal/pharmacy-inventory/pharmacy-dashboard';
    case USER_ROLES.INVENTORY_MANAGER:
      return '/erp/portal/pharmacy-inventory/inventory-management';
    case USER_ROLES.INSURANCE_MANAGER:
      return '/erp/portal/finance-insurance/finance-dashboard';
    case USER_ROLES.DIETICIAN:
    case USER_ROLES.MAINTENANCE_MANAGER:
    case USER_ROLES.AMBULANCE_MANAGER:
    case USER_ROLES.OT_MANAGER:
      return '/erp/portal/hospital-operations/operations-dashboard';
    case USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT:
      return '/erp/portal/patient-doctor-services/services-overview';
    case USER_ROLES.QUALITY_MANAGER:
      return '/erp/portal/analytics-intelligence/hospital-command-center';
    default:
      return '/erp/portal/patient-doctor-services/services-overview';
  }
}

export function getPortalLoginPath(role) {
  switch (role) {
    case USER_ROLES.SUPER_ADMIN:
    case USER_ROLES.HOSPITAL_ADMIN:
    case USER_ROLES.BRANCH_ADMIN:
      return '/super-admin/login';
    case USER_ROLES.DOCTOR:
      return '/doctor/login';
    case USER_ROLES.NURSE:
      return '/nurse/login';
    case USER_ROLES.RECEPTIONIST:
      return '/reception/login';
    case USER_ROLES.BILLING_STAFF:
    case USER_ROLES.ACCOUNTANT:
      return '/billing/login';
    case USER_ROLES.PATIENT:
    case USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT:
      return '/patient/login';
    default:
      return '/login';
  }
}
