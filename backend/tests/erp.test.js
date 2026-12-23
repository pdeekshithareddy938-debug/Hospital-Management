import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { generateOpaqueToken, hashOpaqueToken, signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { ALL_ROLES, PORTAL_LOGIN_CONFIG, ROLE_PERMISSIONS, USER_ROLES, hasPermission } from '../src/config/roles.js';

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
