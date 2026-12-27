export interface ChapterSpec {
  index: number;
  code: string;
  title: string;
  subtitle: string;
  description: string;
  sectionLabel: string;
  cameraPos: [number, number, number];
  lookAt: [number, number, number];
}

export interface HospitalFloorZone {
  id: string;
  floorLevel: number;
  floorNumberLabel: string;
  shortFloorCode: string;
  wing: 'LEFT' | 'CENTER' | 'RIGHT';
  name: string;
  shortName: string;
  purpose: string;
  departmentKeyword: string;
  portalSlug: string;
  accent: string;
  facilities: string[];
  position: [number, number, number];
  size: [number, number, number];
  focusOffset: [number, number, number];
}

export interface PatientJourneyStage {
  step: number;
  id: string;
  title: string;
  department: string;
  summary: string;
  nodePos: [number, number, number];
}

export interface OperationsNode {
  id: string;
  label: string;
  roleTitle: string;
  metricLabel: string;
  portalSlug: string;
  color: string;
  position: [number, number, number];
}

export interface MainPortalSpec {
  id: string;
  name: string;
  role: string;
  primarySlug: string;
  accent: string;
  iconName: 'shield' | 'building' | 'user' | 'clipboard' | 'stethoscope' | 'heart' | 'ambulance' | 'microscope' | 'pill' | 'creditCard' | 'barChart';
  oneLiner: string;
  subPortals: { label: string; slug: string }[];
}

export const CHAPTERS: ChapterSpec[] = [
  {
    index: 0,
    code: '01',
    title: 'Hospital Reveal',
    subtitle: 'The Future of Connected Healthcare',
    description: 'One hospital. Every department. One connected ecosystem.',
    sectionLabel: 'Hospital Reveal',
    cameraPos: [8.8, 6.8, 21.0],
    lookAt: [-2.6, 2.0, 0],
  },
  {
    index: 1,
    code: '02',
    title: 'Hospital Exploration',
    subtitle: 'Designed Around Better Care',
    description: 'A connected hospital environment bringing people, departments and clinical services together.',
    sectionLabel: 'Exploration',
    cameraPos: [-4.6, 6.4, 21.4],
    lookAt: [0, 2.0, 0],
  },
  {
    index: 2,
    code: '03',
    title: 'Patient Journey',
    subtitle: 'Every Step. Connected.',
    description: 'From registration and consultation to treatment and discharge, every stage is connected.',
    sectionLabel: 'Patient Journey',
    cameraPos: [-1.8, 4.9, 17.5],
    lookAt: [0, 2.0, 0],
  },
  {
    index: 3,
    code: '04',
    title: 'Smart Hospital Operations',
    subtitle: 'One Hospital. Working as One.',
    description: 'Coordinated clinical and administrative operations through a unified management platform.',
    sectionLabel: 'Operations',
    cameraPos: [6.8, 8.6, 18.8],
    lookAt: [0, 2.3, 0],
  },
  {
    index: 4,
    code: '05',
    title: 'Portal Ecosystem',
    subtitle: 'One Platform. Every Role.',
    description: 'Purpose-built workspaces for patients, clinicians, administrators and hospital teams.',
    sectionLabel: 'Portals',
    cameraPos: [1.5, 7.6, 22.0],
    lookAt: [0, 2.1, 0],
  },
  {
    index: 5,
    code: '06',
    title: 'Enter MICRO360',
    subtitle: 'Healthcare Without Boundaries.',
    description: 'A connected approach to hospital management, patient experience and operational excellence.',
    sectionLabel: 'Enter MICRO360',
    cameraPos: [10.4, 8.8, 20.6],
    lookAt: [0, 2.0, 0],
  },
];

