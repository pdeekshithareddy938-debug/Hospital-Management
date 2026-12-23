import { verifyAccessToken } from '../utils/jwt.js';
import { ApiError } from '../utils/ApiError.js';
import { prisma } from '../config/database.js';

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new ApiError(401, 'Authentication required. Provide a valid Bearer token.'));
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = verifyAccessToken(token);

    if (payload.jti) {
      const session = await prisma.userSession.findUnique({
        where: { tokenId: payload.jti },
        select: { revokedAt: true, expiresAt: true },
      });
      if (session && (session.revokedAt || new Date(session.expiresAt) <= new Date())) {
        return next(new ApiError(401, 'Session has been revoked or expired. Please sign in again.'));
      }
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        hospitalId: true,
        branchId: true,
        email: true,
        firstName: true,
        lastName: true,
        role: true,
        isActive: true,
        staffProfile: {
          select: { id: true, employeeCode: true, departmentId: true, designation: true },
        },
        patientRecord: {
          select: { id: true, mrn: true },
        },
      },
    });

    if (!user || !user.isActive) {
      return next(new ApiError(401, 'Account is inactive or no longer exists.'));
    }

    req.user = user;
    req.tokenId = payload.jti || null;
    return next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(new ApiError(401, 'Invalid or expired authentication token.'));
    }
    return next(error);
  }
}
