import test from 'node:test';
import assert from 'node:assert/strict';
import { PORTALS } from '../../shared/portals.js';
import { signAccessToken, verifyAccessToken } from '../src/utils/jwt.js';

test('All 19 hospital portals are defined with unique roles, keys, and slugs', () => {
  assert.equal(PORTALS.length, 19);
  const roles = new Set(PORTALS.map((p) => p.role));
  const keys = new Set(PORTALS.map((p) => p.key));
  const slugs = new Set(PORTALS.map((p) => p.slug));
  assert.equal(roles.size, 19);
  assert.equal(keys.size, 19);
  assert.equal(slugs.size, 19);
});

test('JWT access tokens sign and verify tenant and role claims', () => {
  const token = signAccessToken({ id: 'u1', email: 'doctor@micro360.demo', role: 'DOCTOR', hospitalId: 'h1', branchId: 'b1' });
  const decoded = verifyAccessToken(token);
  assert.equal(decoded.sub, 'u1');
  assert.equal(decoded.role, 'DOCTOR');
  assert.equal(decoded.hospitalId, 'h1');
});