export const HOSPITAL_ZONES: HospitalFloorZone[] = [
  {
    id: 'RECEPTION',
    floorLevel: 1,
    floorNumberLabel: 'Floor 01 · Atrium',
    shortFloorCode: 'F1 · Atrium',
    wing: 'CENTER',
    name: 'Reception & Waiting Lounge',
    shortName: 'Reception',
    purpose: 'Central registration desks, digital arrival check-in, lounge seating, and glass elevator atrium.',
    departmentKeyword: 'Billing',
    portalSlug: 'reception',
    accent: '#38BDF8',
    facilities: ['24/7 Registration Desk', 'Digital Queue Kiosks', 'Insurance Helpdesk', 'Glass Atrium Lounge'],
    position: [0, 0.78, 0.25],
    size: [4.4, 1.3, 3.8],
    focusOffset: [2.2, 3.2, 13.8],
  },
  {
    id: 'EMERGENCY',
    floorLevel: 1,
    floorNumberLabel: 'Floor 01 · East Wing',
    shortFloorCode: 'F1 · Emergency',
    wing: 'RIGHT',
    name: 'Emergency & Ambulance Bay',
    shortName: 'Emergency',
    purpose: '24/7 acute triage, covered ambulance bay, and continuous bedside telemetry.',
    departmentKeyword: 'Emergency',
    portalSlug: 'emergency',
    accent: '#FB7185',
    facilities: ['Covered Ambulance Dock', 'Triage Resuscitation Bays', 'Trauma Telemetry', '24/7 Crash Carts'],
    position: [4.1, 0.78, 0.1],
    size: [3.6, 1.3, 3.5],
    focusOffset: [8.4, 3.6, 13.8],
  },
  {
    id: 'RADIOLOGY',
    floorLevel: 1,
    floorNumberLabel: 'Floor 01 · West Wing',
    shortFloorCode: 'F1 · Radiology',
    wing: 'LEFT',
    name: 'Radiology & Imaging',
    shortName: 'Radiology',
    purpose: 'CT and MRI imaging suites with direct digital scan reporting.',
    departmentKeyword: 'Radiology',
    portalSlug: 'laboratory',
    accent: '#22D3EE',
    facilities: ['128-Slice CT Scanner', '3T MRI Imaging Suite', 'Digital X-Ray Rooms', 'PACS Scan Reporting'],
    position: [-4.1, 0.78, 0.1],
    size: [3.6, 1.3, 3.5],
    focusOffset: [-8.4, 3.6, 13.8],
  },
  {
    id: 'OPD_PHARMACY',
    floorLevel: 2,
    floorNumberLabel: 'Floor 02 · Central',
    shortFloorCode: 'F2 · Clinics & Rx',
    wing: 'CENTER',
    name: 'Clinics, Pharmacy & Billing',
    shortName: 'Clinics & Pharmacy',
    purpose: 'Doctor consultation suites, pharmacy dispensing counters, and billing services.',
    departmentKeyword: 'Pharmacy',
    portalSlug: 'doctor',
    accent: '#10B981',
    facilities: ['OPD Consultation Suites', 'Automated Dispensary', 'Cashless Billing Counter', 'E-Prescription Sync'],
    position: [0, 2.15, 0.25],
    size: [4.4, 1.35, 3.8],
    focusOffset: [2.6, 4.4, 14.0],
  },
  {
    id: 'WARDS_SUITES',
    floorLevel: 3,
    floorNumberLabel: 'Floor 02–03 · West',
    shortFloorCode: 'F3 · Patient Suites',
    wing: 'LEFT',
    name: 'Patient Suites & Wards',
    shortName: 'Patient Suites',
    purpose: 'Private inpatient suites, general recovery wards, glass balconies, and nursing stations.',
    departmentKeyword: 'Medicine',
    portalSlug: 'ward-bed',
    accent: '#F59E0B',
    facilities: ['Deluxe Private Suites', 'General Recovery Wards', 'Central Nursing Station', 'Patient Call Telemetry'],
    position: [-4.1, 2.48, 0.1],
    size: [3.6, 2.0, 3.5],
    focusOffset: [-8.8, 5.2, 14.2],
  },
  {
    id: 'ICU_OT',
    floorLevel: 3,
    floorNumberLabel: 'Floor 02–03 · East',
    shortFloorCode: 'F3 · ICU & Surgery',
    wing: 'RIGHT',
    name: 'ICU & Operation Theatres',
    shortName: 'ICU & Surgery',
    purpose: 'Surgical suites, intensive care monitoring pods, and post-operative recovery units.',
    departmentKeyword: 'Cardiology',
    portalSlug: 'operation-theatre',
    accent: '#6366F1',
    facilities: ['Modular Operation Theatres', 'Ventilator ICU Pods', 'Post-Op Recovery Bay', 'Central Medical Gas'],
    position: [4.1, 2.48, 0.1],
    size: [3.6, 2.0, 3.5],
    focusOffset: [8.8, 5.2, 14.2],
  },
  {
    id: 'ADMIN_CROWN',
    floorLevel: 4,
    floorNumberLabel: 'Floor 04–05 · Crown',
    shortFloorCode: 'F4 · Lab & Admin',
    wing: 'CENTER',
    name: 'Laboratory & Administration',
    shortName: 'Lab & Admin',
    purpose: 'Clinical pathology analyzer workstations, executive governance, and rooftop helipad.',
    departmentKeyword: 'Administration',
    portalSlug: 'hospital-admin',
    accent: '#818CF8',
    facilities: ['Automated Hematology Lab', 'Biochemistry Analyzers', 'Executive Command Suite', 'Rooftop Helipad Access'],
    position: [0, 3.85, 0.25],
    size: [4.4, 1.8, 3.8],
    focusOffset: [4.0, 7.0, 14.8],
  },
];

