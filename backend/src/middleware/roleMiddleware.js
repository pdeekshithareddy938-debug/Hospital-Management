import { ApiError } from '../utils/ApiError.js';
import { hasPermission, USER_ROLES } from '../config/roles.js';

export function authorizeRoles(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (req.user.role === USER_ROLES.SUPER_ADMIN) return next();
    if (!allowedRoles.includes(req.user.role)) {
      return next(new ApiError(403, `Access denied for role ${req.user.role}.`));
    }
    return next();
  };
}

export function authorizePermission(permission) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Authentication required.'));
    if (!hasPermission(req.user.role, permission)) {
      return next(
        new ApiError(403, `Permission '${permission}' required for this operation.`)
      );
    }
    return next();
  };
}

/**
 * Enforces multi-hospital tenant isolation and branch-scoped access for Branch Administrators.
 */
export function resolveTenantScope(req) {
  const hospitalId = req.user.hospitalId;
  const requestedBranch = req.query.branchId || req.body?.branchId || null;

  if (req.user.role === USER_ROLES.BRANCH_ADMIN) {
    if (!req.user.branchId) {
      throw new ApiError(403, 'Branch Administrator account is not assigned to a branch.');
    }
    if (requestedBranch && requestedBranch !== req.user.branchId) {
      throw new ApiError(403, 'Branch Administrators can only access their authorized branch.');
    }
    return { hospitalId, branchId: req.user.branchId };
  }

  return {
    hospitalId,
    branchId: requestedBranch || req.user.branchId || null,
  };
}
