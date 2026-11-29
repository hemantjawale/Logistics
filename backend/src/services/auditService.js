import { AuditLog } from '../models/AuditLog.js'

export async function audit({
  actorId,
  organizationId,
  action,
  entityType,
  entityId,
  ipAddress,
  userAgent,
  metadata,
}) {
  return AuditLog.create({
    actorId,
    organizationId,
    action,
    entityType,
    entityId: String(entityId),
    ipAddress,
    userAgent,
    metadata,
  })
}
