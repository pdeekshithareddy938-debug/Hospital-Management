import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { generateOpaqueToken, hashOpaqueToken, signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { ALL_ROLES, PORTAL_LOGIN_CONFIG, ROLE_PERMISSIONS, USER_ROLES, hasPermission } from '../src/config/roles.js';
import { evaluateVitalAlerts, parseVitalMetadata } from '../src/controllers/nurseController.js';
import { moneyRound } from '../src/controllers/financeController.js';

test('All 23 hospital roles have explicit RBAC permission definitions', () => {
  assert.equal(ALL_ROLES.length, 23);
  for (const role of ALL_ROLES) {
    assert.ok(Array.isArray(ROLE_PERMISSIONS[role]), `Missing permissions for ${role}`);
    assert.ok(ROLE_PERMISSIONS[role].length > 0, `Empty permissions for ${role}`);
  }
});

import jwt from 'jsonwebtoken';

test('Role permissions enforce least privilege including BILLING_STAFF', () => {
  assert.equal(hasPermission(USER_ROLES.SUPER_ADMIN, 'billing:manage'), true);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'billing:manage'), true);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'patients:basic_read'), true);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'patients:read'), false);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'pharmacy:dispense'), false);
  assert.equal(hasPermission(USER_ROLES.PATIENT, 'pharmacy:dispense'), false);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'pharmacy:dispense'), true);
  assert.equal(hasPermission(USER_ROLES.BRANCH_ADMIN, 'branch:manage'), true);
});

test('Expired access token is rejected by verifyAccessToken', () => {
  const secret = process.env.JWT_SECRET || 'micro360_dev_change_me_jwt_secret_key';
  const expiredToken = jwt.sign({ id: 'u1', role: 'DOCTOR' }, secret, { expiresIn: -5 });
  assert.throws(() => verifyAccessToken(expiredToken), { name: 'TokenExpiredError' });
});

test('Six separate login portals enforce role isolation', () => {
  assert.deepEqual(Object.keys(PORTAL_LOGIN_CONFIG), ['SUPER_ADMIN', 'DOCTOR', 'NURSE', 'RECEPTION', 'BILLING', 'PATIENT']);
  assert.equal(PORTAL_LOGIN_CONFIG.DOCTOR.allowedRoles.includes(USER_ROLES.DOCTOR), true);
  assert.equal(PORTAL_LOGIN_CONFIG.DOCTOR.allowedRoles.includes(USER_ROLES.NURSE), false);
  assert.equal(PORTAL_LOGIN_CONFIG.NURSE.allowedRoles.includes(USER_ROLES.PATIENT), false);
  assert.equal(PORTAL_LOGIN_CONFIG.BILLING.allowedRoles.includes(USER_ROLES.BILLING_STAFF), true);
  assert.equal(PORTAL_LOGIN_CONFIG.PATIENT.allowedRoles.includes(USER_ROLES.DOCTOR), false);
});

test('Password hashing, opaque refresh tokens, and JWT tenant claims roundtrip', async () => {
  const hash = await hashPassword('Micro360@Test1');
  assert.equal(await verifyPassword('Micro360@Test1', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);

  const rawRefresh = generateOpaqueToken(32);
  assert.equal(rawRefresh.length, 64);
  assert.equal(hashOpaqueToken(rawRefresh), hashOpaqueToken(rawRefresh));
  assert.notEqual(hashOpaqueToken(rawRefresh), rawRefresh);

  const { token, tokenId, expiresIn } = signAccessToken({
    id: 'u1',
    email: 'doc@micro360.local',
    username: 'dr.elena',
    role: USER_ROLES.DOCTOR,
    hospitalId: 'h1',
    branchId: 'b1',
    firstName: 'Elena',
    lastName: 'Vance',
  });
  assert.ok(expiresIn);
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.hospitalId, 'h1');
  assert.equal(decoded.branchId, 'b1');
  assert.equal(decoded.username, 'dr.elena');
  assert.equal(decoded.role, USER_ROLES.DOCTOR);
  assert.equal(decoded.jti, tokenId);
});

