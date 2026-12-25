import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { LEGACY_PORTAL_REDIRECTS, PORTAL_BY_SLUG } from '../../../shared/portals.js';
import { useAuthStore } from '../store/useAuthStore';
import { PortalWorkspaceShell } from '../components/PortalWorkspaceShell';
import { OverviewAnalyticsTab } from '../modules/OverviewAnalyticsTab';
import { PatientsDirectoryAndBookingModule, ClinicalConsultNurseIpdModule } from '../modules/PatientCareModules';
import { LabRadiologyModule, PharmacyFinanceOpsModule } from '../modules/DiagnosticsFinanceOpsModules';
import { GovernanceUsersDeptsModule, HrWorkforceModule } from '../modules/GovernanceHrModules';

interface PortalTabDef {
  id: string;
  label: string;
  section?: string;
  allowedRoles?: string[];
}

function getPortalTabs(portalKey: string): PortalTabDef[] {
  switch (portalKey) {
    case 'SUPER_ADMIN':
    case 'HOSPITAL_ADMIN':
      return [
        { id: 'dashboard', label: 'Hospital Dashboard', section: 'Command Center' },
        { id: 'departments', label: 'Departments & Branches', section: 'Governance' },
        { id: 'users', label: 'Users & Staff', section: 'Governance' },
        { id: 'roles', label: 'Roles & Permissions', section: 'Governance' },
        { id: 'audit', label: 'Audit Logs', section: 'Governance' },
        { id: 'patients', label: 'Patients & Directory', section: 'Clinical Operations' },
        { id: 'appointments', label: 'Appointments & Queue', section: 'Clinical Operations' },
        { id: 'ipd-beds', label: 'Wards, Beds & IPD', section: 'Clinical Operations' },
        { id: 'pharmacy', label: 'Pharmacy Catalog', section: 'Support Services' },
        { id: 'lab', label: 'Laboratory', section: 'Support Services' },
        { id: 'billing', label: 'Billing & Finance', section: 'Support Services' },
        { id: 'inventory', label: 'Inventory & PO', section: 'Support Services' },
      ];
    case 'PATIENT':
      return [
        { id: 'dashboard', label: 'Patient Dashboard', section: 'Overview' },
        { id: 'book', label: 'Search Doctors & Book', section: 'Care & Queue' },
        { id: 'appointments', label: 'My Appointments & Tokens', section: 'Care & Queue' },
        { id: 'patients', label: 'My Health Profile', section: 'Health Records' },
        { id: 'pharmacy', label: 'My Prescriptions', section: 'Health Records' },
        { id: 'lab', label: 'Lab Reports', section: 'Diagnostics & Billing' },
        { id: 'radiology', label: 'Radiology Reports', section: 'Diagnostics & Billing' },
        { id: 'billing', label: 'Bills & Receipts', section: 'Diagnostics & Billing' },
      ];
    case 'RECEPTION':
      return [
        { id: 'dashboard', label: 'Reception & OPD Dashboard', section: 'Front Desk' },
        { id: 'patients', label: 'Patient Reg & Search', section: 'Patient Intake', allowedRoles: ['RECEPTIONIST', 'OPD_COORDINATOR', 'HOSPITAL_ADMIN'] },
        { id: 'book', label: 'Doctor Slots & Book', section: 'OPD Scheduling', allowedRoles: ['RECEPTIONIST', 'OPD_COORDINATOR', 'HOSPITAL_ADMIN'] },
        { id: 'appointments', label: 'Check-In & OPD Queue', section: 'OPD Scheduling', allowedRoles: ['RECEPTIONIST', 'OPD_COORDINATOR', 'HOSPITAL_ADMIN'] },
        { id: 'ipd-beds', label: 'Admission & Beds', section: 'Coordination', allowedRoles: ['RECEPTIONIST', 'IPD_COORDINATOR', 'HOSPITAL_ADMIN'] },
        { id: 'billing', label: 'Billing Coordination', section: 'Coordination', allowedRoles: ['RECEPTIONIST', 'BILLING_OFFICER', 'HOSPITAL_ADMIN'] },
      ];
    case 'DOCTOR':
      return [
        { id: 'dashboard', label: 'Doctor Dashboard', section: 'Overview' },
        { id: 'appointments', label: 'Schedule & Waiting Queue', section: 'Consultations' },
        { id: 'consult', label: 'Consultations, Dx & Rx', section: 'Consultations' },
        { id: 'patients', label: 'Assigned Patients', section: 'Clinical Records' },
        { id: 'lab', label: 'Lab Orders & Results', section: 'Diagnostics' },
        { id: 'radiology', label: 'Radiology Orders', section: 'Diagnostics' },
        { id: 'ipd-beds', label: 'IPD & Discharges', section: 'Inpatient Care' },
      ];
    case 'NURSE':
      return [
        { id: 'dashboard', label: 'Nurse Dashboard', section: 'Overview' },
        { id: 'nurse', label: 'Vitals & Bedside Care', section: 'Bedside Nursing' },
        { id: 'patients', label: 'Assigned Patients', section: 'Bedside Nursing' },
        { id: 'ipd-beds', label: 'Wards & Beds', section: 'Ward Care' },
        { id: 'pharmacy', label: 'Medications (MAR)', section: 'Ward Care' },
        { id: 'emergency', label: 'Emergency Cases', section: 'Critical Response' },
      ];
    case 'EMERGENCY_IPD':
      return [
        { id: 'dashboard', label: 'Emergency & IPD Dashboard', section: 'Acute Command' },
        { id: 'emergency', label: 'ER Triage & Intake', section: 'Emergency Dept', allowedRoles: ['EMERGENCY_COORDINATOR', 'DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'] },
        { id: 'ipd-beds', label: 'IPD Admissions & Beds', section: 'Inpatient Dept', allowedRoles: ['IPD_COORDINATOR', 'DOCTOR', 'NURSE', 'BED_MANAGER', 'HOSPITAL_ADMIN'] },
        { id: 'patients', label: 'Patient Directory', section: 'Shared Registry' },
        { id: 'lab', label: 'STAT Lab Orders', section: 'Urgent Diagnostics', allowedRoles: ['EMERGENCY_COORDINATOR', 'DOCTOR', 'LAB_TECHNICIAN', 'HOSPITAL_ADMIN'] },
      ];
    case 'DIAGNOSTICS':
      return [
        { id: 'dashboard', label: 'Diagnostics Dashboard', section: 'Overview' },
        { id: 'lab', label: 'Laboratory & Sample Queue', section: 'Pathology & Lab', allowedRoles: ['LAB_TECHNICIAN', 'DOCTOR', 'HOSPITAL_ADMIN'] },
        { id: 'radiology', label: 'Radiology & Imaging', section: 'Imaging Wing', allowedRoles: ['RADIOLOGIST', 'DOCTOR', 'HOSPITAL_ADMIN'] },
      ];
    case 'PHARMACY':
      return [
        { id: 'dashboard', label: 'Pharmacy Dashboard', section: 'Dispensary' },
        { id: 'pharmacy', label: 'Prescriptions & Batch Stock', section: 'Dispensary' },
        { id: 'inventory', label: 'Procurement & POs', section: 'Supply' },
      ];
    case 'FINANCE_ADMIN':
      return [
        { id: 'dashboard', label: 'Finance & Admin Dashboard', section: 'Overview' },
        { id: 'billing', label: 'Billing, Invoices & Receipts', section: 'Revenue & Billing', allowedRoles: ['BILLING_OFFICER', 'RECEPTIONIST', 'HOSPITAL_ADMIN'] },
        { id: 'insurance', label: 'Insurance & TPA Claims', section: 'Revenue & Billing', allowedRoles: ['INSURANCE_COORDINATOR', 'BILLING_OFFICER', 'ANALYTICS_OFFICER', 'HOSPITAL_ADMIN'] },
        { id: 'hr', label: 'HR, Attendance & Payroll', section: 'Human Resources', allowedRoles: ['HR_MANAGER', 'ANALYTICS_OFFICER', 'HOSPITAL_ADMIN'] },
        { id: 'inventory', label: 'Inventory & Procurement', section: 'Supply Chain', allowedRoles: ['INVENTORY_MANAGER', 'PHARMACIST', 'HOSPITAL_ADMIN'] },
      ];
    case 'OPERATIONS_ANALYTICS':
    default:
      return [
        { id: 'dashboard', label: 'Operations & BI Dashboard', section: 'Command Center' },
        { id: 'ot', label: 'Operation Theatre & Surgeries', section: 'Surgical Suites', allowedRoles: ['OT_MANAGER', 'DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'] },
        { id: 'ipd-beds', label: 'Ward & Bed Management', section: 'Bed Census', allowedRoles: ['BED_MANAGER', 'IPD_COORDINATOR', 'NURSE', 'HOSPITAL_ADMIN'] },
        { id: 'departments', label: 'Department Analytics', section: 'Reports & BI', allowedRoles: ['ANALYTICS_OFFICER', 'HOSPITAL_ADMIN'] },
        { id: 'audit', label: 'System Audit & Compliance', section: 'Reports & BI', allowedRoles: ['ANALYTICS_OFFICER', 'HOSPITAL_ADMIN'] },
      ];
  }
}

