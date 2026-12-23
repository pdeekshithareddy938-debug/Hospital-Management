import { USER_ROLES } from './roles';

const ALL = Object.values(USER_ROLES);
const ADMIN_ROLES = [USER_ROLES.SUPER_ADMIN, USER_ROLES.HOSPITAL_ADMIN, USER_ROLES.BRANCH_ADMIN];
const CLINICAL_ROLES = [...ADMIN_ROLES, USER_ROLES.DOCTOR, USER_ROLES.NURSE];

export const ERP_NAVIGATION = [
  {
    group: 'COMMAND & ANALYTICS',
    items: [
      { id: 'dashboard', label: 'Command Center', path: '/erp/dashboard', allowedRoles: ALL },
      { id: 'ai-intelligence', label: 'AI Intelligence', path: '/erp/ai-intelligence', allowedRoles: [...ADMIN_ROLES, USER_ROLES.QUALITY_MANAGER] },
      { id: 'reports', label: 'Reports & Exports', path: '/erp/reports', allowedRoles: [...ADMIN_ROLES, USER_ROLES.ACCOUNTANT, USER_ROLES.QUALITY_MANAGER, USER_ROLES.MEDICAL_RECORDS_OFFICER] },
    ],
  },
  {
    group: 'PATIENT & CLINICAL',
    items: [
      { id: 'patients', label: 'Patients & MRN', path: '/erp/patients', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST, USER_ROLES.MEDICAL_RECORDS_OFFICER] },
      { id: 'appointments', label: 'Appointments', path: '/erp/appointments', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT] },
      { id: 'opd', label: 'OPD Consultations', path: '/erp/opd', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST] },
      { id: 'ipd', label: 'IPD Admissions', path: '/erp/ipd', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST] },
      { id: 'emergency', label: 'Emergency & Triage', path: '/erp/emergency', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST, USER_ROLES.AMBULANCE_MANAGER] },
      { id: 'beds-wards', label: 'Beds & Wards', path: '/erp/beds-wards', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RECEPTIONIST, USER_ROLES.MAINTENANCE_MANAGER] },
      { id: 'icu', label: 'ICU Critical Care', path: '/erp/module/icu', allowedRoles: CLINICAL_ROLES },
      { id: 'operation-theatre', label: 'Operation Theatre', path: '/erp/operation-theatre', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.OT_MANAGER] },
    ],
  },
  {
    group: 'DIAGNOSTICS & PHARMACY',
    items: [
      { id: 'laboratory', label: 'Laboratory (LIS)', path: '/erp/laboratory', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.LAB_TECHNICIAN] },
      { id: 'radiology', label: 'Radiology & PACS', path: '/erp/radiology', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.RADIOLOGIST] },
      { id: 'pharmacy', label: 'Pharmacy & Batches', path: '/erp/pharmacy', allowedRoles: [...ADMIN_ROLES, USER_ROLES.PHARMACIST, USER_ROLES.DOCTOR] },
      { id: 'blood-bank', label: 'Blood Bank', path: '/erp/blood-bank', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.BLOOD_BANK_TECHNICIAN] },
    ],
  },
  {
    group: 'FINANCE & ADMINISTRATION',
    items: [
      { id: 'billing', label: 'Billing & Payments', path: '/erp/billing', allowedRoles: [...ADMIN_ROLES, USER_ROLES.ACCOUNTANT, USER_ROLES.RECEPTIONIST, USER_ROLES.INSURANCE_MANAGER, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT] },
      { id: 'insurance', label: 'Insurance & TPA', path: '/erp/insurance', allowedRoles: [...ADMIN_ROLES, USER_ROLES.INSURANCE_MANAGER, USER_ROLES.ACCOUNTANT] },
      { id: 'admin', label: 'Hospital & Branches', path: '/erp/admin', allowedRoles: [...ADMIN_ROLES, USER_ROLES.HR_MANAGER, USER_ROLES.MEDICAL_RECORDS_OFFICER, USER_ROLES.QUALITY_MANAGER] },
      { id: 'hr-payroll', label: 'HR & Payroll', path: '/erp/module/hr-payroll', allowedRoles: [...ADMIN_ROLES, USER_ROLES.HR_MANAGER, USER_ROLES.ACCOUNTANT] },
      { id: 'inventory', label: 'Inventory & Procurement', path: '/erp/module/inventory', allowedRoles: [...ADMIN_ROLES, USER_ROLES.INVENTORY_MANAGER, USER_ROLES.PHARMACIST] },
      { id: 'ambulance', label: 'Ambulance Fleet', path: '/erp/ambulance', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.AMBULANCE_MANAGER, USER_ROLES.RECEPTIONIST] },
    ],
  },
  {
    group: 'SPECIALTY & SUPPORT',
    items: [
      { id: 'patient-portal', label: 'Patient & Family Portal', path: '/erp/patient-portal', allowedRoles: [...ADMIN_ROLES, USER_ROLES.PATIENT, USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT] },
      { id: 'dietary', label: 'Dietary & Kitchen', path: '/erp/module/dietary', allowedRoles: [...ADMIN_ROLES, USER_ROLES.DIETICIAN, USER_ROLES.NURSE] },
      { id: 'cssd', label: 'CSSD & Sterilization', path: '/erp/module/cssd', allowedRoles: [...ADMIN_ROLES, USER_ROLES.OT_MANAGER, USER_ROLES.QUALITY_MANAGER] },
      { id: 'biomedical', label: 'Biomedical & Maintenance', path: '/erp/module/biomedical', allowedRoles: [...ADMIN_ROLES, USER_ROLES.MAINTENANCE_MANAGER, USER_ROLES.INVENTORY_MANAGER] },
      { id: 'housekeeping', label: 'Housekeeping & Laundry', path: '/erp/module/housekeeping', allowedRoles: [...ADMIN_ROLES, USER_ROLES.MAINTENANCE_MANAGER, USER_ROLES.NURSE] },
      { id: 'quality-nabh', label: 'Quality, NABH & Infection', path: '/erp/module/quality-nabh', allowedRoles: [...ADMIN_ROLES, USER_ROLES.QUALITY_MANAGER, USER_ROLES.MEDICAL_RECORDS_OFFICER] },
      { id: 'medical-records', label: 'Medical Records & Coding', path: '/erp/module/medical-records', allowedRoles: [...ADMIN_ROLES, USER_ROLES.MEDICAL_RECORDS_OFFICER, USER_ROLES.DOCTOR] },
      { id: 'specialty-clinics', label: 'Specialty Clinics Hub', path: '/erp/specialty-hub', allowedRoles: [...CLINICAL_ROLES, USER_ROLES.QUALITY_MANAGER] },
    ],
  },
];