test('Nurse portal permissions restrict prescribing and billing while permitting MAR and vitals', () => {
  assert.equal(hasPermission(USER_ROLES.NURSE, 'ipd:nursing'), true);
  assert.equal(hasPermission(USER_ROLES.NURSE, 'mar:administer'), true);
  assert.equal(hasPermission(USER_ROLES.NURSE, 'icu:monitor'), true);
  assert.equal(hasPermission(USER_ROLES.NURSE, 'prescriptions:write'), false);
  assert.equal(hasPermission(USER_ROLES.NURSE, 'billing:manage'), false);
});

test('Nurse vital sign threshold analyzer flags abnormal readings accurately without auto-diagnosing', () => {
  const normal = evaluateVitalAlerts({ bpSystolic: 118, bpDiastolic: 76, heartRate: 74, temperature: 36.8, respiratoryRate: 16, spo2: 98, bloodGlucose: 110 });
  assert.equal(normal.isAbnormal, false);
  assert.equal(normal.alerts.length, 0);

  const abnormal = evaluateVitalAlerts({ bpSystolic: 174, heartRate: 132, spo2: 88, temperature: 39.2 });
  assert.equal(abnormal.isAbnormal, true);
  assert.equal(abnormal.alerts.length, 4);

  const meta = parseVitalMetadata(JSON.stringify({ clinicalNotes: 'Resting', heightCm: 170, bloodGlucose: 115 }));
  assert.equal(meta.heightCm, 170);
  assert.equal(meta.bloodGlucose, 115);
  assert.equal(meta.clinicalNotes, 'Resting');
});

test('Phase 9 & 10 decimal money rounding and patient/billing permission boundaries', () => {
  assert.equal(moneyRound(100.1 + 200.2), 300.3);
  assert.equal(moneyRound(1250.345), 1250.35);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'billing:manage'), true);
  assert.equal(hasPermission(USER_ROLES.BILLING_STAFF, 'clinical:write'), false);
  assert.equal(hasPermission(USER_ROLES.PATIENT, 'portal:self'), true);
  assert.equal(hasPermission(USER_ROLES.PATIENT, 'patients:read'), false);
});

test('Phase 11 Pharmacist permissions enforce clinical and billing separation', () => {
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'pharmacy:manage'), true);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'pharmacy:dispense'), true);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'prescriptions:view'), true);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'prescriptions:write'), false);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'billing:manage'), false);
});

test('Phase 12 Laboratory & Radiology permissions isolate diagnostics from prescribing and billing', () => {
  assert.equal(hasPermission(USER_ROLES.LAB_TECHNICIAN, 'lab:process'), true);
  assert.equal(hasPermission(USER_ROLES.LAB_TECHNICIAN, 'lab:verify'), true);
  assert.equal(hasPermission(USER_ROLES.LAB_TECHNICIAN, 'prescriptions:write'), false);
  assert.equal(hasPermission(USER_ROLES.LAB_TECHNICIAN, 'radiology:report'), false);

  assert.equal(hasPermission(USER_ROLES.RADIOLOGIST, 'radiology:process'), true);
  assert.equal(hasPermission(USER_ROLES.RADIOLOGIST, 'radiology:report'), true);
  assert.equal(hasPermission(USER_ROLES.RADIOLOGIST, 'lab:verify'), false);
  assert.equal(hasPermission(USER_ROLES.RADIOLOGIST, 'billing:manage'), false);

  assert.equal(hasPermission(USER_ROLES.DOCTOR, 'lab:order'), true);
  assert.equal(hasPermission(USER_ROLES.DOCTOR, 'radiology:order'), true);
});

test('Phase 14 Inventory Manager permissions isolate procurement from clinical prescribing', () => {
  assert.equal(hasPermission(USER_ROLES.INVENTORY_MANAGER, 'inventory:manage'), true);
  assert.equal(hasPermission(USER_ROLES.INVENTORY_MANAGER, 'procurement:manage'), true);
  assert.equal(hasPermission(USER_ROLES.INVENTORY_MANAGER, 'vendors:manage'), true);
  assert.equal(hasPermission(USER_ROLES.INVENTORY_MANAGER, 'prescriptions:write'), false);
  assert.equal(hasPermission(USER_ROLES.INVENTORY_MANAGER, 'billing:manage'), false);
  assert.equal(hasPermission(USER_ROLES.PATIENT, 'inventory:manage'), false);
});
