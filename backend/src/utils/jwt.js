import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user, { tokenId = crypto.randomUUID(), expiresIn = env.jwtAccessExpiresIn } = {}) {
  const token = jwt.sign(
    {
      sub: user.id,
      jti: tokenId,
      email: user.email,
      username: user.username || null,
      role: user.role,
      hospitalId: user.hospitalId,
      branchId: user.branchId,
      name: `${user.firstName} ${user.lastName}`,
    },
    env.jwtSecret,
    { expiresIn }
  );
  return { token, tokenId, expiresIn };
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret);
}

export function generateOpaqueToken(bytes = 48) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function hashOpaqueToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}
