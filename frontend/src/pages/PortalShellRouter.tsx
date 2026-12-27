import { useEffect, useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { PORTAL_BY_SLUG } from '../../../shared/portals.js';
import { useAuthStore } from '../store/useAuthStore';
import { PortalWorkspaceShell } from '../components/PortalWorkspaceShell';
import { OverviewAnalyticsTab } from '../modules/OverviewAnalyticsTab';
import { PatientsDirectoryAndBookingModule, ClinicalConsultNurseIpdModule } from '../modules/PatientCareModules';
import { LabRadiologyModule, PharmacyFinanceOpsModule } from '../modules/DiagnosticsFinanceOpsModules';
import { GovernanceUsersDeptsModule, HrWorkforceModule } from '../modules/GovernanceHrModules';

function getPortalTabs(portalKey: string) {
  switch (portalKey) {
    case 'SUPER_ADMIN':
    case 'HOSPITAL_ADMIN':
      return [
        { id: 'dashboard', label: 'Hospital Dashboard' },
        { id: 'departments', label: 'Departments & Branches' },
        { id: 'users', label: 'Users & Staff' },
        { id: 'patients', label: 'Patients & Directory' },
        { id: 'appointments', label: 'Appointments & Queue' },
        { id: 'ipd-beds', label: 'Wards, Beds & IPD' },
        { id: 'pharmacy', label: 'Pharmacy Catalog' },
        { id: 'lab', label: 'Laboratory' },
        { id: 'billing', label: 'Billing & Finance' },
        { id: 'inventory', label: 'Inventory & PO' },
        { id: 'roles', label: 'Roles & Permissions' },
        { id: 'audit', label: 'Audit Logs' },
      ];
    case 'PATIENT':
      return [
        { id: 'dashboard', label: 'Patient Dashboard' },
        { id: 'book', label: 'Search Doctors & Book' },
        { id: 'appointments', label: 'My Appointments & Tokens' },
        { id: 'patients', label: 'My Health Profile' },
        { id: 'pharmacy', label: 'My Prescriptions' },
        { id: 'lab', label: 'Lab Reports' },
        { id: 'radiology', label: 'Radiology Reports' },
        { id: 'billing', label: 'Bills & Receipts' },
      ];
    case 'RECEPTION':
    case 'OPD':
      return [
        { id: 'dashboard', label: `${portalKey === 'OPD' ? 'OPD' : 'Reception'} Dashboard` },
        { id: 'patients', label: 'Patient Reg & Search' },
        { id: 'book', label: 'Doctor Slots & Book' },
        { id: 'appointments', label: 'Check-In & Token Queue' },
        { id: 'ipd-beds', label: 'Admission & Beds' },
        { id: 'billing', label: 'Billing Coordination' },
      ];
    case 'DOCTOR':
      return [
        { id: 'dashboard', label: 'Doctor Dashboard' },
        { id: 'appointments', label: 'Schedule & Waiting Queue' },
        { id: 'consult', label: 'Consultations, Dx & Rx' },
        { id: 'patients', label: 'Assigned Patients' },
        { id: 'lab', label: 'Lab Orders & Results' },
        { id: 'radiology', label: 'Radiology Orders' },
        { id: 'ipd-beds', label: 'IPD & Discharges' },
      ];
    case 'NURSE':
      return [
        { id: 'dashboard', label: 'Nurse Dashboard' },
        { id: 'nurse', label: 'Vitals & Bedside Care' },
        { id: 'patients', label: 'Assigned Patients' },
        { id: 'ipd-beds', label: 'Wards & Beds' },
        { id: 'pharmacy', label: 'Medications (MAR)' },
        { id: 'emergency', label: 'Emergency Cases' },
      ];
    case 'IPD':
    case 'WARD_BED':
      return [
        { id: 'dashboard', label: 'Census Dashboard' },
        { id: 'ipd-beds', label: 'Wards, Beds & Admissions' },
        { id: 'patients', label: 'Patient Directory' },
      ];
    case 'EMERGENCY':
      return [
        { id: 'dashboard', label: 'Emergency Dashboard' },
        { id: 'emergency', label: 'ER Triage & Intake' },
        { id: 'ipd-beds', label: 'ER Beds & Admissions' },
        { id: 'lab', label: 'STAT Lab Orders' },
      ];
    case 'LABORATORY':
      return [
        { id: 'dashboard', label: 'Laboratory Dashboard' },
        { id: 'lab', label: 'Test Catalog & Results' },
      ];
    case 'RADIOLOGY':
      return [
        { id: 'dashboard', label: 'Radiology Dashboard' },
        { id: 'radiology', label: 'Imaging Orders & Reports' },
      ];
    case 'PHARMACY':
      return [
        { id: 'dashboard', label: 'Pharmacy Dashboard' },
        { id: 'pharmacy', label: 'Prescriptions & Batch Stock' },
        { id: 'inventory', label: 'Procurement & POs' },
      ];
    case 'BILLING':
      return [
        { id: 'dashboard', label: 'Finance Dashboard' },
        { id: 'billing', label: 'Invoices, Payments & Receipts' },
        { id: 'insurance', label: 'Insurance & Claims' },
      ];
    case 'INSURANCE':
      return [
        { id: 'dashboard', label: 'Insurance Dashboard' },
        { id: 'insurance', label: 'Providers, Policies & Claims' },
      ];
    case 'OPERATION_THEATRE':
      return [
        { id: 'dashboard', label: 'OT Dashboard' },
        { id: 'ot', label: 'Surgery Schedule & Checklist' },
      ];
    case 'INVENTORY':
      return [
        { id: 'dashboard', label: 'Inventory Dashboard' },
        { id: 'inventory', label: 'Items, Suppliers & GRN' },
      ];
    case 'HR':
      return [
        { id: 'dashboard', label: 'HR Dashboard' },
        { id: 'hr', label: 'Attendance, Leaves & Payroll' },
      ];
    case 'ANALYTICS':
    default:
      return [
        { id: 'dashboard', label: 'Analytics Overview' },
        { id: 'departments', label: 'Department Analytics' },
        { id: 'audit', label: 'System Audit Trail' },
      ];
  }
}

export function PortalShellRouter() {
  const { portalSlug = 'patient' } = useParams();
  const portal = PORTAL_BY_SLUG[portalSlug];
  const user = useAuthStore((s) => s.user);
  const tabs = portal ? getPortalTabs(portal.key) : [];
  const [activeTab, setActiveTab] = useState(tabs[0]?.id || 'dashboard');

  useEffect(() => {
    if (portal) setActiveTab(getPortalTabs(portal.key)[0].id);
  }, [portalSlug]);

  if (!portal) return <Navigate to="/portals" replace />;
  if (!user) return <Navigate to={`/portal/${portal.slug}/login`} replace />;
  if (user.role !== 'SUPER_ADMIN' && user.role !== portal.role) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-center">
        <h1 className="text-2xl font-extrabold text-rose-600">403 — Portal Authorization Required</h1>
        <p className="mt-2 text-xs text-slate-600">
          Your account role ({user.role}) is not authorized for {portal.name} ({portal.role}).
        </p>
        <a href="/portals" className="mt-4 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white">Return to Portal Hub</a>
      </div>
    );
  }

  return (
    <PortalWorkspaceShell portal={portal} navTabs={tabs} activeTab={activeTab} onSelectTab={setActiveTab}>
      {activeTab === 'dashboard' && <OverviewAnalyticsTab portal={portal} onQuickTab={setActiveTab} />}
      {['patients', 'appointments', 'book'].includes(activeTab) && <PatientsDirectoryAndBookingModule mode={activeTab as any} />}
      {['consult', 'nurse', 'ipd-beds', 'emergency'].includes(activeTab) && <ClinicalConsultNurseIpdModule section={activeTab as any} />}
      {['lab', 'radiology'].includes(activeTab) && <LabRadiologyModule kind={activeTab as any} />}
      {['pharmacy', 'billing', 'insurance', 'ot', 'inventory'].includes(activeTab) && <PharmacyFinanceOpsModule mode={activeTab as any} />}
      {['departments', 'users', 'roles', 'audit'].includes(activeTab) && <GovernanceUsersDeptsModule section={activeTab as any} />}
      {activeTab === 'hr' && <HrWorkforceModule />}
    </PortalWorkspaceShell>
  );
}
