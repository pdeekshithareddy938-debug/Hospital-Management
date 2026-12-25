export interface User {
  id: string;
  email: string;
  username: string;
  firstName: string;
  lastName: string;
  phone: string;
  role: string;
  hospitalId: string;
  branchId?: string | null;
  patient?: { id: string; mrn: string } | null;
  staffProfile?: { id: string; employeeCode: string; designation: string; specialization?: string; department?: { name: string } } | null;
}

export interface PortalMeta {
  key: string;
  slug: string;
  name: string;
  shortName: string;
  role: string;
  allowedRoles?: string[];
  category: string;
  accent: string;
  description: string;
  email: string;
  modules?: string[];
  demoAccounts?: { role: string; email: string; label: string }[];
}
