import { useParams } from 'react-router-dom';
import { getSubmodule } from '../utilities/portalRegistry';
import { useAuth } from '../context/AuthContext';
import { hasRoleAccess } from '../utilities/roles';
import { Card } from '../components/ui';
import { PortalDashboardView } from './PortalDashboardView';
import { PatientsModule } from './PatientsModule';
import { AppointmentsOpdModule } from './AppointmentsOpdModule';
import { BedsIpdEmergencyModule } from './BedsIpdEmergencyModule';
import { DischargeWorkflowModule } from './DischargeWorkflowModule';
import { DiagnosticsPharmacyModule } from './DiagnosticsPharmacyModule';
import { BillingInsuranceModule } from './BillingInsuranceModule';
import {
  AdminConsoleModule,
  AiIntelligenceModule,
  DedicatedOpsModule,
  PatientPortalModule,
  ReportsExportsModule,
} from './AdminAiReportsModule';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';
import { UserManagementModule } from './UserManagementModule';
import { StaffManagementModule } from './superadmin/StaffManagementModule';
import { DepartmentManagementModule } from './superadmin/DepartmentManagementModule';
import { WardBedAdminModule } from './superadmin/WardBedAdminModule';
import { PharmacyInventoryAdminModule } from './superadmin/PharmacyInventoryAdminModule';
import { LabAdminOverviewModule, FinanceAdminOverviewModule } from './superadmin/LabFinanceAdminModules';
import { AdminReportsModule, NotificationsAuditModule, HospitalSettingsModule } from './superadmin/ReportsAuditSettingsModules';
import { ReceptionRegistrationSearchModule } from './reception/ReceptionRegistrationSearchModule';
import { ReceptionAppointmentsCheckInModule } from './reception/ReceptionAppointmentsCheckInModule';
import { ReceptionQueueDisplayModule } from './reception/ReceptionQueueDisplayModule';
import { ReceptionAdmissionsModule, ReceptionEmergencyModule, ReceptionDoctorReportsModule } from './reception/ReceptionOperationsModules';
import { NursePatientAssessmentModule } from './nurse/NursePatientAssessmentModule';
import { NurseVitalsModule, NurseMedicationAdminModule } from './nurse/NurseVitalsMarModules';
import { NurseCarePlansModule, NurseDoctorInstructionsModule, NurseTasksScheduleModule } from './nurse/NurseCarePlansInstructionsModules';
import {
  NurseWardBedOverviewModule,
  NurseShiftHandoverModule,
  NurseEmergencyAlertsModule,
  NurseNotificationsModule,
  NurseReportsModule,
} from './nurse/NurseWardShiftReportsModules';
import {
  BillingPatientLookupModule,
  BillingInvoicesModule,
  BillingServiceCatalogModule,
} from './billing/BillingPatientsInvoicesModule';
import { BillingPaymentsModule, BillingReceiptsModule } from './billing/BillingPaymentsReceiptsModule';
import { BillingInsuranceModule as BillingTpaInsuranceModule, BillingRefundsModule } from './billing/BillingInsuranceRefundsModule';
import {
  BillingTaxDiscountsModule,
  BillingExpensesModule,
  BillingReportsModule,
} from './billing/BillingTaxExpensesReportsModule';
import {
  PatientProfileModule,
  PatientAppointmentsQueueModule,
} from './patient/PatientProfileBookingQueueModule';
import {
  PatientMedicalRecordsModule,
  PatientPrescriptionsModule,
  PatientDiagnosticsReportsModule,
  PatientBillingPortalModule,
  PatientNotificationsModule,
} from './patient/PatientRecordsPrescriptionsReportsModule';
import { PharmacyWorkspaceHub } from './pharmacy/PharmacyProcurementReturnsReportsModule';
import { DiagnosticsWorkspaceHub } from './diagnostics/DiagnosticsReportsWorkspaceHub';
import { InventoryWorkspaceHub } from './inventory/InventoryReportsWorkspaceHub';
import { DoctorClinicalModule } from './DoctorClinicalModule';
import { UniversalSubmoduleLedger } from './UniversalSubmoduleLedger';
import { USER_ROLES } from '../utilities/roles';

