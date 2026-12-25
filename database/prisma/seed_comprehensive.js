import 'dotenv/config';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { PrismaClient } = require('../../backend/node_modules/@prisma/client');
const bcrypt = require('../../backend/node_modules/bcryptjs');

const prisma = new PrismaClient();

async function main() {
  console.log('Running MICRO360 Comprehensive Idempotent Development Seed...');

  const hospital = await prisma.hospital.findFirst({ where: { isActive: true } });
  const mainBranch = await prisma.branch.findFirst({ where: { isMainBranch: true } });
  if (!hospital || !mainBranch) {
    throw new Error('Base hospital/branch missing. Run database/prisma/seed.js first.');
  }

  const demoPass = process.env.DEV_SEED_STAFF_PASSWORD || 'Micro360@Staff1';
  const staffHash = await bcrypt.hash(demoPass, 10);

  // 1. Complete 15+ Hospital Departments
  const deptDefs = [
    { code: 'CARD', name: 'Cardiology', category: 'CLINICAL', floor: '3rd Floor', description: '[DEMO] Interventional cardiology, ECG, Echo, and heart care.' },
    { code: 'NEUR', name: 'Neurology', category: 'CLINICAL', floor: '4th Floor', description: '[DEMO] Stroke unit, epilepsy, and neurodiagnostic clinic.' },
    { code: 'ORTH', name: 'Orthopedics', category: 'CLINICAL', floor: '2nd Floor', description: '[DEMO] Trauma, joint replacement, and sports medicine.' },
    { code: 'PEDI', name: 'Pediatrics', category: 'CLINICAL', floor: '1st Floor', description: '[DEMO] Neonatal, child immunization, and pediatric OPD.' },
    { code: 'DERM', name: 'Dermatology', category: 'CLINICAL', floor: '2nd Floor', description: '[DEMO] Clinical dermatology and skin allergy clinic.' },
    { code: 'GMED', name: 'General Medicine', category: 'CLINICAL', floor: '1st Floor', description: '[DEMO] Internal medicine, diabetes, and preventive care.' },
    { code: 'GSUR', name: 'General Surgery', category: 'CLINICAL', floor: '3rd Floor', description: '[DEMO] Laparoscopic and general surgical procedures.' },
    { code: 'GYNE', name: 'Gynecology', category: 'CLINICAL', floor: '4th Floor', description: '[DEMO] Obstetrics, maternity, and women health clinic.' },
    { code: 'ENT', name: 'ENT', category: 'CLINICAL', floor: '2nd Floor', description: '[DEMO] Ear, nose, throat, and audiology services.' },
    { code: 'OPHT', name: 'Ophthalmology', category: 'CLINICAL', floor: '2nd Floor', description: '[DEMO] Eye care, cataract screening, and optometry.' },
    { code: 'EMER', name: 'Emergency & Trauma', category: 'CLINICAL', floor: 'Ground Floor', description: '[DEMO] 24x7 emergency resuscitation and triage.' },
    { code: 'RADI', name: 'Radiology & Imaging', category: 'DIAGNOSTIC', floor: 'Ground Floor', description: '[DEMO] X-Ray, CT, MRI, Ultrasound, and Doppler.' },
    { code: 'LABS', name: 'Pathology & Lab', category: 'DIAGNOSTIC', floor: '1st Floor', description: '[DEMO] Hematology, biochemistry, and microbiology lab.' },
    { code: 'PHAR', name: 'Clinical Pharmacy', category: 'SUPPORT', floor: 'Ground Floor', description: '[DEMO] 24x7 inpatient and outpatient dispensing.' },
    { code: 'NURS', name: 'Nursing Services', category: 'SUPPORT', floor: 'All Floors', description: '[DEMO] Inpatient, ICU, and perioperative nursing care.' },
  ];

  const departments = {};
  for (const d of deptDefs) {
    departments[d.code] = await prisma.department.upsert({
      where: { hospitalId_code: { hospitalId: hospital.id, code: d.code } },
      update: {},
      create: { hospitalId: hospital.id, ...d, isActive: true },
    });
  }

  // 2. Specializations
  const specDefs = [
    { code: 'SPEC-CARD', name: 'Interventional Cardiology', dept: 'CARD', desc: 'Angiography, stenting, and cardiac failure care.' },
    { code: 'SPEC-NEUR', name: 'Stroke & Neurocritical Care', dept: 'NEUR', desc: 'Acute stroke thrombolysis and neuromuscular disorders.' },
    { code: 'SPEC-ORTH', name: 'Joint Replacement & Trauma', dept: 'ORTH', desc: 'Arthroplasty, fractures, and spine care.' },
    { code: 'SPEC-PEDI', name: 'Pediatric & Neonatal Care', dept: 'PEDI', desc: 'Growth monitoring, immunization, and NICU.' },
    { code: 'SPEC-DERM', name: 'Clinical Dermatology', dept: 'DERM', desc: 'Eczema, psoriasis, and cutaneous allergy diagnostics.' },
    { code: 'SPEC-GMED', name: 'Internal Medicine & Diabetology', dept: 'GMED', desc: 'Hypertension, endocrine, and infectious diseases.' },
    { code: 'SPEC-GSUR', name: 'Minimally Invasive Surgery', dept: 'GSUR', desc: 'Laparoscopic GI and hepatobiliary surgery.' },
    { code: 'SPEC-GYNE', name: 'Obstetrics & Gynecology', dept: 'GYNE', desc: 'High-risk pregnancy and laparoscopic gynecology.' },
  ];
  for (const s of specDefs) {
    await prisma.specialization.upsert({
      where: { code: s.code },
      update: {},
      create: { code: s.code, name: s.name, departmentId: departments[s.dept].id, description: `[DEMO] ${s.desc}` },
    });
  }

  // 3. Multi-Specialty Synthetic Doctors, Nurses & Attendant
  const newStaff = [
    { email: 'doctor.neuro@example.test', username: 'dr.aarav.neuro', firstName: 'Aarav', lastName: 'Narayanan', role: 'DOCTOR', phone: '+91-90000-10001', emp: 'DOC-1002', dept: 'NEUR', desig: 'Senior Neurologist [DEMO]', spec: 'Stroke & Neurocritical Care', qual: 'MD, DM (Neurology) [DEMO]', fee: 1100, shift: 'DAY' },
    { email: 'doctor.ortho@example.test', username: 'dr.meera.ortho', firstName: 'Meera', lastName: 'Krishnan', role: 'DOCTOR', phone: '+91-90000-10002', emp: 'DOC-1003', dept: 'ORTH', desig: 'Orthopedic Surgeon [DEMO]', spec: 'Joint Replacement & Trauma', qual: 'MS (Ortho) [DEMO]', fee: 1000, shift: 'DAY' },
    { email: 'doctor.peds@example.test', username: 'dr.rohit.peds', firstName: 'Rohit', lastName: 'Bansal', role: 'DOCTOR', phone: '+91-90000-10003', emp: 'DOC-1004', dept: 'PEDI', desig: 'Consultant Pediatrician [DEMO]', spec: 'Pediatric & Neonatal Care', qual: 'MD (Pediatrics) [DEMO]', fee: 800, shift: 'DAY' },
    { email: 'doctor.derm@example.test', username: 'dr.nisha.derm', firstName: 'Nisha', lastName: 'Verma', role: 'DOCTOR', phone: '+91-90000-10004', emp: 'DOC-1005', dept: 'DERM', desig: 'Consultant Dermatologist [DEMO]', spec: 'Clinical Dermatology', qual: 'MD (DVL) [DEMO]', fee: 750, shift: 'DAY' },
    { email: 'doctor.genmed@example.test', username: 'dr.sanjay.med', firstName: 'Sanjay', lastName: 'Kulkarni', role: 'DOCTOR', phone: '+91-90000-10005', emp: 'DOC-1006', dept: 'GMED', desig: 'Internal Medicine Physician [DEMO]', spec: 'Internal Medicine & Diabetology', qual: 'MD (Gen Med) [DEMO]', fee: 700, shift: 'DAY' },
    { email: 'doctor.surg@example.test', username: 'dr.farhan.surg', firstName: 'Farhan', lastName: 'Ali', role: 'DOCTOR', phone: '+91-90000-10006', emp: 'DOC-1007', dept: 'GSUR', desig: 'General Surgeon [DEMO]', spec: 'Minimally Invasive Surgery', qual: 'MS (General Surgery) [DEMO]', fee: 1150, shift: 'DAY' },
    { email: 'doctor.gyn@example.test', username: 'dr.divya.gyn', firstName: 'Divya', lastName: 'Menon', role: 'DOCTOR', phone: '+91-90000-10007', emp: 'DOC-1008', dept: 'GYNE', desig: 'OB/GYN Consultant [DEMO]', spec: 'Obstetrics & Gynecology', qual: 'MS (OBG) [DEMO]', fee: 950, shift: 'DAY' },
    { email: 'doctor.ent@example.test', username: 'dr.kiran.ent', firstName: 'Kiran', lastName: 'Desai', role: 'DOCTOR', phone: '+91-90000-10008', emp: 'DOC-1009', dept: 'ENT', desig: 'ENT Specialist [DEMO]', spec: 'Otolaryngology', qual: 'MS (ENT) [DEMO]', fee: 750, shift: 'EVENING' },
    { email: 'doctor.eye@example.test', username: 'dr.neha.eye', firstName: 'Neha', lastName: 'Rao', role: 'DOCTOR', phone: '+91-90000-10009', emp: 'DOC-1010', dept: 'OPHT', desig: 'Ophthalmologist [DEMO]', spec: 'Anterior Segment & Cataract', qual: 'MS (Ophthalmology) [DEMO]', fee: 800, shift: 'DAY' },
    { email: 'nurse.kavitha@example.test', username: 'nurse.kavitha', firstName: 'Kavitha', lastName: 'Reddy', role: 'NURSE', phone: '+91-90000-20002', emp: 'NUR-2002', dept: 'NURS', desig: 'Ward Nursing Supervisor [DEMO]', spec: 'Inpatient General Care', qual: 'B.Sc Nursing [DEMO]', fee: 0, shift: 'EVENING' },
    { email: 'nurse.deepak@example.test', username: 'nurse.deepak', firstName: 'Deepak', lastName: 'Patel', role: 'NURSE', phone: '+91-90000-20003', emp: 'NUR-2003', dept: 'EMER', desig: 'Emergency Triage Nurse [DEMO]', spec: 'Trauma & Emergency', qual: 'GNM [DEMO]', fee: 0, shift: 'NIGHT' },
  ];

  const createdStaffProfiles = [];
  for (const st of newStaff) {
    const user = await prisma.user.upsert({
      where: { email: st.email },
      update: { isActive: true },
      create: {
        hospitalId: hospital.id,
        branchId: mainBranch.id,
        email: st.email,
        username: st.username,
        passwordHash: staffHash,
        firstName: st.firstName,
        lastName: st.lastName,
        phone: st.phone,
        role: st.role,
        isActive: true,
      },
    });
    const prof = await prisma.staffProfile.upsert({
      where: { userId: user.id },
      update: {},
      create: {
        userId: user.id,
        employeeCode: st.emp,
        departmentId: departments[st.dept].id,
        designation: st.desig,
        specialization: st.spec,
        qualification: st.qual,
        consultationFee: st.fee,
        shiftPattern: st.shift,
        isAvailable: true,
      },
    });
    createdStaffProfiles.push({ role: st.role, prof });

    if (st.role === 'DOCTOR') {
      for (const day of ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']) {
        await prisma.appointmentSchedule.upsert({
          where: { doctorId_branchId_dayOfWeek: { doctorId: prof.id, branchId: mainBranch.id, dayOfWeek: day } },
          update: {},
          create: {
            doctorId: prof.id,
            branchId: mainBranch.id,
            dayOfWeek: day,
            startTime: st.shift === 'EVENING' ? '14:00' : '09:00',
            endTime: st.shift === 'EVENING' ? '20:00' : '16:30',
            slotDurationMin: 15,
            maxTokens: 24,
            isActive: true,
          },
        });
      }
    }
  }

  // Authorized Patient Attendant demo user
  const attendantUser = await prisma.user.upsert({
    where: { email: 'attendant.demo@example.test' },
    update: { isActive: true },
    create: {
      hospitalId: hospital.id,
      branchId: mainBranch.id,
      email: 'attendant.demo@example.test',
      username: 'attendant.demo',
      passwordHash: staffHash,
      firstName: 'Sample',
      lastName: 'Attendant',
      phone: '+91-90000-00099',
      role: 'AUTHORIZED_PATIENT_ATTENDANT',
      isActive: true,
    },
  });

  // 4. Populate ALL 10 Previously Empty Tables Safely
  const samplePatients = await prisma.patient.findMany({ take: 6, orderBy: { createdAt: 'asc' } });
  const primaryPatient = samplePatients[0];
  const activeAdmission = await prisma.ipdAdmission.findFirst({ orderBy: { admittedAt: 'desc' } });
  const supplier = await prisma.supplier.findFirst({ where: { hospitalId: hospital.id } });
  const allStaff = await prisma.staffProfile.findMany({ take: 8 });

  if (primaryPatient) {
    if ((await prisma.patientAddress.count()) === 0) {
      await prisma.patientAddress.createMany({
        data: samplePatients.slice(0, 4).map((p, i) => ({
          patientId: p.id,
          addressType: 'HOME',
          line1: `[DEMO] ${24 + i} Residency Avenue`,
          city: 'Sample City',
          state: 'Karnataka',
          postalCode: `56000${i + 1}`,
          country: 'India',
          isPrimary: true,
        })),
      });
    }

    if ((await prisma.emergencyContact.count()) === 0) {
      await prisma.emergencyContact.createMany({
        data: samplePatients.slice(0, 4).map((p, i) => ({
          patientId: p.id,
          name: `[DEMO] Guardian ${i + 1}`,
          relationship: i % 2 === 0 ? 'Spouse' : 'Parent',
          phone: `+91-90000-8800${i + 1}`,
          email: `guardian${i + 1}@example.test`,
          isPrimary: true,
        })),
      });
    }

    if ((await prisma.patientDocument.count()) === 0) {
      await prisma.patientDocument.createMany({
        data: [
          {
            patientId: primaryPatient.id,
            documentType: 'CONSENT_FORM',
            title: '[DEMO] General Treatment Consent Form',
            fileUrl: '/demo-docs/consent-sample.pdf',
            mimeType: 'application/pdf',
            uploadedBy: 'Reception Rohan (Seed)',
          },
          {
            patientId: primaryPatient.id,
            documentType: 'ID_PROOF',
            title: '[DEMO] Synthetic Patient ID Card',
            fileUrl: '/demo-docs/id-sample.pdf',
            mimeType: 'application/pdf',
            uploadedBy: 'Reception Rohan (Seed)',
          },
        ],
      });
    }

    await prisma.patientAttendant.upsert({
      where: { patientId_attendantUserId: { patientId: primaryPatient.id, attendantUserId: attendantUser.id } },
      update: {},
      create: {
        patientId: primaryPatient.id,
        attendantUserId: attendantUser.id,
        relationship: 'Family Member [DEMO]',
        canViewRecords: true,
        canPayBills: true,
      },
    });
  }

  if (activeAdmission && (await prisma.icuObservation.count()) === 0) {
    await prisma.icuObservation.createMany({
      data: [
        {
          admissionId: activeAdmission.id,
          recordedBy: 'Priya Menon (Nurse) [DEMO]',
          heartRate: 78,
          bpSystolic: 122,
          bpDiastolic: 80,
          spo2: 98,
          temperature: 36.8,
          nursingNotes: '[DEMO] Patient resting comfortably on room air; hourly chart normal.',
          alertFlag: false,
        },
        {
          admissionId: activeAdmission.id,
          recordedBy: 'Deepak Patel (Nurse) [DEMO]',
          heartRate: 108,
          bpSystolic: 158,
          bpDiastolic: 96,
          spo2: 91,
          temperature: 38.4,
          nursingNotes: '[DEMO ALERT] Transient SpO2 dip noted; duty physician notified for review.',
          alertFlag: true,
        },
      ],
    });
  }

  if (supplier && (await prisma.medicinePurchase.count()) === 0) {
    await prisma.medicinePurchase.createMany({
      data: [
        {
          branchId: mainBranch.id,
          supplierId: supplier.id,
          invoiceNo: 'DEMO-MEDPUR-2026-01',
          itemsJson: [
            { sku: 'MED-AMOX-500', name: 'MoxCare 500', quantity: 200, unitCost: 8 },
            { sku: 'MED-PARA-650', name: 'DoloCare 650', quantity: 300, unitCost: 2.5 },
          ],
          totalAmount: 2350,
          receivedBy: 'Sneha Kapoor (Pharmacist) [DEMO]',
        },
        {
          branchId: mainBranch.id,
          supplierId: supplier.id,
          invoiceNo: 'DEMO-MEDPUR-2026-02',
          itemsJson: [{ sku: 'MED-ATOR-10', name: 'LipiGuard 10', quantity: 150, unitCost: 6 }],
          totalAmount: 900,
          receivedBy: 'Sneha Kapoor (Pharmacist) [DEMO]',
        },
      ],
    });
  }

  // 5. Enrich Ambulance Fleet & Dispatches
  const ambDefs = [
    { vehicleNumber: 'KA-01-EM-3601', unitType: 'ALS', driverName: 'K. Verma [DEMO]', status: 'AVAILABLE' },
    { vehicleNumber: 'KA-01-EM-3602', unitType: 'BLS', driverName: 'R. Gowda [DEMO]', status: 'AVAILABLE' },
    { vehicleNumber: 'KA-01-EM-3603', unitType: 'NEONATAL', driverName: 'S. Nair [DEMO]', status: 'AVAILABLE' },
  ];
  const ambUnits = [];
  for (const a of ambDefs) {
    ambUnits.push(
      await prisma.ambulanceUnit.upsert({
        where: { vehicleNumber: a.vehicleNumber },
        update: {},
        create: { branchId: mainBranch.id, ...a },
      }),
    );
  }
  if (ambUnits[0] && (await prisma.ambulanceDispatch.count()) === 0) {
    await prisma.ambulanceDispatch.createMany({
      data: [
        {
          ambulanceId: ambUnits[0].id,
          callerName: '[DEMO] Emergency Caller A',
          pickupLocation: '[DEMO] Sector 4 Main Road, Sample City',
          priority: 'EMERGENCY',
          status: 'COMPLETED',
          completedAt: new Date(Date.now() - 3 * 3600 * 1000),
        },
        {
          ambulanceId: ambUnits[1].id,
          callerName: '[DEMO] Inter-Branch Transfer Desk',
          pickupLocation: '[DEMO] North Wing Clinic -> Main Campus',
          priority: 'TRANSFER',
          status: 'COMPLETED',
          completedAt: new Date(Date.now() - 24 * 3600 * 1000),
        },
      ],
    });
  }

  // 6. HR Attendance, Leave Requests & Payroll Records
  if (allStaff.length > 0) {
    if ((await prisma.staffAttendance.count()) === 0) {
      await prisma.staffAttendance.createMany({
        data: allStaff.slice(0, 6).map((st, idx) => ({
          staffId: st.id,
          date: new Date(),
          shift: idx % 3 === 0 ? 'DAY' : idx % 3 === 1 ? 'EVENING' : 'NIGHT',
          status: idx === 5 ? 'LATE' : 'PRESENT',
        })),
      });
    }
    if ((await prisma.leaveRequest.count()) === 0) {
      await prisma.leaveRequest.createMany({
        data: [
          {
            staffId: allStaff[0].id,
            leaveType: 'CASUAL',
            startDate: new Date(Date.now() + 7 * 86400000),
            endDate: new Date(Date.now() + 8 * 86400000),
            reason: '[DEMO] Family event',
            status: 'PENDING',
          },
          {
            staffId: allStaff[1]?.id || allStaff[0].id,
            leaveType: 'MEDICAL',
            startDate: new Date(Date.now() - 10 * 86400000),
            endDate: new Date(Date.now() - 9 * 86400000),
            reason: '[DEMO] Follow-up checkup',
            status: 'APPROVED',
          },
        ],
      });
    }
    if ((await prisma.payrollRecord.count()) === 0) {
      await prisma.payrollRecord.createMany({
        data: allStaff.slice(0, 5).map((st, idx) => {
          const gross = 55000 + idx * 12000;
          const ded = 4500 + idx * 800;
          return {
            staffId: st.id,
            payPeriod: '2026-11',
            grossPay: gross,
            deductions: ded,
            netPay: gross - ded,
            status: 'PROCESSED',
          };
        }),
      });
    }
  }

  // 7. Enrich Insurance Providers, Blood Bank, OT & Pharmacy Medicines
  const tpDefs = [
    { name: 'Star Health & Allied TPA (Sample)', tpaCode: 'TPA-STAR', phone: '+91 1800-102-4477' },
    { name: 'ICICI Lombard Health Care [DEMO]', tpaCode: 'TPA-ICICI', phone: '+91 1800-266-7766' },
    { name: 'HDFC ERGO MediAssist [DEMO]', tpaCode: 'TPA-HDFC', phone: '+91 1800-270-0700' },
    { name: 'National Health Assurance TPA [DEMO]', tpaCode: 'TPA-NHA', phone: '+91 1800-111-5656' },
  ];
  for (const t of tpDefs) {
    await prisma.insuranceProvider.upsert({ where: { tpaCode: t.tpaCode }, update: {}, create: t });
  }

  const bloodDefs = [
    { bagNumber: 'BB-DEMO-APOS-01', bloodGroup: 'A+', component: 'PRBC', status: 'AVAILABLE' },
    { bagNumber: 'BB-DEMO-ANEG-01', bloodGroup: 'A-', component: 'FFP', status: 'AVAILABLE' },
    { bagNumber: 'BB-DEMO-BPOS-01', bloodGroup: 'B+', component: 'PRBC', status: 'AVAILABLE' },
    { bagNumber: 'BB-DEMO-BNEG-01', bloodGroup: 'B-', component: 'PLATELETS', status: 'AVAILABLE' },
    { bagNumber: 'BB-DEMO-ABPOS-01', bloodGroup: 'AB+', component: 'FFP', status: 'AVAILABLE' },
    { bagNumber: 'BB-DEMO-ABNEG-01', bloodGroup: 'AB-', component: 'WHOLE_BLOOD', status: 'RESERVED' },
    { bagNumber: 'BB-DEMO-ONEG-01', bloodGroup: 'O-', component: 'PRBC', status: 'AVAILABLE' },
  ];
  for (const b of bloodDefs) {
    await prisma.bloodUnit.upsert({
      where: { bagNumber: b.bagNumber },
      update: {},
      create: {
        branchId: mainBranch.id,
        ...b,
        expiresAt: new Date(Date.now() + 45 * 86400000),
      },
    });
  }

  await prisma.operationTheatre.upsert({
    where: { branchId_otCode: { branchId: mainBranch.id, otCode: 'OT-02' } },
    update: {},
    create: { branchId: mainBranch.id, otCode: 'OT-02', name: 'Orthopedic & Neuro Modular Theatre 2 [DEMO]', status: 'AVAILABLE' },
  });

  const extraMeds = [
    { sku: 'MED-PARA-650', genericName: 'Paracetamol', brandName: 'DoloCare 650 [DEMO]', category: 'Pain Relief', dosageForm: 'Tablet', strength: '650mg', reorderLevel: 80, unitPrice: 4, batch: 'BAT-PARA-2027', qty: 450 },
    { sku: 'MED-ATOR-10', genericName: 'Atorvastatin', brandName: 'LipiGuard 10 [DEMO]', category: 'Cardiology', dosageForm: 'Tablet', strength: '10mg', reorderLevel: 40, unitPrice: 9, batch: 'BAT-ATOR-2027', qty: 180 },
    { sku: 'MED-METF-500', genericName: 'Metformin', brandName: 'GlucoNorm 500 [DEMO]', category: 'Tablets', dosageForm: 'Tablet', strength: '500mg', reorderLevel: 60, unitPrice: 5, batch: 'BAT-METF-2027', qty: 320 },
    { sku: 'MED-PAN-40', genericName: 'Pantoprazole', brandName: 'AcidBlock 40 [DEMO]', category: 'Capsules', dosageForm: 'Tablet', strength: '40mg', reorderLevel: 50, unitPrice: 8, batch: 'BAT-PAN-2027', qty: 260 },
  ];
  for (const m of extraMeds) {
    const med = await prisma.pharmacyMedicine.upsert({
      where: { branchId_sku: { branchId: mainBranch.id, sku: m.sku } },
      update: {},
      create: {
        branchId: mainBranch.id,
        sku: m.sku,
        genericName: m.genericName,
        brandName: m.brandName,
        category: m.category,
        dosageForm: m.dosageForm,
        strength: m.strength,
        reorderLevel: m.reorderLevel,
        unitPrice: m.unitPrice,
      },
    });
    await prisma.pharmacyBatch.upsert({
      where: { medicineId_batchNumber: { medicineId: med.id, batchNumber: m.batch } },
      update: {},
      create: {
        medicineId: med.id,
        batchNumber: m.batch,
        expiryDate: new Date('2027-12-31'),
        quantity: m.qty,
      },
    });
  }

  // 8. Ensure ALL UniversalSubmoduleLedger & Nursing DepartmentRecord modules are populated cleanly
  const ledgerSeedSlugs = [
    ['doctor-management', 'Physician Credential', '[DEMO] MCI License & Cardiology Credentialing Verified'],
    ['staff-management', 'Staff Allocation', '[DEMO] Q4 Clinical & Support Staff Credential Roster'],
    ['duty-roster', 'Roster Cycle', '[DEMO] Weekly Hospital Duty Roster — All 3 Shifts Active'],
    ['shift-management', 'Shift Pattern', '[DEMO] Standardized 08:00 / 14:00 / 22:00 Handover Shifts'],
    ['attendance-management', 'Attendance Log', '[DEMO] Biometric & Shift Check-In Sync Verified'],
    ['leave-management', 'Leave Request', '[DEMO] Approved Substitute Coverage Queue'],
    ['holiday-management', 'Public Holiday', '[DEMO] Republic Day & Independence Day Restricted OPD Calendar'],
    ['hospital-configuration', 'Config Setting', '[DEMO] MRN Prefix M360-PAT & Token Sequence Policy'],
    ['working-hours', 'Schedule Rule', '[DEMO] OPD 08:00–20:00 Mon–Sat; Emergency 24/7'],
    ['notification-management', 'Alert Rule', '[DEMO] Critical Lab, Vital Alert & Socket.IO Broadcast Active'],
    ['hospital-policies', 'SOP / Policy', '[DEMO] NABH Patient Safety & FEFO Stock Protocol'],
    ['system-settings', 'System Parameter', '[DEMO] JWT Access 15m + Refresh Rotation + Rate Limit Enabled'],
    ['icu-management', 'ICU Observation', '[DEMO] ICU-01 Bedside Telemetry & Ventilator Readiness Check'],
    ['nursing-management', 'Nursing Shift', '[DEMO] ICU & General Ward Nursing Care Assignment Active'],
    ['vital-signs', 'Vitals Entry', '[DEMO] Scheduled 4-Hour Ward Vitals Rounds'],
    ['clinical-notes', 'Progress Note', '[DEMO] Structured Morning Ward Round Progress Entry'],
    ['patient-consent', 'Consent Record', '[DEMO] Signed General Treatment & Anesthesia Consent'],
    ['patient-feedback', 'Feedback Ticket', '[DEMO] Post-OPD Experience Survey Follow-Up'],
    ['dialysis-management', 'Dialysis Session', '[DEMO] Hemodialysis Chair 1 — Morning 4h Session'],
    ['physiotherapy', 'Therapy Session', '[DEMO] Post-TKR Knee Mobilization Session'],
    ['rehabilitation', 'Rehab Plan', '[DEMO] Cardiac Phase-II Supervised Rehab Protocol'],
    ['oncology', 'Oncology Protocol', '[DEMO] Daycare Supportive Infusion Review Cycle'],
    ['cardiology', 'Cardiac Procedure', '[DEMO] 12-Lead ECG & 2D Echocardiography Clinic Queue'],
    ['dental-management', 'Dental Procedure', '[DEMO] Preventive Restorative Dental OPD Slot'],
    ['endoscopy', 'Endoscopy Case', '[DEMO] Diagnostic Upper GI Suite Sterilization Ready'],
    ['vaccination', 'Immunization Dose', '[DEMO] Adult Influenza & Pediatric Catch-up Drive'],
    ['clinical-research', 'Trial Protocol', '[DEMO] Ethics Committee Observational Cardiac Cohort'],
    ['medical-coding', 'ICD-10 / CPT Code', '[DEMO] Coded I10 / E11.9 Claim Audit Batch'],
    ['cash-management', 'Cashier Shift', '[DEMO] Front Counter Morning & Evening Shift Reconciliation'],
    ['patient-policies', 'Policy Verification', '[DEMO] Star Health & ICICI TPA Cashless Eligibility Check'],
    ['ot-equipment', 'OT Asset Check', '[DEMO] Draeger Anaesthesia Workstation Pre-Op Calibration'],
    ['housekeeping', 'Housekeeping Task', '[DEMO] Ward GA-02 Post-Discharge Sanitization Complete'],
    ['cleaning-schedules', 'Sanitization Slot', '[DEMO] OT-01 Deep Fumigation & Swab Culture Slot'],
    ['laundry-management', 'Linen Batch', '[DEMO] Autoclaved ICU & Surgical Linen Issue Batch'],
    ['central-kitchen', 'Meal Batch', '[DEMO] Hygienic Morning Therapeutic Tray Dispatch'],
    ['patient-diet-management', 'Therapeutic Diet', '[DEMO] Low-Sodium Cardiac & Diabetic Ward Diet Order'],
    ['cssd-management', 'Sterile Pack', '[DEMO] Autoclave Load #412 Biological Indicator Passed'],
    ['infection-control', 'IPC Surveillance', '[DEMO] Hand Hygiene Compliance Audit (ICU 96%)'],
    ['medical-waste-management', 'BMW Manifest', '[DEMO] Yellow & Red Color-Coded Biomedical Manifest Logged'],
    ['mortuary-management', 'Mortuary Registry', '[DEMO] Chamber Temperature Verification Log (+4°C Nominal)'],
    ['facility-management', 'Facility Inspection', '[DEMO] Medical Oxygen Manifold & HVAC Pressure Nominal'],
    ['maintenance-requests', 'Work Order', '[DEMO] General Ward A Nurse Call Bell Preventive Check'],
    ['fire-safety-management', 'Safety Drill / Check', '[DEMO] Ground & 3rd Floor Fire Extinguisher Monthly Audit'],
    ['security-management', 'Security Log', '[DEMO] Restricted ICU Visitor Pass Issuance Log'],
    ['parking-management', 'Parking Zone', '[DEMO] Ambulance Bay Emergency Lane Clear Verification'],
    ['biomedical-maintenance', 'Biomedical Job', '[DEMO] Multipara Monitor SpO2 Probe Calibration'],
    ['utility-management', 'Utility Meter', '[DEMO] DG Backup Set Auto-Transfer Test Nominal'],
    ['doctor-availability', 'Clinic Slot', '[DEMO] Cardiology & Neurology Morning OPD Timings Active'],
    ['telemedicine', 'Teleconsult Session', '[DEMO] Video Follow-Up Review Slot — Cardiology'],
    ['patient-notifications', 'Patient Alert', '[DEMO] Lab Report Release & Appointment Reminder Active'],
    ['pds-patient-feedback', 'Feedback Entry', '[DEMO] Verified Outpatient Service Rating Entry'],
    ['patient-complaints', 'Grievance Ticket', '[DEMO] Parking Wait Time Service Recovery Closed'],
    ['authorized-family-access', 'Family Authorization', '[DEMO] Attendant Read & Billing Consent Verified'],
    ['doctor-performance', 'Physician KPI', '[DEMO] Monthly OPD Turnaround & Satisfaction Benchmark'],
    ['staff-performance', 'Staff KPI', '[DEMO] Shift Punctuality & Ward Compliance Review'],
    ['inventory-analytics', 'Stock Trend', '[DEMO] FEFO Consumption & Surgical Reorder Benchmark'],
    ['accreditation-management', 'NABH Standard', '[DEMO] NABH 5th Edition Chapter 3 Patient Safety Audit'],
    ['quality-management', 'Quality Metric', '[DEMO] Average Lab TAT & Discharge Turnaround KPI'],
    ['clinical-audit', 'Clinical Review', '[DEMO] Monthly Prescription & Antibiotic Stewardship Audit'],
    ['nurse-tasks', 'Nursing Task', '[DEMO] Q4H Vital Signs Round - General Ward A'],
    ['nurse-care-plans', 'Care Plan', '[DEMO] Post-Op Hydration & Ambulation Plan'],
    ['nurse-handovers', 'SBAR Handover', '[DEMO] Day -> Evening SBAR Ward Handover'],
  ];

  for (const [slug, cat, title] of ledgerSeedSlugs) {
    const refNo = `SEED-${slug.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12)}`;
    const exists = await prisma.departmentRecord.findFirst({ where: { moduleSlug: slug } });
    if (!exists) {
      await prisma.departmentRecord.create({
        data: {
          branchId: mainBranch.id,
          moduleSlug: slug,
          referenceNo: refNo,
          title,
          category: cat,
          status: 'ACTIVE',
          priority: 'ROUTINE',
          createdBy: 'System Seed [DEMO]',
        },
      });
    }
  }

  console.log('Comprehensive idempotent development seed complete!');
}

main()
  .catch((err) => {
    console.error('Comprehensive seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
