import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const dotenv = require('../../backend/node_modules/dotenv');
dotenv.config({ path: new URL('../../backend/.env', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
const { PrismaClient } = require('../../backend/node_modules/@prisma/client');
const bcrypt = require('../../backend/node_modules/bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding fresh MICRO360 Smart Hospital database (micro360_smart_hms)...');
  const hash = await bcrypt.hash('Micro360@Demo1', 10);
  const adminHash = await bcrypt.hash('Micro360@Super1', 10);

  // 1. Hospital & Branches
  const hospital = await prisma.hospital.upsert({
    where: { code: 'MICRO360-SMART' },
    update: {},
    create: {
      code: 'MICRO360-SMART',
      name: 'MICRO360 Smart Multi-Speciality Hospital',
      address: '100 MedTech Park, Innovation City (Synthetic Address)',
      phone: '+91-80-4000-3600',
      email: 'support@micro360.demo',
    },
  });

  const mainBranch = await prisma.branch.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'MAIN' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      code: 'MAIN',
      name: 'Central Flagship Campus',
      city: 'Bengaluru',
      phone: '+91-80-4000-3601',
      isMain: true,
    },
  });

  await prisma.branch.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'WEST' } },
    update: {},
    create: {
      hospitalId: hospital.id,
      code: 'WEST',
      name: 'West Surgical Wing',
      city: 'Bengaluru',
      phone: '+91-80-4000-3602',
      isMain: false,
    },
  });

  // 1b. Architectural Hospital Floors
  const floorSeeds = [
    ['F1', 'Floor 01 — Atrium & Emergency', 'Reception, Emergency Bay & Radiology', 1],
    ['F2', 'Floor 02 — Outpatient Clinics & Pharmacy', 'Consultation Suites, Pharmacy & Billing', 2],
    ['F3', 'Floor 03 — Inpatient Suites, ICU & OT', 'Patient Suites, Operation Theatres & Critical Care', 3],
    ['F4', 'Floor 04 — Diagnostics Lab & Administration', 'Pathology Analyzers, Governance & Helipad', 4],
  ];
  for (const [code, name, wingsSummary, sortOrder] of floorSeeds) {
    await prisma.hospitalFloor.upsert({
      where: { hospitalId_code: { hospitalId: hospital.id, code } },
      update: { name, wingsSummary, sortOrder },
      create: { hospitalId: hospital.id, code, name, wingsSummary, sortOrder },
    });
  }

  // 2. Roles & Permissions
  const roleSeeds = [
    ['SUPER_ADMIN', 'Super Admin', 'SUPER_ADMIN'],
    ['HOSPITAL_ADMIN', 'Hospital Admin', 'HOSPITAL_ADMIN'],
    ['PATIENT', 'Patient', 'PATIENT'],
    ['RECEPTIONIST', 'Receptionist', 'RECEPTION'],
    ['DOCTOR', 'Doctor', 'DOCTOR'],
    ['NURSE', 'Nurse', 'NURSE'],
    ['OPD_COORDINATOR', 'OPD Coordinator', 'OPD'],
    ['IPD_COORDINATOR', 'IPD Coordinator', 'IPD'],
    ['EMERGENCY_COORDINATOR', 'Emergency Coordinator', 'EMERGENCY'],
    ['LAB_TECHNICIAN', 'Lab Technician', 'LABORATORY'],
    ['RADIOLOGIST', 'Radiologist', 'RADIOLOGY'],
    ['PHARMACIST', 'Pharmacist', 'PHARMACY'],
    ['BILLING_OFFICER', 'Billing Officer', 'BILLING'],
    ['INSURANCE_COORDINATOR', 'Insurance Coordinator', 'INSURANCE'],
    ['OT_MANAGER', 'OT Manager', 'OPERATION_THEATRE'],
    ['BED_MANAGER', 'Ward & Bed Manager', 'WARD_BED'],
    ['INVENTORY_MANAGER', 'Inventory Manager', 'INVENTORY'],
    ['HR_MANAGER', 'HR Manager', 'HR'],
    ['ANALYTICS_OFFICER', 'Analytics Officer', 'ANALYTICS'],
  ];

  const rolesMap = {};
  for (const [code, name, portalKey] of roleSeeds) {
    rolesMap[code] = await prisma.role.upsert({
      where: { code },
      update: { name, portalKey },
      create: { code, name, portalKey },
    });
  }

  const permSeeds = [
    ['*', 'governance', 'Unrestricted super-admin control'],
    ['patients:read', 'patients', 'View authorized patient demographics'],
    ['clinical:write', 'clinical', 'Create consultations, diagnoses & prescriptions'],
    ['nursing:care', 'nursing', 'Record vitals, MAR & nursing notes'],
    ['diagnostics:release', 'diagnostics', 'Process and release lab/radiology reports'],
    ['pharmacy:dispense', 'pharmacy', 'Dispense verified prescriptions'],
    ['finance:manage', 'finance', 'Create invoices & process payments'],
    ['operations:manage', 'operations', 'Manage beds, OT, inventory & HR'],
  ];
  const permsMap = {};
  for (const [code, module, description] of permSeeds) {
    permsMap[code] = await prisma.permission.upsert({
      where: { code },
      update: { module, description },
      create: { code, module, description },
    });
  }
  await prisma.rolePermission.upsert({
    where: { roleId_permissionId: { roleId: rolesMap.SUPER_ADMIN.id, permissionId: permsMap['*'].id } },
    update: {},
    create: { roleId: rolesMap.SUPER_ADMIN.id, permissionId: permsMap['*'].id },
  });

  // 3. Departments
  const deptDefs = [
    ['CARD', 'Cardiology', 'CLINICAL', '3rd Floor'],
    ['NEUR', 'Neurology', 'CLINICAL', '4th Floor'],
    ['ORTH', 'Orthopedics', 'CLINICAL', '2nd Floor'],
    ['PEDI', 'Pediatrics', 'CLINICAL', '1st Floor'],
    ['GMED', 'General Medicine', 'CLINICAL', '1st Floor'],
    ['EMER', 'Emergency & Trauma', 'CLINICAL', 'Ground Floor'],
    ['LABS', 'Laboratory Services', 'DIAGNOSTIC', '1st Floor'],
    ['RADI', 'Radiology & Imaging', 'DIAGNOSTIC', 'Ground Floor'],
    ['PHAR', 'Clinical Pharmacy', 'SUPPORT', 'Ground Floor'],
    ['NURS', 'Nursing Operations', 'SUPPORT', 'All Floors'],
    ['ADMN', 'Hospital Administration', 'ADMIN', '5th Floor'],
  ];
  const depts = {};
  for (const [code, name, category, floor] of deptDefs) {
    depts[code] = await prisma.department.upsert({
      where: { hospitalId_code: { hospitalId: hospital.id, code } },
      update: {},
      create: { hospitalId: hospital.id, code, name, category, floor, description: `[DEMO] ${name} wing` },
    });
  }

  // 4. All 19 Demo Accounts + Staff Profiles
  const accounts = [
    { email: 'superadmin@micro360.demo', username: 'superadmin', firstName: 'Raghav', lastName: 'Subramanian', role: 'SUPER_ADMIN', phone: '+91-90100-00001', pwd: adminHash, emp: 'EMP-0001', dept: 'ADMN', desig: 'Chief Platform Administrator', spec: 'Healthcare Governance', fee: 0 },
    { email: 'admin@micro360.demo', username: 'hospitaladmin', firstName: 'Ananya', lastName: 'Deshmukh', role: 'HOSPITAL_ADMIN', phone: '+91-90100-00002', pwd: hash, emp: 'EMP-0002', dept: 'ADMN', desig: 'Medical Superintendent', spec: 'Hospital Administration', fee: 0 },
    { email: 'reception@micro360.demo', username: 'reception.desk', firstName: 'Rohan', lastName: 'Kulkarni', role: 'RECEPTIONIST', phone: '+91-90100-00004', pwd: hash, emp: 'REC-0004', dept: 'GMED', desig: 'Front Desk Coordinator', spec: 'Patient Relations', fee: 0 },
    { email: 'doctor@micro360.demo', username: 'dr.elena', firstName: 'Elena', lastName: 'Vance', role: 'DOCTOR', phone: '+91-90100-00005', pwd: hash, emp: 'DOC-1001', dept: 'CARD', desig: 'Senior Cardiologist', spec: 'Interventional Cardiology', qual: 'MD, DM (Cardiology)', exp: 14, fee: 1200 },
    { email: 'dr.neuro@micro360.demo', username: 'dr.aarav', firstName: 'Aarav', lastName: 'Narayanan', role: 'DOCTOR', phone: '+91-90100-00021', pwd: hash, emp: 'DOC-1002', dept: 'NEUR', desig: 'Consultant Neurologist', spec: 'Stroke & Neurocritical Care', qual: 'MD, DM (Neurology)', exp: 11, fee: 1100 },
    { email: 'dr.ortho@micro360.demo', username: 'dr.meera.o', firstName: 'Meera', lastName: 'Krishnan', role: 'DOCTOR', phone: '+91-90100-00022', pwd: hash, emp: 'DOC-1003', dept: 'ORTH', desig: 'Orthopedic Surgeon', spec: 'Arthroplasty & Trauma', qual: 'MS (Ortho)', exp: 10, fee: 1000 },
    { email: 'nurse@micro360.demo', username: 'nurse.priya', firstName: 'Priya', lastName: 'Menon', role: 'NURSE', phone: '+91-90100-00006', pwd: hash, emp: 'NUR-2001', dept: 'NURS', desig: 'ICU Nursing Lead', spec: 'Critical Care Nursing', qual: 'B.Sc Nursing', exp: 8, fee: 0 },
    { email: 'opd@micro360.demo', username: 'opd.coord', firstName: 'Sanjay', lastName: 'Bhat', role: 'OPD_COORDINATOR', phone: '+91-90100-00007', pwd: hash, emp: 'OPD-0007', dept: 'GMED', desig: 'OPD Floor Coordinator', spec: 'Outpatient Flow', fee: 0 },
    { email: 'ipd@micro360.demo', username: 'ipd.coord', firstName: 'Neha', lastName: 'Joshi', role: 'IPD_COORDINATOR', phone: '+91-90100-00008', pwd: hash, emp: 'IPD-0008', dept: 'CARD', desig: 'IPD Admission Coordinator', spec: 'Inpatient Coordination', fee: 0 },
    { email: 'emergency@micro360.demo', username: 'er.coord', firstName: 'Deepak', lastName: 'Patel', role: 'EMERGENCY_COORDINATOR', phone: '+91-90100-00009', pwd: hash, emp: 'EMR-0009', dept: 'EMER', desig: 'ER Triage Lead', spec: 'Emergency Medicine', fee: 0 },
    { email: 'lab@micro360.demo', username: 'lab.meera', firstName: 'Meera', lastName: 'Iyer', role: 'LAB_TECHNICIAN', phone: '+91-90100-00010', pwd: hash, emp: 'LAB-0010', dept: 'LABS', desig: 'Senior Lab Pathologist Tech', spec: 'Hematology & Biochemistry', fee: 0 },
    { email: 'radiology@micro360.demo', username: 'rad.arjun', firstName: 'Arjun', lastName: 'Rao', role: 'RADIOLOGIST', phone: '+91-90100-00011', pwd: hash, emp: 'RAD-0011', dept: 'RADI', desig: 'Consultant Radiologist', spec: 'CT / MRI Diagnostics', qual: 'MD (Radiodiagnosis)', fee: 0 },
    { email: 'pharmacy@micro360.demo', username: 'pharm.sneha', firstName: 'Sneha', lastName: 'Kapoor', role: 'PHARMACIST', phone: '+91-90100-00012', pwd: hash, emp: 'PHR-0012', dept: 'PHAR', desig: 'Chief Clinical Pharmacist', spec: 'FEFO & Pharmacotherapy', fee: 0 },
    { email: 'billing@micro360.demo', username: 'bill.kavya', firstName: 'Kavya', lastName: 'Sharma', role: 'BILLING_OFFICER', phone: '+91-90100-00013', pwd: hash, emp: 'BIL-0013', dept: 'ADMN', desig: 'Senior Billing Officer', spec: 'Hospital Revenue Cycle', fee: 0 },
    { email: 'insurance@micro360.demo', username: 'tpa.vivek', firstName: 'Vivek', lastName: 'Malhotra', role: 'INSURANCE_COORDINATOR', phone: '+91-90100-00014', pwd: hash, emp: 'INS-0014', dept: 'ADMN', desig: 'Insurance & TPA Lead', spec: 'Cashless Claims', fee: 0 },
    { email: 'ot@micro360.demo', username: 'ot.manager', firstName: 'Karthik', lastName: 'Reddy', role: 'OT_MANAGER', phone: '+91-90100-00015', pwd: hash, emp: 'OTM-0015', dept: 'CARD', desig: 'OT Floor Supervisor', spec: 'Perioperative Logistics', fee: 0 },
    { email: 'beds@micro360.demo', username: 'bed.manager', firstName: 'Divya', lastName: 'Nair', role: 'BED_MANAGER', phone: '+91-90100-00016', pwd: hash, emp: 'BED-0016', dept: 'NURS', desig: 'Bed Control Officer', spec: 'Ward Turnaround', fee: 0 },
    { email: 'inventory@micro360.demo', username: 'inv.vikram', firstName: 'Vikram', lastName: 'Mehta', role: 'INVENTORY_MANAGER', phone: '+91-90100-00017', pwd: hash, emp: 'INV-0017', dept: 'PHAR', desig: 'Supply Chain Manager', spec: 'Medical Procurement', fee: 0 },
    { email: 'hr@micro360.demo', username: 'hr.manager', firstName: 'Pooja', lastName: 'Sen', role: 'HR_MANAGER', phone: '+91-90100-00018', pwd: hash, emp: 'HRM-0018', dept: 'ADMN', desig: 'HR & Payroll Director', spec: 'Workforce Compliance', fee: 0 },
    { email: 'analytics@micro360.demo', username: 'analytics.lead', firstName: 'Siddharth', lastName: 'Rao', role: 'ANALYTICS_OFFICER', phone: '+91-90100-00019', pwd: hash, emp: 'ANL-0019', dept: 'ADMN', desig: 'Clinical Analytics Lead', spec: 'BI & Quality Metrics', fee: 0 },
  ];

  const users = {};
  const staffMap = {};
  for (const a of accounts) {
    const u = await prisma.user.upsert({
      where: { email: a.email },
      update: { isActive: true },
      create: {
        hospitalId: hospital.id,
        branchId: mainBranch.id,
        email: a.email,
        username: a.username,
        passwordHash: a.pwd,
        firstName: a.firstName,
        lastName: a.lastName,
        phone: a.phone,
        role: a.role,
      },
    });
    users[a.email] = u;
    const sp = await prisma.staffProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: {
        userId: u.id,
        departmentId: depts[a.dept].id,
        employeeCode: a.emp,
        designation: a.desig,
        specialization: a.spec,
        qualification: a.qual || 'MHA / B.Sc [DEMO]',
        experienceYears: a.exp || 6,
        consultationFee: a.fee || 0,
      },
    });
    staffMap[a.email] = sp;
    if (a.role === 'DOCTOR') {
      for (const day of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
        await prisma.doctorSchedule.upsert({
          where: { doctorId_dayOfWeek: { doctorId: sp.id, dayOfWeek: day } },
          update: {},
          create: { doctorId: sp.id, dayOfWeek: day, startTime: '09:00', endTime: '17:00', slotMins: 30 },
        });
      }
    }
  }

  // 5. Patient Demo User + Interconnected Synthetic Patients
  const patUser = await prisma.user.upsert({
    where: { email: 'patient@micro360.demo' },
    update: { isActive: true },
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      email: 'patient@micro360.demo',
      username: 'patient.demo',
      passwordHash: hash,
      firstName: 'Aarav',
      lastName: 'Sharma [DEMO]',
      phone: '+91-90100-00003',
      role: 'PATIENT',
    },
  });

  const patient1 = await prisma.patient.upsert({
    where: { mrn: 'M360-2026-0001' },
    update: {},
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      userId: patUser.id,
      mrn: 'M360-2026-0001',
      firstName: 'Aarav',
      lastName: 'Sharma [DEMO]',
      dateOfBirth: new Date('1991-06-14'),
      gender: 'MALE',
      bloodGroup: 'O+',
      phone: '+91-90100-00003',
      email: 'patient@micro360.demo',
      address: '[DEMO] 24 Innovation Avenue, Bengaluru',
      emergencyContact: 'Meera Sharma [DEMO]',
      emergencyPhone: '+91-90100-99001',
      allergies: 'Penicillin (Synthetic)',
      medicalHistory: 'Mild seasonal rhinitis [DEMO]',
    },
  });

  const patient2 = await prisma.patient.upsert({
    where: { mrn: 'M360-2026-0002' },
    update: {},
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      mrn: 'M360-2026-0002',
      firstName: 'Diya',
      lastName: 'Kapoor [DEMO]',
      dateOfBirth: new Date('1986-11-22'),
      gender: 'FEMALE',
      bloodGroup: 'A+',
      phone: '+91-90100-00092',
      email: 'diya.demo@example.test',
      address: '[DEMO] 18 Lakeview Block, Bengaluru',
      emergencyContact: 'Rohan Kapoor [DEMO]',
      emergencyPhone: '+91-90100-99002',
      allergies: 'Sulfa drugs (Synthetic)',
      medicalHistory: 'Hypertension controlled [DEMO]',
    },
  });

  // 6. Wards & Beds
  const wardDefs = [
    ['GEN-A', 'General Care Ward A', 'GENERAL', '2nd Floor', 'GA', 4, 1800],
    ['ICU-1', 'Cardiac & Surgical ICU', 'ICU', '3rd Floor', 'ICU', 4, 8500],
    ['PVT-B', 'Private Suites Wing B', 'PRIVATE', '4th Floor', 'PV', 2, 4800],
    ['EMR-1', 'Emergency Stabilization Bays', 'EMERGENCY', 'Ground Floor', 'ER', 2, 2200],
  ];
  const createdBeds = [];
  for (const [code, name, wardType, floor, prefix, count, rate] of wardDefs) {
    const ward = await prisma.ward.upsert({
      where: { branchId_code: { branchId: mainBranch.id, code } },
      update: {},
      create: { branchId: mainBranch.id, code, name, wardType, floor },
    });
    for (let i = 1; i <= count; i++) {
      const bedNumber = `${prefix}-0${i}`;
      const bed = await prisma.bed.upsert({
        where: { wardId_bedNumber: { wardId: ward.id, bedNumber } },
        update: {},
        create: { wardId: ward.id, bedNumber, status: i === 1 && wardType === 'ICU' ? 'OCCUPIED' : 'AVAILABLE', dailyRate: rate },
      });
      createdBeds.push(bed);
    }
  }

  // 7. Lab Tests & Medicines & Suppliers & Inventory & Providers & OT
  const labDefs = [
    ['CBC', 'Complete Blood Count (CBC)', 'Hematology', 'EDTA Whole Blood', '4.0-11.0', 'x10^9/L', 450],
    ['TROP-I', 'High-Sensitivity Troponin-I', 'Cardiac', 'Serum', '< 14', 'ng/L', 1400],
    ['LIPID', 'Lipid Profile Panel', 'Biochemistry', 'Fasting Serum', 'LDL < 100', 'mg/dL', 850],
    ['LFT', 'Liver Function Test (LFT)', 'Biochemistry', 'Serum', 'ALT < 40', 'U/L', 750],
  ];
  const labTests = {};
  for (const [code, name, category, sampleType, referenceRange, unit, price] of labDefs) {
    labTests[code] = await prisma.labTest.upsert({
      where: { code },
      update: {},
      create: { code, name, category, sampleType, referenceRange, unit, price },
    });
  }

  const medDefs = [
    ['SKU-AMOX-500', 'Amoxicillin', 'MoxCare 500 [DEMO]', 'Antibiotics', 'Capsule', '500mg', 40, 14, 'BAT-AMOX-2027', 250, '2027-12-30'],
    ['SKU-PARA-650', 'Paracetamol', 'DoloCare 650 [DEMO]', 'Analgesics', 'Tablet', '650mg', 60, 4, 'BAT-PARA-2027', 400, '2027-11-15'],
    ['SKU-ATOR-10', 'Atorvastatin', 'LipiSafe 10 [DEMO]', 'Cardiology', 'Tablet', '10mg', 30, 11, 'BAT-ATOR-2027', 180, '2028-02-20'],
  ];
  const meds = {};
  const batches = {};
  for (const [sku, genericName, brandName, category, dosageForm, strength, reorderLevel, unitPrice, batchNo, qty, exp] of medDefs) {
    const med = await prisma.medicine.upsert({
      where: { sku },
      update: {},
      create: { branchId: mainBranch.id, sku, genericName, brandName, category, dosageForm, strength, reorderLevel, unitPrice },
    });
    meds[sku] = med;
    batches[sku] = await prisma.pharmacyBatch.upsert({
      where: { medicineId_batchNumber: { medicineId: med.id, batchNumber: batchNo } },
      update: {},
      create: { medicineId: med.id, batchNumber: batchNo, quantity: qty, expiryDate: new Date(exp) },
    });
  }

  const sup = await prisma.supplier.upsert({
    where: { hospitalId_code: { hospitalId: hospital.id, code: 'SUP-MED-01' } },
    update: {},
    create: { hospitalId: hospital.id, code: 'SUP-MED-01', name: 'Apex MedSupply Corp [DEMO]', contactName: 'R. Verma', phone: '+91-80-4111-9000' },
  });

  await prisma.inventoryItem.upsert({
    where: { branchId_code: { branchId: mainBranch.id, code: 'INV-GLV-01' } },
    update: {},
    create: { branchId: mainBranch.id, supplierId: sup.id, code: 'INV-GLV-01', name: 'Sterile Surgical Gloves', category: 'Surgical Consumables', stockQty: 140, reorderLevel: 40, unitCost: 350, expiryDate: new Date('2028-06-30') },
  });
  await prisma.inventoryItem.upsert({
    where: { branchId_code: { branchId: mainBranch.id, code: 'INV-SYR-05' } },
    update: {},
    create: { branchId: mainBranch.id, supplierId: sup.id, code: 'INV-SYR-05', name: 'Disposable 5ml Syringes (Low Stock Demo)', category: 'Consumables', stockQty: 12, reorderLevel: 30, unitCost: 120, expiryDate: new Date('2028-01-15') },
  });

  const provider = await prisma.insuranceProvider.upsert({
    where: { code: 'TPA-STAR' },
    update: {},
    create: { code: 'TPA-STAR', name: 'Star Allied Health TPA [DEMO]', phone: '+91-1800-102-4477' },
  });

  const ot1 = await prisma.operationTheatre.upsert({
    where: { branchId_code: { branchId: mainBranch.id, code: 'OT-01' } },
    update: {},
    create: { branchId: mainBranch.id, code: 'OT-01', name: 'Modular Cardiac Suite 1', status: 'AVAILABLE' },
  });

  // 8. Connected Inter-Portal Baseline Journey (only insert if empty so seed stays idempotent!)
  const drElena = staffMap['doctor@micro360.demo'];
  const nursePriya = staffMap['nurse@micro360.demo'];
  if ((await prisma.appointment.count()) === 0) {
    const tomorrow = new Date(Date.now() + 86400000);
    tomorrow.setUTCHours(10, 0, 0, 0);
    const apt = await prisma.appointment.create({
      data: {
        branchId: mainBranch.id,
        appointmentNo: 'APT-2026-0001',
        tokenNumber: 1,
        patientId: patient1.id,
        doctorId: drElena.id,
        departmentId: depts.CARD.id,
        scheduledAt: tomorrow,
        status: 'CHECKED_IN',
        source: 'ONLINE',
        reason: '[DEMO] Preventive Cardiac Checkup',
        checkedInAt: new Date(),
      },
    });
    const consult = await prisma.consultation.create({
      data: {
        appointmentId: apt.id,
        patientId: patient1.id,
        doctorId: drElena.id,
        symptoms: '[DEMO] Mild exertional fatigue',
        notes: '[DEMO] Heart sounds normal, ECG sinus rhythm',
        treatmentPlan: 'Continue lifestyle modifications & lipid monitoring',
      },
    });
    await prisma.diagnosis.create({
      data: { consultationId: consult.id, patientId: patient1.id, icdCode: 'Z13.6', description: '[DEMO] Preventive Cardiovascular Screening', isPrimary: true },
    });
    const rx = await prisma.prescription.create({
      data: {
        rxNumber: 'RX-2026-0001',
        consultationId: consult.id,
        patientId: patient1.id,
        prescriberId: drElena.id,
        notes: '[DEMO] After breakfast',
        status: 'PENDING',
        items: { create: [{ medicineId: meds['SKU-ATOR-10'].id, dosage: '10mg', frequency: '0-0-1', durationDays: 10, quantity: 10, instructions: 'Bedtime' }] },
      },
    });
    await prisma.vitalSign.create({
      data: { patientId: patient1.id, bpSystolic: 122, bpDiastolic: 80, pulse: 74, temperature: 36.7, spo2: 99, respiratoryRate: 16, recordedBy: 'Priya Menon (Nurse)' },
    });
    const labOrder = await prisma.labOrder.create({
      data: {
        branchId: mainBranch.id,
        orderNo: 'LAB-2026-0001',
        patientId: patient1.id,
        testId: labTests.CBC.id,
        orderedBy: 'Dr. Elena Vance',
        sampleCode: 'SMP-2026-0001',
        status: 'RELEASED',
        releasedAt: new Date(),
      },
    });
    await prisma.labResult.create({
      data: { orderId: labOrder.id, value: '7.4', unit: 'x10^9/L', isAbnormal: false, notes: '[DEMO] Normal baseline count', enteredBy: 'Meera Iyer', verifiedBy: 'Dr. Elena Vance' },
    });
    const radOrder = await prisma.radiologyOrder.create({
      data: {
        branchId: mainBranch.id,
        orderNo: 'RAD-2026-0001',
        patientId: patient1.id,
        modality: 'XRAY',
        studyName: 'Chest X-Ray PA View [DEMO]',
        orderedBy: 'Dr. Elena Vance',
        status: 'RELEASED',
        releasedAt: new Date(),
      },
    });
    await prisma.radiologyReport.create({
      data: { orderId: radOrder.id, findings: '[DEMO] Clear bilateral lung fields', impression: 'Normal Chest Radiograph [DEMO]', radiologist: 'Dr. Arjun Rao' },
    });
    const icuBed = createdBeds.find((b) => b.bedNumber === 'ICU-01') || createdBeds[0];
    await prisma.ipdAdmission.create({
      data: {
        branchId: mainBranch.id,
        admissionNo: 'IPD-2026-0001',
        patientId: patient2.id,
        attendingDoctorId: drElena.id,
        assignedNurseId: nursePriya.id,
        bedId: icuBed.id,
        diagnosis: '[DEMO] Observation for blood pressure stabilization',
        status: 'ADMITTED',
      },
    });
    await prisma.emergencyCase.create({
      data: {
        branchId: mainBranch.id,
        caseNo: 'ER-2026-0001',
        patientId: patient2.id,
        triageLevel: 'URGENT',
        chiefComplaint: '[DEMO] Acute dizziness evaluation',
        assignedDoctor: 'Dr. Elena Vance',
        assignedNurse: 'Priya Menon',
        status: 'IN_TREATMENT',
      },
    });
    const inv = await prisma.invoice.create({
      data: {
        branchId: mainBranch.id,
        invoiceNo: 'INV-2026-0001',
        patientId: patient1.id,
        category: 'OPD',
        serviceRef: `SEED-CONSULT-${rx.id}`,
        totalAmount: 1650,
        paidAmount: 1650,
        status: 'PAID',
        items: {
          create: [
            { description: 'Cardiology Consultation (Dr. Elena Vance)', qty: 1, unitPrice: 1200, total: 1200 },
            { description: 'Complete Blood Count (CBC)', qty: 1, unitPrice: 450, total: 450 },
          ],
        },
      },
    });
    await prisma.payment.create({
      data: { invoiceId: inv.id, receiptNo: 'RCP-2026-0001', amount: 1650, method: 'UPI', transactionRef: 'SANDBOX-UPI-0001', mode: 'SANDBOX' },
    });
    const pol = await prisma.insurancePolicy.create({
      data: { patientId: patient2.id, providerId: provider.id, policyNumber: 'STAR-DEMO-9001', coverageCap: 500000, validUntil: new Date('2028-12-31') },
    });
    await prisma.insuranceClaim.create({
      data: { claimNo: `CLM-2026-${pol.policyNumber.slice(-4)}`, patientId: patient2.id, providerId: provider.id, claimedAmount: 25000, status: 'SUBMITTED' },
    });
    await prisma.surgery.create({
      data: { otId: ot1.id, patientId: patient2.id, procedureName: 'Diagnostic Coronary Angiogram [DEMO]', surgeonName: 'Dr. Elena Vance', anaesthetist: 'Dr. S. Rao [DEMO]', scheduledStart: tomorrow, checklistOk: true, status: 'SCHEDULED' },
    });
    await prisma.purchaseRequest.create({
      data: { prNumber: 'PR-2026-0001', department: 'Pharmacy', itemName: 'Disposable 5ml Syringes', quantity: 100, status: 'PENDING', requestedBy: 'Vikram Mehta' },
    });
    const po = await prisma.purchaseOrder.create({
      data: { branchId: mainBranch.id, supplierId: sup.id, poNumber: 'PO-2026-0001', itemsSummary: 'Sterile Surgical Gloves x50', totalValue: 17500, status: 'RECEIVED' },
    });
    await prisma.goodsReceipt.create({
      data: { poId: po.id, grnNumber: 'GRN-2026-0001', acceptedQty: 50, receivedBy: 'Vikram Mehta' },
    });
    await prisma.attendance.create({
      data: { staffId: drElena.id, date: new Date(), shift: 'DAY', status: 'PRESENT', notes: '[DEMO] Morning OPD Roster' },
    });
    await prisma.leaveRequest.create({
      data: { staffId: nursePriya.id, leaveType: 'CASUAL', startDate: tomorrow, endDate: tomorrow, reason: '[DEMO] Family function', status: 'PENDING' },
    });
    await prisma.payrollRecord.create({
      data: { staffId: drElena.id, payPeriod: '2026-12', grossPay: 180000, deductions: 18000, netPay: 162000, status: 'PROCESSED' },
    });
    await prisma.trainingRecord.create({
      data: { staffId: nursePriya.id, title: '[DEMO] ACLS & ICU Ventilator Certification', status: 'COMPLETED' },
    });
    await prisma.patientFeedback.create({
      data: { patientId: patient1.id, authorName: 'Aarav Sharma [DEMO]', department: 'Cardiology', rating: 5, comment: '[DEMO] Fast digital token check-in and smooth report release.' },
    });
    await prisma.notification.create({
      data: { userId: patUser.id, role: 'PATIENT', title: 'Lab Report Released [DEMO]', message: 'Your CBC report (LAB-2026-0001) is verified and ready to view.', severity: 'INFO' },
    });
    await prisma.auditLog.create({
      data: { userId: users['superadmin@micro360.demo'].id, action: 'SYSTEM_INITIAL_SEED', resource: 'System', metadata: { database: 'micro360_smart_hms' } },
    });
  }

  console.log('Seed completed cleanly for MICRO360 Smart Hospital (all 19 portals ready).');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
