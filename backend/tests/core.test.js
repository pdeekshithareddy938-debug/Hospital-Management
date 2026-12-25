import test from 'node:test';
import assert from 'node:assert/strict';
import { PORTALS } from '../../shared/portals.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';

test('All 11 main hospital portals and 19 roles are defined cleanly', () => {
  assert.equal(PORTALS.length, 11);
  const keys = new Set(PORTALS.map((p) => p.key));
  const slugs = new Set(PORTALS.map((p) => p.slug));
  const demoRoles = new Set(PORTALS.flatMap((p) => (p.demoAccounts || []).map((a) => a.role)));
  assert.equal(keys.size, 11);
  assert.equal(slugs.size, 11);
  assert.equal(demoRoles.size, 19);
});

test('JWT access tokens sign and verify tenant and role claims', () => {
  const token = signAccessToken({ id: 'u1', email: 'doctor@micro360.demo', role: 'DOCTOR', hospitalId: 'h1', branchId: 'b1' });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.sub, 'u1');
  assert.equal(decoded.role, 'DOCTOR');
  assert.equal(decoded.hospitalId, 'h1');
});