export const SPECIALTY_MODULES = [
  { slug: 'telemedicine', name: 'Telemedicine Consultations', category: 'Clinical Outreach', description: 'Remote video follow-up schedules, e-consent, and digital summary dispatch.' },
  { slug: 'physiotherapy', name: 'Physiotherapy & Rehabilitation', category: 'Therapy', description: 'Mobility recovery plans, session logs, and functional outcome scores.' },
  { slug: 'dialysis', name: 'Dialysis Unit', category: 'Renal Care', description: 'Hemodialysis chair slots, pre/post weight tracking, and machine sanitization.' },
  { slug: 'oncology', name: 'Oncology & Daycare Chemo', category: 'Super-Specialty', description: 'Protocol cycles, tumor board notes, and infusion chair scheduling.' },
  { slug: 'cardiology', name: 'Cardiology & Cath Lab', category: 'Super-Specialty', description: 'Echo, TMT, angiography prep, and cardiac rehabilitation tracking.' },
  { slug: 'dental', name: 'Dental Management', category: 'Specialty Clinic', description: 'Dental charting, periodontal procedures, and prosthetic lab orders.' },
  { slug: 'endoscopy', name: 'Endoscopy Suite', category: 'Diagnostics', description: 'GI/bronchoscopy suite prep, scope reprocessing log, and reporting.' },
  { slug: 'vaccination', name: 'Vaccination & Immunization', category: 'Preventive Care', description: 'Cold-chain lot tracking, pediatric/adult schedules, and certificates.' },
  { slug: 'clinical-research', name: 'Clinical Research & Trials', category: 'Academic', description: 'IRB ethics approvals, trial cohort tracking, and adverse event logging.' },
  { slug: 'social-work', name: 'Medical Social Work', category: 'Patient Support', description: 'Indigent care assessment, NGO coordination, and counseling logs.' },
  { slug: 'medical-waste', name: 'Biomedical Waste Management', category: 'Compliance', description: 'Color-coded bag weights, manifest handover, and pollution board logs.' },
  { slug: 'mortuary', name: 'Mortuary Management', category: 'Support', description: 'Chamber occupancy, death certificate verification, and release registry.' },
  { slug: 'vendor-management', name: 'Vendor & Contract Management', category: 'Operations', description: 'AMC/CMC contracts, supplier ratings, and SLA compliance.' },
  { slug: 'referral-management', name: 'Referral & Outreach Desk', category: 'Growth', description: 'External physician referrals, camp conversions, and follow-up tracking.' },
  { slug: 'patient-experience', name: 'Patient Experience & Grievance', category: 'Quality', description: 'NPS surveys, service recovery tickets, and resolution SLAs.' },
];
