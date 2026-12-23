import { prisma } from '../config/database.js';
import { logger } from '../utils/logger.js';

export async function recordAuditLog({ userId = null, action, resource, resourceId = null, req = null, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: {
        userId,
        action,
        resource,
        resourceId,
        ipAddress: req?.ip || null,
        metadata,
      },
    });
  } catch (err) {
    logger.warn(`Audit log write skipped: ${err.message}`);
  }
}