export function SubmoduleRouter({ portalIdOverride, submoduleSlugOverride } = {}) {
  const { portalId: paramPortalId, submoduleSlug: paramSlug } = useParams();
  const portalId = portalIdOverride || paramPortalId;
  const submoduleSlug = submoduleSlugOverride || paramSlug;
  const { user } = useAuth();
  const { portal, submodule } = getSubmodule(portalId, submoduleSlug);
  const isSuperAdmin = user?.role === USER_ROLES.SUPER_ADMIN || user?.role === USER_ROLES.HOSPITAL_ADMIN;
  const isPatientPortalUser = user?.role === USER_ROLES.PATIENT || user?.role === USER_ROLES.AUTHORIZED_PATIENT_ATTENDANT;

  if (!hasRoleAccess(user?.role, portal.allowedRoles)) {
    return <UnauthorizedPage />;
  }

  if (submodule.slug === 'user-management') {
    return <UserManagementModule />;
  }
  if (isSuperAdmin) {
    if (submodule.slug === 'staff-management') return <StaffManagementModule />;
    if (submodule.slug === 'department-management') return <DepartmentManagementModule />;
    if (submodule.slug === 'ward-management') return <WardBedAdminModule view="wards" />;
    if (submodule.slug === 'bed-allocation') return <WardBedAdminModule view="beds" />;
    if (submodule.slug === 'medicine-dispensing') return <PharmacyInventoryAdminModule defaultTab="pharmacy" />;
    if (submodule.slug === 'inventory-management') return <PharmacyInventoryAdminModule defaultTab="inventory" />;
    if (submodule.slug === 'laboratory-management') return <LabAdminOverviewModule />;
    if (submodule.slug === 'patient-billing') return <FinanceAdminOverviewModule />;
    if (submodule.slug === 'automated-reports') return <AdminReportsModule />;
    if (submodule.slug === 'notification-management') return <NotificationsAuditModule defaultTab="notifications" />;
    if (submodule.slug === 'audit-logs') return <NotificationsAuditModule defaultTab="audit" />;
    if (submodule.slug === 'system-settings') return <HospitalSettingsModule />;
  }

  // Phase 6 Dedicated Reception / Front Desk Submodules
  if (submoduleSlug === 'reception-registration') return <ReceptionRegistrationSearchModule mode="registration" />;
  if (submoduleSlug === 'reception-search') return <ReceptionRegistrationSearchModule mode="search" />;
  if (submoduleSlug === 'reception-walkin') return <ReceptionAppointmentsCheckInModule mode="walk-in" />;
  if (submoduleSlug === 'reception-appointments') return <ReceptionAppointmentsCheckInModule mode="appointments" />;
  if (submoduleSlug === 'reception-checkin') return <ReceptionAppointmentsCheckInModule mode="check-in" />;
  if (submoduleSlug === 'reception-queue') return <ReceptionQueueDisplayModule />;
  if (submoduleSlug === 'reception-admissions') return <ReceptionAdmissionsModule defaultTab="admissions" />;
  if (submoduleSlug === 'reception-discharges') return <ReceptionAdmissionsModule defaultTab="discharges" />;
  if (submoduleSlug === 'reception-emergency') return <ReceptionEmergencyModule />;
  if (submoduleSlug === 'reception-doctors') return <ReceptionDoctorReportsModule mode="doctors" />;
  if (submoduleSlug === 'reception-reports') return <ReceptionDoctorReportsModule mode="reports" />;

  // Phase 8 Dedicated Nurse Portal Submodules
  if (submoduleSlug === 'nurse-patients') return <NursePatientAssessmentModule mode="patients" />;
  if (submoduleSlug === 'nurse-vitals') return <NurseVitalsModule />;
  if (submoduleSlug === 'nurse-medications') return <NurseMedicationAdminModule />;
  if (submoduleSlug === 'nurse-care-plans') return <NurseCarePlansModule />;
  if (submoduleSlug === 'nurse-instructions') return <NurseDoctorInstructionsModule />;
  if (submoduleSlug === 'nurse-wards') return <NurseWardBedOverviewModule />;
  if (submoduleSlug === 'nurse-tasks') return <NurseTasksScheduleModule />;
  if (submoduleSlug === 'nurse-handovers') return <NurseShiftHandoverModule />;
  if (submoduleSlug === 'nurse-emergencies') return <NurseEmergencyAlertsModule />;
  if (submoduleSlug === 'nurse-admission-discharge') return <NursePatientAssessmentModule mode="discharge-support" />;
  if (submoduleSlug === 'nurse-notifications') return <NurseNotificationsModule />;
  if (submoduleSlug === 'nurse-reports') return <NurseReportsModule />;

  // Phase 9 Dedicated Billing & Finance Submodules
  if (submoduleSlug === 'billing-patients') return <BillingPatientLookupModule />;
  if (submoduleSlug === 'billing-invoices') return <BillingInvoicesModule />;
  if (submoduleSlug === 'billing-services') return <BillingServiceCatalogModule />;
  if (submoduleSlug === 'billing-payments') return <BillingPaymentsModule />;
  if (submoduleSlug === 'billing-receipts') return <BillingReceiptsModule />;
  if (submoduleSlug === 'billing-insurance') return <BillingTpaInsuranceModule />;
  if (submoduleSlug === 'billing-refunds') return <BillingRefundsModule />;
  if (submoduleSlug === 'billing-tax') return <BillingTaxDiscountsModule />;
  if (submoduleSlug === 'billing-expenses') return <BillingExpensesModule />;
  if (submoduleSlug === 'billing-reports') return <BillingReportsModule />;

  // Phase 10 Dedicated Patient Portal Submodules
  if (isPatientPortalUser) {
    if (submoduleSlug === 'patient-portal') return <PatientProfileModule />;
    if (submoduleSlug === 'appointment-booking') return <PatientAppointmentsQueueModule mode="appointments" />;
    if (submoduleSlug === 'patient-queue') return <PatientAppointmentsQueueModule mode="queue" />;
    if (submoduleSlug === 'pds-medical-history') return <PatientMedicalRecordsModule />;
    if (submoduleSlug === 'electronic-prescriptions') return <PatientPrescriptionsModule />;
    if (submoduleSlug === 'laboratory-reports') return <PatientDiagnosticsReportsModule />;
    if (submoduleSlug === 'online-payments') return <PatientBillingPortalModule />;
    if (submoduleSlug === 'patient-notifications') return <PatientNotificationsModule />;
  }

  // Dedicated Doctor Clinical & EHR Submodules
  if (submodule.slug === 'prescription-management') return <DoctorClinicalModule mode="prescriptions" />;
  if (submodule.slug === 'diagnosis-management' || submodule.slug === 'treatment-plans') {
    return <DoctorClinicalModule mode="diagnosis" />;
  }
  if (submodule.slug === 'medical-records') return <DoctorClinicalModule mode="medical-records" />;

  if (portal.id === 'pharmacy-inventory') {
    if (submodule.slug === 'pharmacy-dashboard') return <PharmacyWorkspaceHub initialTab="dashboard" />;
    if (submodule.slug === 'medicine-catalogue') return <PharmacyWorkspaceHub initialTab="medicines" />;
    if (submodule.slug === 'medicine-categories') return <PharmacyWorkspaceHub initialTab="medicines" />;
    if (submodule.slug === 'prescription-processing' || submodule.slug === 'medicine-dispensing') return <PharmacyWorkspaceHub initialTab="prescriptions" />;
    if (submodule.slug === 'batch-management') return <PharmacyWorkspaceHub initialTab="batches" />;
    if (submodule.slug === 'expiry-management' || submodule.slug === 'low-stock-alerts') return <PharmacyWorkspaceHub initialTab="alerts" />;
    if (submodule.slug === 'pharmacy-stock') return <PharmacyWorkspaceHub initialTab="stock" />;
    if (submodule.slug === 'pharmacy-returns') return <PharmacyWorkspaceHub initialTab="returns" />;
    if (submodule.slug === 'supplier-management' || submodule.slug === 'vendor-management') {
      return <InventoryWorkspaceHub initialTab="suppliers" />;
    }
    if (['purchase-requests', 'purchase-orders', 'goods-receiving'].includes(submodule.slug)) {
      return <InventoryWorkspaceHub initialTab="procurement-grn" />;
    }
    if (['inventory-management', 'medical-inventory', 'non-medical-inventory', 'stock-audits'].includes(submodule.slug)) {
      return <InventoryWorkspaceHub initialTab="items-batches" />;
    }
    if (submodule.slug === 'stock-transfers') {
      return <InventoryWorkspaceHub initialTab="dept-stock" />;
    }
    if (['equipment-management', 'biomedical-engineering', 'equipment-maintenance', 'equipment-calibration'].includes(submodule.slug)) {
      return <InventoryWorkspaceHub initialTab="invoices-assets" />;
    }
    if (submodule.slug === 'procurement-reports') return <InventoryWorkspaceHub initialTab="reports" />;
  }

  if (portal.id === 'diagnostics-clinical') {
    if (submodule.slug === 'diagnostics-dashboard') return <DiagnosticsWorkspaceHub initialTab="lab-dashboard" />;
    if (['laboratory-management', 'test-orders', 'sample-collection', 'sample-tracking', 'laboratory-results', 'result-verification'].includes(submodule.slug)) {
      return <DiagnosticsWorkspaceHub initialTab="lab-orders" />;
    }
    if (submodule.slug === 'test-catalogue') return <DiagnosticsWorkspaceHub initialTab="lab-catalog" />;
    if (['radiology-management', 'radiology-reports'].includes(submodule.slug)) {
      return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" />;
    }
    if (submodule.slug === 'x-ray') return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" modalityPreset="XRAY" />;
    if (submodule.slug === 'ct-scan') return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" modalityPreset="CT" />;
    if (submodule.slug === 'mri') return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" modalityPreset="MRI" />;
    if (submodule.slug === 'ultrasound') return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" modalityPreset="ULTRASOUND" />;
  }

  switch (submodule.engine) {
    case 'portal-dashboard':
      return <PortalDashboardView portal={portal} />;
    case 'patients':
      return <PatientsModule />;
    case 'appointments':
      return <AppointmentsOpdModule mode="appointments" />;
    case 'opd':
      return <AppointmentsOpdModule mode="opd" />;
    case 'ipd':
      return <BedsIpdEmergencyModule view="ipd" />;
    case 'discharge':
      return <DischargeWorkflowModule />;
    case 'beds':
      return <BedsIpdEmergencyModule view="beds" />;
    case 'emergency':
      return <BedsIpdEmergencyModule view="emergency" />;
    case 'lab':
      return <DiagnosticsWorkspaceHub initialTab="lab-orders" />;
    case 'radiology':
      return <DiagnosticsWorkspaceHub initialTab="radiology-workflow" />;
    case 'pharmacy':
      return <PharmacyWorkspaceHub initialTab="prescriptions" />;
    case 'billing':
      return <BillingInsuranceModule mode="billing" />;
    case 'insurance':
      return <BillingInsuranceModule mode="insurance" />;
    case 'expenses':
      return <UniversalSubmoduleLedger submodule={submodule} />;
    case 'admin-console':
      return <AdminConsoleModule />;
    case 'blood-bank':
      return <DedicatedOpsModule kind="blood-bank" />;
    case 'ambulance':
      return <DedicatedOpsModule kind="ambulance" />;
    case 'ot':
      return <DedicatedOpsModule kind="operation-theatre" />;
    case 'ai':
      return <AiIntelligenceModule />;
    case 'reports':
      return <ReportsExportsModule />;
    case 'analytics-view':
      return <PortalDashboardView portal={portal} />;
    case 'patient-portal':
      return <PatientPortalModule />;
    case 'ledger':
    default:
      return <UniversalSubmoduleLedger submodule={submodule} />;
  }
}