export const PATIENT_JOURNEY_STAGES: PatientJourneyStage[] = [
  { step: 1, id: 'reg', title: 'Registration', department: 'Patient Portal', summary: 'Online or walk-in registration creates a persistent patient record.', nodePos: [-2.2, 0.8, 3.2] },
  { step: 2, id: 'apt', title: 'Appointment', department: 'Scheduling', summary: 'Real-time physician availability locks an open consultation slot.', nodePos: [-1.0, 0.9, 2.7] },
  { step: 3, id: 'rec', title: 'Reception', department: 'Atrium Lobby', summary: 'Arrival check-in issues a synchronized digital queue token.', nodePos: [0, 1.0, 2.1] },
  { step: 4, id: 'con', title: 'Consultation', department: 'Outpatient Clinic', summary: 'Clinician reviews history and records examination findings.', nodePos: [-0.8, 2.15, 2.0] },
  { step: 5, id: 'dx', title: 'Diagnosis', department: 'Clinical Record', summary: 'Diagnosis and structured treatment plan stored securely.', nodePos: [0.6, 2.2, 1.8] },
  { step: 6, id: 'lab', title: 'Laboratory', department: 'Pathology Lab', summary: 'Sample processing and verified laboratory report release.', nodePos: [-3.2, 1.6, 1.9] },
  { step: 7, id: 'rad', title: 'Radiology', department: 'Diagnostic Imaging', summary: 'CT and MRI imaging linked directly to radiologist reporting.', nodePos: [-4.0, 0.9, 1.4] },
  { step: 8, id: 'rx', title: 'Prescription', department: 'E-Prescription', summary: 'Digital prescription transmitted directly to Pharmacy.', nodePos: [1.3, 2.15, 1.9] },
  { step: 9, id: 'pharm', title: 'Pharmacy', department: 'Dispensary', summary: 'Verified batch inventory dispensed safely to the patient.', nodePos: [2.0, 2.1, 2.0] },
  { step: 10, id: 'bill', title: 'Billing', department: 'Finance & Claims', summary: 'Unified invoices process payments and insurance coverage.', nodePos: [1.2, 0.9, 2.7] },
  { step: 11, id: 'adm', title: 'Admission', department: 'Patient Suites', summary: 'Real-time bed allocation secures suites or inpatient wards.', nodePos: [-3.9, 2.7, 1.8] },
  { step: 12, id: 'trt', title: 'Treatment', department: 'ICU & Surgery', summary: 'Coordinated nursing care, vitals charting, and surgical workflows.', nodePos: [3.9, 2.6, 1.8] },
  { step: 13, id: 'dis', title: 'Discharge', department: 'Care Summary', summary: 'Cleared discharge completes the visit and updates bed availability.', nodePos: [0, 4.1, 1.7] },
];

export const OPERATIONS_NODES: OperationsNode[] = [
  { id: 'doctors', label: 'Doctors', roleTitle: 'Clinical Consultations', metricLabel: 'OPD & IPD Care', portalSlug: 'doctor', color: '#38BDF8', position: [-2.8, 3.9, 2.2] },
  { id: 'nurses', label: 'Nurses', roleTitle: 'Bedside Monitoring', metricLabel: 'Ward Rounds', portalSlug: 'nurse', color: '#2DD4BF', position: [2.8, 3.9, 2.2] },
  { id: 'lab', label: 'Laboratory', roleTitle: 'Diagnostics Pipeline', metricLabel: 'Test Results', portalSlug: 'laboratory', color: '#22D3EE', position: [-4.6, 2.5, 0.2] },
  { id: 'pharmacy', label: 'Pharmacy', roleTitle: 'Medication Control', metricLabel: 'Batch Stock', portalSlug: 'pharmacy', color: '#34D399', position: [4.6, 2.5, 0.2] },
  { id: 'reception', label: 'Reception', roleTitle: 'Patient Check-In', metricLabel: 'Front Desk', portalSlug: 'reception', color: '#60A5FA', position: [-2.2, 1.2, 3.1] },
  { id: 'emergency', label: 'Emergency', roleTitle: 'Acute Response', metricLabel: 'Trauma Care', portalSlug: 'emergency', color: '#FB7185', position: [2.2, 1.2, 3.1] },
  { id: 'billing', label: 'Billing', roleTitle: 'Revenue & Claims', metricLabel: 'Patient Ledger', portalSlug: 'billing', color: '#FBBF24', position: [-1.8, 4.9, -1.2] },
  { id: 'admin', label: 'Administration', roleTitle: 'Hospital Oversight', metricLabel: 'Governance', portalSlug: 'hospital-admin', color: '#A78BFA', position: [1.8, 4.9, -1.2] },
];

