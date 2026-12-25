import { prisma } from '../config/database.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { ApiError } from '../utils/http.js';

export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) return next(new ApiError(401, 'Authentication token missing.'));

    const payload = verifyAccessToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      include: { staffProfile: true, patient: { select: { id: true, mrn: true } } },
    });
    if (!user || !user.isActive) return next(new ApiError(401, 'Session invalid or account disabled.'));

    req.user = user;
    return next();
  } catch {
    return next(new ApiError(401, 'Invalid or expired access token.'));
  }
}

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (req.user.role === 'SUPER_ADMIN' || allowedRoles.includes(req.user.role)) {
      return next();
    }
    return next(new ApiError(403, `Access denied for role ${req.user.role}.`));
  };
}

export function validateBody(schema) {
  return (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return next(
        new ApiError(
          400,
          parsed.error.issues.map((i) => i.message).join('; ') || 'Validation failed.',
          parsed.error.issues
        )
      );
    }
    req.body = parsed.data;
    return next();
  };
}

export function errorHandler(err, _req, res, _next) {
  const status = err.statusCode || 500;
  res.status(status).json({
    success: false,
    message: err.message || 'Internal server error',
    ...(err.details ? { details: err.details } : {}),
  });
}
