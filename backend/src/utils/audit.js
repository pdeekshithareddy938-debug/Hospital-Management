import { prisma } from '../config/database.js';

export async function recordAudit({ userId = null, action, resource, resourceId = null, metadata = null }) {
  try {
    await prisma.auditLog.create({
      data: { userId, action, resource, resourceId, metadata },
    });
  } catch {
    // Non-blocking audit fail-safe
  }
}

export async function createNotification({ userId = null, role = null, title, message, severity = 'INFO' }) {
  try {
    return await prisma.notification.create({
      data: { userId, role, title, message, severity },
    });
  } catch {
    return null;
  }
}
