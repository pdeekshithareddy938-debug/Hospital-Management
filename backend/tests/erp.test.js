import test from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../src/utils/password.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';
import { ALL_ROLES, ROLE_PERMISSIONS, USER_ROLES, hasPermission } from '../src/config/roles.js';

test('All 22 hospital roles have explicit RBAC permission definitions', () => {
  assert.equal(ALL_ROLES.length, 22);
  for (const role of ALL_ROLES) {
    assert.ok(Array.isArray(ROLE_PERMISSIONS[role]), `Missing permissions for ${role}`);
    assert.ok(ROLE_PERMISSIONS[role].length > 0, `Empty permissions for ${role}`);
  }
});

test('Role permissions enforce least privilege', () => {
  assert.equal(hasPermission(USER_ROLES.SUPER_ADMIN, 'billing:manage'), true);
  assert.equal(hasPermission(USER_ROLES.PATIENT, 'pharmacy:dispense'), false);
  assert.equal(hasPermission(USER_ROLES.PHARMACIST, 'pharmacy:dispense'), true);
  assert.equal(hasPermission(USER_ROLES.BRANCH_ADMIN, 'branch:manage'), true);
});

test('Password hashing and JWT tenant claims roundtrip', async () => {
  const hash = await hashPassword('Micro360@Test1');
  assert.equal(await verifyPassword('Micro360@Test1', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);

  const { token, tokenId } = signAccessToken({
    id: 'u1',
    email: 'doc@micro360.local',
    role: USER_ROLES.DOCTOR,
    hospitalId: 'h1',
    branchId: 'b1',
    firstName: 'Elena',
    lastName: 'Vance',
  });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.hospitalId, 'h1');
  assert.equal(decoded.branchId, 'b1');
  assert.equal(decoded.role, USER_ROLES.DOCTOR);
  assert.equal(decoded.jti, tokenId);
});