export const MAIN_PORTALS_11: MainPortalSpec[] = [
  {
    id: 'super-admin',
    name: 'Super Admin',
    role: 'System Governance',
    primarySlug: 'super-admin',
    accent: '#6366F1',
    iconName: 'shield',
    oneLiner: 'Global access, system configuration, hospital branches and audit management.',
    subPortals: [{ label: 'Super Admin Login', slug: 'super-admin' }],
  },
  {
    id: 'hospital-admin',
    name: 'Hospital Admin',
    role: 'Hospital Management',
    primarySlug: 'hospital-admin',
    accent: '#0284C7',
    iconName: 'building',
    oneLiner: 'Hospital operations, departments, staff management and resource allocation.',
    subPortals: [{ label: 'Hospital Admin Login', slug: 'hospital-admin' }],
  },
  {
    id: 'patient',
    name: 'Patient Portal',
    role: 'Patient Self-Service',
    primarySlug: 'patient',
    accent: '#06B6D4',
    iconName: 'user',
    oneLiner: 'Patient registration, appointments, prescriptions, medical records and billing.',
    subPortals: [{ label: 'Patient Login', slug: 'patient' }],
  },
  {
    id: 'reception',
    name: 'Reception Desk',
    role: 'Front Office & OPD',
    primarySlug: 'reception',
    accent: '#2563EB',
    iconName: 'clipboard',
    oneLiner: 'Patient check-in, appointment scheduling and registration management.',
    subPortals: [
      { label: 'Reception Login', slug: 'reception' },
      { label: 'OPD Coordinator', slug: 'opd' },
    ],
  },
  {
    id: 'doctor',
    name: 'Doctor Portal',
    role: 'Clinical Practice',
    primarySlug: 'doctor',
    accent: '#0D9488',
    iconName: 'stethoscope',
    oneLiner: 'Consultations, clinical records, diagnoses and prescriptions.',
    subPortals: [{ label: 'Doctor Login', slug: 'doctor' }],
  },
  {
    id: 'nurse',
    name: 'Nurse Portal',
    role: 'Nursing & Wards',
    primarySlug: 'nurse',
    accent: '#14B8A6',
    iconName: 'heart',
    oneLiner: 'Patient monitoring, vital signs, medication administration and nursing care.',
    subPortals: [{ label: 'Nurse Login', slug: 'nurse' }],
  },
  {
    id: 'emergency-ipd',
    name: 'Emergency & IPD',
    role: 'Acute & Inpatient Care',
    primarySlug: 'emergency',
    accent: '#F43F5E',
    iconName: 'ambulance',
    oneLiner: 'Emergency admissions, inpatient management, bed allocation and discharge.',
    subPortals: [
      { label: 'Emergency', slug: 'emergency' },
      { label: 'IPD Care', slug: 'ipd' },
      { label: 'Ward & Beds', slug: 'ward-bed' },
    ],
  },
  {
    id: 'diagnostics',
    name: 'Diagnostics Portal',
    role: 'Lab, Imaging & Surgery',
    primarySlug: 'laboratory',
    accent: '#0891B2',
    iconName: 'microscope',
    oneLiner: 'Laboratory investigations, test results and diagnostic reporting.',
    subPortals: [
      { label: 'Laboratory', slug: 'laboratory' },
      { label: 'Radiology', slug: 'radiology' },
      { label: 'OT', slug: 'operation-theatre' },
    ],
  },
  {
    id: 'pharmacy',
    name: 'Pharmacy Portal',
    role: 'Dispensary & Batches',
    primarySlug: 'pharmacy',
    accent: '#10B981',
    iconName: 'pill',
    oneLiner: 'Medication inventory, prescriptions, dispensing and stock management.',
    subPortals: [{ label: 'Pharmacy Login', slug: 'pharmacy' }],
  },
  {
    id: 'finance-admin',
    name: 'Finance & Administration',
    role: 'Finance & Claims',
    primarySlug: 'billing',
    accent: '#F59E0B',
    iconName: 'creditCard',
    oneLiner: 'Billing, payments, insurance claims and financial reporting.',
    subPortals: [
      { label: 'Billing', slug: 'billing' },
      { label: 'Insurance', slug: 'insurance' },
    ],
  },
  {
    id: 'ops-analytics',
    name: 'Hospital Operations & Analytics',
    role: 'Procurement, HR & Reports',
    primarySlug: 'reports-analytics',
    accent: '#7C3AED',
    iconName: 'barChart',
    oneLiner: 'Hospital performance, operational insights, reports and analytics.',
    subPortals: [
      { label: 'Analytics', slug: 'reports-analytics' },
      { label: 'Inventory', slug: 'inventory' },
      { label: 'HR', slug: 'hr' },
    ],
  },
];
