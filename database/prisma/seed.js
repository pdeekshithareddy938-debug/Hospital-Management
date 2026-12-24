import 'dotenv/config';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('../../backend/node_modules/@prisma/client');
const bcrypt = require('../../backend/node_modules/bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding MICRO360 Enterprise Hospital ERP database...');

  if (process.env.NODE_ENV === 'production' && !process.env.DEV_SUPER_ADMIN_PASSWORD) {
    throw new Error('DEV_SUPER_ADMIN_PASSWORD must be provided in production.');
  }

  const saltRounds = Number(process.env.BCRYPT_SALT_ROUNDS || 12);
  const superAdminPass = process.env.DEV_SUPER_ADMIN_PASSWORD || 'Micro360@Admin!';
  const staffDevPass = process.env.DEV_STAFF_PASSWORD || 'Micro360@Staff1';

  const [superHash, staffHash] = await Promise.all([
    bcrypt.hash(superAdminPass, saltRounds),
    bcrypt.hash(staffDevPass, saltRounds),
  ]);

  // 1. Hospital & Multi-Branch Tenants
  const hospital = await prisma.hospital.upsert({
    where: { code: 'M360-CENTRAL' },
    update: {},
    create: {
      code: 'M360-CENTRAL',
      name: 'MICRO360 Multi-Speciality Hospital',
      tagline: 'ONE HOSPITAL. EVERY DEPARTMENT. ONE SMART PLATFORM.',
      registrationNo: 'SAMPLE-REG-2026-360',
      abdmFacilityId: 'IN-ABDM-SAMPLE-01',
      phone: '+91 800-360-2273',
      emergencyPhone: '+91 800-360-9111',
      email: 'care@micro360-hospital.local',
      website: 'https://micro360.local',
      address: '100 Health Science Corridor, Medical District',
      subscriptionTier: 'ENTERPRISE',
    },
  });

  const mainBranch = await prisma.branch.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'MAIN' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      code: 'MAIN',
      name: 'Main Central Campus',
      city: 'Bengaluru',
      state: 'Karnataka',
      address: '100 Health Science Corridor, Central Block',
      phone: '+91 80-4000-3600',
      isMainBranch: true,
    },
  });

  const northBranch = await prisma.branch.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'NORTH' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      code: 'NORTH',
      name: 'North Metro Wing',
      city: 'Bengaluru',
      state: 'Karnataka',
      address: '42 North Outer Ring Road',
      phone: '+91 80-4000-3601',
      isMainBranch: false,
    },
  });

  // 2. Departments
  const deptSpecs = [
    { code: 'CARD', name: 'Cardiology', category: 'CLINICAL', floor: '3rd Floor', description: 'Interventional cardiology, cath lab, and heart failure care.' },
    { code: 'NEUR', name: 'Neurology', category: 'CLINICAL', floor: '4th Floor', description: 'Stroke unit, neurosurgery, and neuro-rehabilitation.' },
    { code: 'ORTH', name: 'Orthopedics', category: 'CLINICAL', floor: '2nd Floor', description: 'Joint replacement, arthroscopy, and trauma orthopedics.' },
    { code: 'EMER', name: 'Emergency & Trauma', category: 'CLINICAL', floor: 'Ground Floor', description: '24/7 resuscitation bays, ambulance triage, and acute care.' },
    { code: 'PEDI', name: 'Pediatrics', category: 'CLINICAL', floor: '2nd Floor', description: 'Neonatal care, pediatric OPD, and immunization clinic.' },
    { code: 'GMED', name: 'General Medicine', category: 'CLINICAL', floor: '1st Floor', description: 'Internal medicine, chronic disease management, and preventive health.' },
    { code: 'LABS', name: 'Pathology & Lab', category: 'DIAGNOSTIC', floor: '1st Floor', description: 'Biochemistry, hematology, microbiology, and histopathology.' },
    { code: 'RADI', name: 'Radiology & Imaging', category: 'DIAGNOSTIC', floor: '1st Floor', description: 'Digital X-Ray, 128-Slice CT, 3T MRI, and Ultrasound.' },
    { code: 'PHAR', name: 'Clinical Pharmacy', category: 'SUPPORT', floor: 'Ground Floor', description: '24/7 inpatient and outpatient dispensing with batch control.' },
    { code: 'BLDB', name: 'Blood Bank', category: 'SUPPORT', floor: '1st Floor', description: 'Component separation, cross-matching, and donor registry.' },
  ];

  const departmentsByCode = {};
  for (const d of deptSpecs) {
    departmentsByCode[d.code] = await prisma.department.upsert({
      where: { hospitalId_code: { hospitalId: hospital.id, code: d.code } },
      update: d,
      create: { ...d, hospitalId: hospital.id, branchId: mainBranch.id },
    });
  }

  // 3. Seed Users across key roles
  const devAccounts = [
    {
      email: (process.env.DEV_SUPER_ADMIN_EMAIL || 'superadmin@micro360.local').toLowerCase(),
      username: 'superadmin',
      passwordHash: superHash,
      firstName: 'System',
      lastName: 'Administrator',
      role: 'SUPER_ADMIN',
      branchId: mainBranch.id,
      phone: '+91-90000-00001',
    },
    {
      email: 'hospitaladmin@micro360.local',
      username: 'hospitaladmin',
      passwordHash: staffHash,
      firstName: 'Ananya',
      lastName: 'Deshmukh',
      role: 'HOSPITAL_ADMIN',
      branchId: mainBranch.id,
      phone: '+91-90000-00002',
    },
    {
      email: 'branchadmin@micro360.local',
      username: 'branchadmin',
      passwordHash: staffHash,
      firstName: 'Vikram',
      lastName: 'Nair',
      role: 'BRANCH_ADMIN',
      branchId: northBranch.id,
      phone: '+91-90000-00003',
    },
    {
      email: 'doctor@micro360.local',
      username: 'dr.elena',
      passwordHash: staffHash,
      firstName: 'Elena',
      lastName: 'Vance',
      role: 'DOCTOR',
      branchId: mainBranch.id,
      phone: '+91-90000-00004',
      staff: {
        employeeCode: 'DOC-1001',
        departmentId: departmentsByCode.CARD.id,
        designation: 'Senior Consultant Cardiologist',
        specialization: 'Interventional Cardiology',
        qualification: 'MD, DM (Cardiology) [Sample]',
        licenseNumber: 'MCI-SAMPLE-88412',
        consultationFee: 1200,
      },
    },
    {
      email: 'nurse@micro360.local',
      username: 'nurse.priya',
      passwordHash: staffHash,
      firstName: 'Priya',
      lastName: 'Menon',
      role: 'NURSE',
      branchId: mainBranch.id,
      phone: '+91-90000-00005',
      staff: {
        employeeCode: 'NUR-2001',
        departmentId: departmentsByCode.EMER.id,
        designation: 'Critical Care Nursing Lead',
        specialization: 'ICU & Trauma Nursing',
        qualification: 'B.Sc Nursing',
      },
    },
    {
      email: 'receptionist@micro360.local',
      username: 'reception.rohan',
      passwordHash: staffHash,
      firstName: 'Rohan',
      lastName: 'Kulkarni',
      role: 'RECEPTIONIST',
      branchId: mainBranch.id,
      phone: '+91-90000-00006',
    },
    {
      email: 'lab@micro360.local',
      username: 'lab.meera',
      passwordHash: staffHash,
      firstName: 'Meera',
      lastName: 'Iyer',
      role: 'LAB_TECHNICIAN',
      branchId: mainBranch.id,
      phone: '+91-90000-00007',
    },
    {
      email: 'radiologist@micro360.local',
      username: 'radiology.arjun',
      passwordHash: staffHash,
      firstName: 'Arjun',
      lastName: 'Rao',
      role: 'RADIOLOGIST',
      branchId: mainBranch.id,
      phone: '+91-90000-00008',
    },
    {
      email: 'pharmacist@micro360.local',
      username: 'pharmacy.sneha',
      passwordHash: staffHash,
      firstName: 'Sneha',
      lastName: 'Kapoor',
      role: 'PHARMACIST',
      branchId: mainBranch.id,
      phone: '+91-90000-00009',
    },
    {
      email: 'accountant@micro360.local',
      username: 'accountant.sid',
      passwordHash: staffHash,
      firstName: 'Siddharth',
      lastName: 'Joshi',
      role: 'ACCOUNTANT',
      branchId: mainBranch.id,
      phone: '+91-90000-00010',
    },
    {
      email: 'billing@micro360.local',
      username: 'billing.kavya',
      passwordHash: staffHash,
      firstName: 'Kavya',
      lastName: 'Sharma',
      role: 'BILLING_STAFF',
      branchId: mainBranch.id,
      phone: '+91-90000-00012',
    },
    {
      email: 'patient@micro360.local',
      username: 'patient.sample',
      passwordHash: staffHash,
      firstName: 'Sample',
      lastName: 'Patient',
      role: 'PATIENT',
      branchId: mainBranch.id,
      phone: '+91-90000-00011',
    },
    {
      email: 'inventory@micro360.local',
      username: 'inventory.vikram',
      passwordHash: staffHash,
      firstName: 'Vikram',
      lastName: 'Mehta',
      role: 'INVENTORY_MANAGER',
      branchId: mainBranch.id,
      phone: '+91-90000-00013',
    },
  ];

  const usersByEmail = {};
  for (const acc of devAccounts) {
    const { staff, ...userData } = acc;
    const user = await prisma.user.upsert({
      where: { email: userData.email },
      update: {
        username: userData.username,
        passwordHash: userData.passwordHash,
        role: userData.role,
        branchId: userData.branchId,
        isActive: true,
      },
      create: {
        ...userData,
        hospitalId: hospital.id,
        isActive: true,
      },
    });
    usersByEmail[user.email] = user;

    if (staff) {
      await prisma.staffProfile.upsert({
        where: { userId: user.id },
        update: staff,
        create: { ...staff, userId: user.id },
      });
    }
  }

  // 4. Sample Patient linked to patient@micro360.local
  const patientUser = usersByEmail['patient@micro360.local'];
  const samplePatient = await prisma.patient.upsert({
    where: { mrn: 'M360-PAT-0001' },
    update: {},
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      mrn: 'M360-PAT-0001',
      qrToken: 'QR-M360-PAT-0001',
      userId: patientUser.id,
      firstName: 'Sample',
      lastName: 'Patient',
      dateOfBirth: new Date('1990-05-14'),
      gender: 'FEMALE',
      bloodGroup: 'O+',
      phone: '+91-90000-00011',
      email: 'patient@micro360.local',
      address: '24 Residency Road, Sample City',
      emergencyContact: 'Sample Attendant',
      emergencyPhone: '+91-90000-00099',
      allergies: 'Penicillin (Sample Record)',
      existingDiseases: 'Mild Hypertension (Sample)',
      consentSigned: true,
    },
  });

  // 5. Wards & Beds
  const wardDefs = [
    { code: 'GEN-A', name: 'General Ward A', wardType: 'GENERAL', floor: '2nd Floor', prefix: 'GA', count: 4, rate: 1800 },
    { code: 'PVT-B', name: 'Private Suites', wardType: 'PRIVATE', floor: '4th Floor', prefix: 'PV', count: 3, rate: 5200 },
    { code: 'ICU-1', name: 'Surgical & Medical ICU', wardType: 'ICU', floor: '3rd Floor', prefix: 'ICU', count: 4, rate: 9500 },
    { code: 'EMR-1', name: 'Emergency Triage Bays', wardType: 'EMERGENCY', floor: 'Ground Floor', prefix: 'ER', count: 3, rate: 2500 },
  ];

  for (const w of wardDefs) {
    const ward = await prisma.ward.upsert({
      where: { branchId_code: { branchId: mainBranch.id, code: w.code } },
      update: {},
      create: {
        branchId: mainBranch.id,
        code: w.code,
        name: w.name,
        wardType: w.wardType,
        floor: w.floor,
      },
    });
    for (let i = 1; i <= w.count; i += 1) {
      const bedNumber = `${w.prefix}-0${i}`;
      await prisma.bed.upsert({
        where: { wardId_bedNumber: { wardId: ward.id, bedNumber } },
        update: {},
        create: {
          wardId: ward.id,
          bedNumber,
          bedType: w.wardType,
          status: i === 1 && w.wardType === 'ICU' ? 'OCCUPIED' : 'AVAILABLE',
          dailyRate: w.rate,
        },
      });
    }
  }

  // 6. Lab Test Catalog
  const labTests = [
    { code: 'CBC', name: 'Complete Blood Count (CBC)', category: 'Hematology', referenceRange: 'WBC 4.0-11.0 x10^9/L', unit: 'x10^9/L', price: 450 },
    { code: 'TROP-I', name: 'High-Sensitivity Troponin-I', category: 'Cardiac Biomarker', referenceRange: '< 14 ng/L', unit: 'ng/L', price: 1400 },
    { code: 'HBA1C', name: 'Glycated Hemoglobin (HbA1c)', category: 'Biochemistry', referenceRange: '4.0 - 5.6 %', unit: '%', price: 650 },
    { code: 'LIPID', name: 'Lipid Profile Panel', category: 'Biochemistry', referenceRange: 'LDL < 100 mg/dL', unit: 'mg/dL', price: 850 },
  ];
  for (const t of labTests) {
    await prisma.labTestCatalog.upsert({
      where: { code: t.code },
      update: t,
      create: t,
    });
  }

  // 7. Pharmacy Medicines & Batches (including 1 expired batch to enforce expiry lock!)
  const med1 = await prisma.pharmacyMedicine.upsert({
    where: { branchId_sku: { branchId: mainBranch.id, sku: 'MED-AMOX-500' } },
    update: {},
    create: {
      branchId: mainBranch.id,
      sku: 'MED-AMOX-500',
      genericName: 'Amoxicillin',
      brandName: 'MoxCare 500',
      category: 'Antibiotic',
      dosageForm: 'Capsule',
      strength: '500mg',
      reorderLevel: 50,
      unitPrice: 12,
    },
  });

  await prisma.pharmacyBatch.upsert({
    where: { medicineId_batchNumber: { medicineId: med1.id, batchNumber: 'BATCH-ACTIVE-2027' } },
    update: {},
    create: {
      medicineId: med1.id,
      batchNumber: 'BATCH-ACTIVE-2027',
      expiryDate: new Date('2027-11-30'),
      quantity: 240,
    },
  });

  await prisma.pharmacyBatch.upsert({
    where: { medicineId_batchNumber: { medicineId: med1.id, batchNumber: 'BATCH-EXPIRED-2025' } },
    update: {},
    create: {
      medicineId: med1.id,
      batchNumber: 'BATCH-EXPIRED-2025',
      expiryDate: new Date('2025-06-30'),
      quantity: 15,
    },
  });

  // 8. Insurance Providers, Blood Units, Ambulances, Operation Theatre
  await prisma.insuranceProvider.upsert({
    where: { tpaCode: 'TPA-STAR' },
    update: {},
    create: { name: 'Star Health & Allied TPA (Sample)', tpaCode: 'TPA-STAR', phone: '+91 1800-102-4477' },
  });

  await prisma.bloodUnit.upsert({
    where: { bagNumber: 'BB-2026-O-POS-01' },
    update: {},
    create: {
      branchId: mainBranch.id,
      bagNumber: 'BB-2026-O-POS-01',
      bloodGroup: 'O+',
      component: 'PRBC',
      expiresAt: new Date('2027-02-15'),
      status: 'AVAILABLE',
    },
  });

  await prisma.ambulanceUnit.upsert({
    where: { vehicleNumber: 'KA-01-EM-3601' },
    update: {},
    create: {
      branchId: mainBranch.id,
      vehicleNumber: 'KA-01-EM-3601',
      unitType: 'ALS',
      driverName: 'Sample Driver K. Verma',
      status: 'AVAILABLE',
    },
  });

  await prisma.operationTheatre.upsert({
    where: { branchId_otCode: { branchId: mainBranch.id, otCode: 'OT-01' } },
    update: {},
    create: {
      branchId: mainBranch.id,
      otCode: 'OT-01',
      name: 'Modular Cardiac & Neuro Theatre 1',
      status: 'AVAILABLE',
    },
  });

  // 9. Public Notices, Health Packages & Sample Feedback (Public Website)
  const existingNotice = await prisma.publicNotice.findFirst({ where: { hospitalId: hospital.id } });
  if (!existingNotice) {
    await prisma.publicNotice.createMany({
      data: [
        {
          hospitalId: hospital.id,
          title: '24/7 Emergency & Cardiac Triage Operational',
          category: 'EMERGENCY',
          content: 'Sample Notice: Main Central Campus trauma bays and cath lab operate round the clock.',
          isLive: true,
        },
        {
          hospitalId: hospital.id,
          title: 'Annual Preventive Cardiac & Metabolic Screening Camp',
          category: 'HEALTH_CAMP',
          content: 'Sample Notice: Walk-in preventive screening available Monday–Saturday, 8:00 AM – 1:00 PM.',
          isLive: true,
        },
      ],
    });
  }

  const existingPkg = await prisma.healthPackage.findFirst({ where: { hospitalId: hospital.id } });
  if (!existingPkg) {
    await prisma.healthPackage.createMany({
      data: [
        {
          hospitalId: hospital.id,
          name: 'MICRO360 Executive Wellness Checkup (Sample)',
          category: 'Comprehensive',
          testsCount: 64,
          price: 2999,
          description: 'Includes CBC, Lipid Profile, HbA1c, Liver & Renal Panels, ECG, and Physician Consultation.',
        },
        {
          hospitalId: hospital.id,
          name: 'Cardiac Shield Preventive Panel (Sample)',
          category: 'Cardiology',
          testsCount: 38,
          price: 3999,
          description: 'Includes High-Sensitivity Troponin, 2D Echo screening, Lipid Panel, and Cardiologist Review.',
        },
        {
          hospitalId: hospital.id,
          name: 'Senior Citizen Holistic Screening (Sample)',
          category: 'Geriatric',
          testsCount: 52,
          price: 3499,
          description: 'Includes Bone Profile, Vitamin D & B12, Renal Panel, Thyroid, and Vision Screening.',
        },
      ],
    });
  }

  const existingFeedback = await prisma.patientFeedback.findFirst();
  if (!existingFeedback) {
    await prisma.patientFeedback.createMany({
      data: [
        {
          patientId: samplePatient.id,
          authorName: 'Sample Patient Feedback A.',
          department: 'Cardiology',
          rating: 5,
          comment: 'Sample Testimonial: Smooth OPD token queue and prompt diagnostic lab reporting.',
          isPublic: true,
        },
        {
          authorName: 'Sample Patient Feedback R.',
          department: 'Orthopedics',
          rating: 5,
          comment: 'Sample Testimonial: Transparent billing and caring nursing handover during inpatient stay.',
          isPublic: true,
        },
      ],
    });
  }

  // 10. Phase 2 Normalized Lookups (Roles, Permissions, Specializations, Categories, Suppliers, Settings)
  const roleSeeds = [
    { code: 'SUPER_ADMIN', name: 'Super Administrator', portalKey: 'SUPER_ADMIN' },
    { code: 'HOSPITAL_ADMIN', name: 'Hospital Administrator', portalKey: 'SUPER_ADMIN' },
    { code: 'BRANCH_ADMIN', name: 'Branch Administrator', portalKey: 'SUPER_ADMIN' },
    { code: 'DOCTOR', name: 'Doctor', portalKey: 'DOCTOR' },
    { code: 'NURSE', name: 'Nurse', portalKey: 'NURSE' },
    { code: 'RECEPTIONIST', name: 'Receptionist', portalKey: 'RECEPTION' },
    { code: 'LAB_TECHNICIAN', name: 'Lab Technician', portalKey: 'DOCTOR' },
    { code: 'RADIOLOGIST', name: 'Radiologist', portalKey: 'DOCTOR' },
    { code: 'PHARMACIST', name: 'Pharmacist', portalKey: 'FINANCE' },
    { code: 'ACCOUNTANT', name: 'Accountant', portalKey: 'FINANCE' },
    { code: 'BILLING_STAFF', name: 'Billing Staff', portalKey: 'BILLING' },
    { code: 'HR_MANAGER', name: 'HR Manager', portalKey: 'SUPER_ADMIN' },
    { code: 'INVENTORY_MANAGER', name: 'Inventory Manager', portalKey: 'SUPER_ADMIN' },
    { code: 'INSURANCE_MANAGER', name: 'Insurance Manager', portalKey: 'FINANCE' },
    { code: 'BLOOD_BANK_TECHNICIAN', name: 'Blood Bank Technician', portalKey: 'DOCTOR' },
    { code: 'DIETICIAN', name: 'Dietician', portalKey: 'NURSE' },
    { code: 'MAINTENANCE_MANAGER', name: 'Maintenance Manager', portalKey: 'SUPER_ADMIN' },
    { code: 'AMBULANCE_MANAGER', name: 'Ambulance Manager', portalKey: 'RECEPTION' },
    { code: 'OT_MANAGER', name: 'OT Manager', portalKey: 'NURSE' },
    { code: 'MEDICAL_RECORDS_OFFICER', name: 'Medical Records Officer', portalKey: 'SUPER_ADMIN' },
    { code: 'QUALITY_MANAGER', name: 'Quality Manager', portalKey: 'SUPER_ADMIN' },
    { code: 'PATIENT', name: 'Patient', portalKey: 'PATIENT' },
    { code: 'AUTHORIZED_PATIENT_ATTENDANT', name: 'Authorized Patient Attendant', portalKey: 'PATIENT' },
  ];

  const rolesMap = {};
  for (const r of roleSeeds) {
    rolesMap[r.code] = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, portalKey: r.portalKey },
      create: r,
    });
  }

  const permSeeds = [
    { code: '*', module: 'system', description: 'Full unrestricted enterprise access' },
    { code: 'patients:manage', module: 'patients', description: 'Register and update patient records' },
    { code: 'appointments:manage', module: 'appointments', description: 'Schedule and manage OPD appointments' },
    { code: 'opd:manage', module: 'clinical', description: 'Conduct OPD consultations and prescriptions' },
    { code: 'ipd:manage', module: 'admissions', description: 'Admit, transfer, and discharge inpatients' },
    { code: 'nursing:care', module: 'nursing', description: 'Record vitals, MAR, and nursing notes' },
    { code: 'lab:process', module: 'diagnostics', description: 'Process laboratory samples and results' },
    { code: 'radiology:report', module: 'diagnostics', description: 'Schedule imaging and sign radiology reports' },
    { code: 'pharmacy:dispense', module: 'pharmacy', description: 'Dispense medicines from valid batches' },
    { code: 'billing:manage', module: 'finance', description: 'Generate invoices, record payments, and refunds' },
    { code: 'insurance:manage', module: 'finance', description: 'Manage pre-auth and TPA claims' },
    { code: 'portal:self', module: 'patient-portal', description: 'Access self medical records and bills' },
  ];

  const permsMap = {};
  for (const p of permSeeds) {
    permsMap[p.code] = await prisma.permission.upsert({
      where: { code: p.code },
      update: { module: p.module, description: p.description },
      create: p,
    });
  }

  await prisma.rolePermission.upsert({
    where: { role_permission: { role: 'SUPER_ADMIN', permission: '*' } },
    update: { roleId: rolesMap.SUPER_ADMIN.id, permissionId: permsMap['*'].id },
    create: {
      role: 'SUPER_ADMIN',
      roleId: rolesMap.SUPER_ADMIN.id,
      permission: '*',
      permissionId: permsMap['*'].id,
      module: 'system',
    },
  });

  await prisma.specialization.upsert({
    where: { code: 'SPEC-CARD' },
    update: {},
    create: {
      code: 'SPEC-CARD',
      name: 'Interventional Cardiology',
      departmentId: departmentsByCode.CARD.id,
      description: 'Coronary angiography, angioplasty, and heart failure management.',
    },
  });

  await prisma.medicineCategory.upsert({
    where: { code: 'CAT-ABX' },
    update: {},
    create: { code: 'CAT-ABX', name: 'Antibiotics', description: 'Broad-spectrum antimicrobials' },
  });

  await prisma.inventoryCategory.upsert({
    where: { code: 'INV-CLIN' },
    update: {},
    create: { code: 'INV-CLIN', name: 'Clinical Consumables', description: 'Sterile surgical and ward supplies' },
  });

  const supMed = await prisma.supplier.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'SUP-MED-01' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      code: 'SUP-MED-01',
      name: 'Apex Healthcare Distributors (Sample)',
      contactName: 'Sample Vendor Contact',
      phone: '+91-80-4100-2200',
      category: 'Medical & Surgical Supplies',
      paymentTerms: 'Net 30',
    },
  });

  await prisma.inventoryItem.upsert({
    where: { branchId_itemCode: { branchId: mainBranch.id, itemCode: 'ITM-GLV-01' } },
    update: {},
    create: {
      branchId: mainBranch.id,
      supplierId: supMed.id,
      itemCode: 'ITM-GLV-01',
      name: 'Sterile Surgical Gloves (Size 7.5)',
      category: 'OT Consumables',
      itemType: 'CONSUMABLE',
      unit: 'Box',
      sku: 'GLV-75-STERILE',
      stockQty: 120,
      minStockLevel: 25,
      maxStockLevel: 500,
      reorderLevel: 35,
      unitCost: 420,
      purchasePrice: 420,
      storageLocation: 'Central Medical Store',
      departmentCode: 'OT',
    },
  });

  await prisma.assetEquipment.upsert({
    where: { assetCode: 'AST-MON-001' },
    update: {},
    create: {
      branchId: mainBranch.id,
      assetCode: 'AST-MON-001',
      name: 'Multi-Parameter ICU Patient Monitor',
      category: 'Patient Monitors',
      manufacturer: 'Philips Medical (Sample)',
      model: 'IntelliVue MX450',
      serialNumber: 'SN-M360-ICU-001',
      purchaseCost: 240000,
      supplierId: supMed.id,
      assignedDepartment: 'ICU',
      location: 'ICU-01 Bedside',
      condition: 'EXCELLENT',
      status: 'OPERATIONAL',
      nextMaintenanceAt: new Date(Date.now() + 90 * 86400000),
    },
  });

  await prisma.hospitalSetting.upsert({
    where: { hospitalId_settingKey: { hospitalId: hospital.id, settingKey: 'MRN_PREFIX' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      settingKey: 'MRN_PREFIX',
      settingValue: 'M360-PAT',
      category: 'REGISTRATION',
      updatedBy: 'System Seed',
    },
  });

  for (const day of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
    await prisma.workingHour.upsert({
      where: { branchId_dayOfWeek: { branchId: mainBranch.id, dayOfWeek: day } },
      update: {},
      create: { branchId: mainBranch.id, dayOfWeek: day, openTime: '08:00', closeTime: '20:00' },
    });
  }

  // 10. Baseline Doctor Schedules, Holidays, Hospital Policies & Sample Clinical Records (if empty)
  const docUser = usersByEmail['doctor@micro360.local'];
  const docProfile = docUser
    ? await prisma.staffProfile.findUnique({ where: { userId: docUser.id } })
    : null;

  if (docProfile) {
    for (const day of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
      await prisma.appointmentSchedule.upsert({
        where: {
          doctorId_branchId_dayOfWeek: {
            doctorId: docProfile.id,
            branchId: mainBranch.id,
            dayOfWeek: day,
          },
        },
        update: {},
        create: {
          doctorId: docProfile.id,
          branchId: mainBranch.id,
          dayOfWeek: day,
          startTime: '09:00',
          endTime: '17:00',
          slotDurationMin: 15,
          maxTokens: 28,
          isActive: true,
        },
      });
    }
  }

  if ((await prisma.holiday.count()) === 0) {
    await prisma.holiday.createMany({
      data: [
        { branchId: mainBranch.id, name: 'Republic Day (OPD Closed, ER 24x7)', date: new Date('2026-01-26') },
        { branchId: mainBranch.id, name: 'Independence Day (OPD Closed, ER 24x7)', date: new Date('2026-08-15') },
      ],
    });
  }

  if ((await prisma.hospitalPolicy.count()) === 0) {
    await prisma.hospitalPolicy.createMany({
      data: [
        {
          hospitalId: hospital.id,
          title: 'NABH Patient Data Confidentiality & RBAC Policy',
          category: 'GOVERNANCE',
          summary: 'Strict least-privilege clinical access and tamper-evident audit logging for patient records.',
        },
        {
          hospitalId: hospital.id,
          title: 'Pharmacy FEFO & Expired Stock Lock Protocol',
          category: 'CLINICAL_SAFETY',
          summary: 'All dispensing transactions strictly enforce batch expiry lock and First-Expiry-First-Out inventory rules.',
        },
      ],
    });
  }

  if (samplePatient) {
    if ((await prisma.allergy.count()) === 0) {
      await prisma.allergy.create({
        data: {
          patientId: samplePatient.id,
          allergen: 'Penicillin (Sample Seed)',
          reaction: 'Mild cutaneous urticaria',
          severity: 'MODERATE',
        },
      });
    }
    if ((await prisma.diagnosis.count()) === 0) {
      await prisma.diagnosis.create({
        data: {
          patientId: samplePatient.id,
          icdCode: 'I10',
          description: 'Essential Primary Hypertension (Baseline Sample)',
          isPrimary: true,
          diagnosedBy: 'Dr. Elena Vance',
        },
      });
    }
    if (docProfile && (await prisma.treatmentPlan.count()) === 0) {
      await prisma.treatmentPlan.create({
        data: {
          patientId: samplePatient.id,
          doctorId: docProfile.id,
          title: 'Baseline Hypertension Monitoring Plan (Sample)',
          goals: 'Maintain resting BP < 130/80 mmHg',
          instructions: 'Low-sodium DASH diet, home BP monitoring twice weekly, follow-up in 14 days.',
          status: 'ACTIVE',
        },
      });
    }
    if ((await prisma.medicalRecord.count()) === 0) {
      await prisma.medicalRecord.create({
        data: {
          patientId: samplePatient.id,
          recordType: 'CONSULTATION',
          title: 'Initial Baseline Cardiology Assessment (Sample)',
          summary: 'Routine cardiac wellness baseline review recorded with ECG within normal sinus rhythm.',
          recordedBy: 'Dr. Elena Vance',
          isConfidential: false,
        },
      });
    }
  }

  console.log('Seed complete for MICRO360 Enterprise ERP (micro360_erp).');
  console.log('Development Super Admin: superadmin@micro360.local');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
