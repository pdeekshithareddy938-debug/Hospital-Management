import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export function signAccessToken(user, { rememberMe = false, tokenId = crypto.randomUUID() } = {}) {
  const expiresIn = rememberMe ? env.jwtRefreshExpiresIn : env.jwtExpiresIn;
  const token = jwt.sign(
    {
      sub: user.id,
      jti: tokenId,
      email: user.email,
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