export function PortalShellRouter() {
  const { portalSlug = 'patient', tabId } = useParams();
  const navigate = useNavigate();

  const mappedSlug = (LEGACY_PORTAL_REDIRECTS as Record<string, string>)[portalSlug];
  if (mappedSlug) {
    return <Navigate to={`/portal/${mappedSlug}/${tabId || 'dashboard'}`} replace />;
  }

  const portal = (PORTAL_BY_SLUG as Record<string, any>)[portalSlug];
  const user = useAuthStore((s) => s.user);
  const rawTabs = portal ? getPortalTabs(portal.key) : [];

  if (!portal) return <Navigate to="/portals" replace />;
  if (!user) return <Navigate to={`/portal/${portal.slug}/login`} replace />;

  const allowedPortalRoles = portal.allowedRoles || [portal.role];
  if (user.role !== 'SUPER_ADMIN' && !allowedPortalRoles.includes(user.role)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <h1 className="text-2xl font-extrabold text-rose-600">403 — Portal Authorization Required</h1>
        <p className="mt-2 text-xs text-slate-600">
          Your account role ({user.role}) is not authorized for {portal.name}.
        </p>
        <a href="/portals" className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white">Return to 11 Main Portals</a>
      </div>
    );
  }

  const navTabs = rawTabs.map((t) => ({
    ...t,
    locked: Boolean(t.allowedRoles && user.role !== 'SUPER_ADMIN' && !t.allowedRoles.includes(user.role)),
  }));
  const activeTab = navTabs.some((t) => t.id === tabId) ? (tabId as string) : navTabs[0]?.id || 'dashboard';
  const currentTabMeta = navTabs.find((t) => t.id === activeTab);

  const handleSelectTab = (nextId: string) => {
    navigate(`/portal/${portal.slug}/${nextId}`);
  };

  return (
    <PortalWorkspaceShell portal={portal} navTabs={navTabs} activeTab={activeTab} onSelectTab={handleSelectTab}>
      {currentTabMeta?.locked ? (
        <div className="glass-card flex flex-col items-start gap-3 p-6 text-xs">
          <div className="flex items-center gap-2 text-amber-700">
            <ShieldAlert className="h-5 w-5" />
            <h3 className="text-sm font-extrabold">Submodule Permission Restricted</h3>
          </div>
          <p className="text-slate-600">
            <strong>{currentTabMeta.label}</strong> requires one of the following roles:{' '}
            <span className="font-mono font-bold text-slate-800">{currentTabMeta.allowedRoles?.join(', ')}</span>.
            You are signed in as <span className="font-bold text-sky-700">{user.role}</span>.
          </p>
          <button
            type="button"
            onClick={() => handleSelectTab('dashboard')}
            className="rounded-xl bg-sky-600 px-4 py-2 font-bold text-white"
          >
            Return to Permitted Dashboard
          </button>
        </div>
      ) : (
        <>
          {activeTab === 'dashboard' && <OverviewAnalyticsTab portal={portal} onQuickTab={handleSelectTab} />}
          {['patients', 'appointments', 'book'].includes(activeTab) && <PatientsDirectoryAndBookingModule mode={activeTab as any} />}
          {['consult', 'nurse', 'ipd-beds', 'emergency'].includes(activeTab) && <ClinicalConsultNurseIpdModule section={activeTab as any} />}
          {['lab', 'radiology'].includes(activeTab) && <LabRadiologyModule kind={activeTab as any} />}
          {['pharmacy', 'billing', 'insurance', 'ot', 'inventory'].includes(activeTab) && <PharmacyFinanceOpsModule mode={activeTab as any} />}
          {['departments', 'users', 'roles', 'audit'].includes(activeTab) && <GovernanceUsersDeptsModule section={activeTab as any} />}
          {activeTab === 'hr' && <HrWorkforceModule />}
        </>
      )}
    </PortalWorkspaceShell>
  );
}
