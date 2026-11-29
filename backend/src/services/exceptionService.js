import crypto from 'crypto'
import { ShipmentException, EXCEPTION_STATUS } from '../models/ShipmentException.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { audit } from './auditService.js'

export async function listExceptions({ shipmentId, status, severity, category, organizationId } = {}) {
  const query = {}
  if (shipmentId) query.shipmentId = shipmentId
  if (status) query.status = status
  if (severity) query.severity = severity
  if (category) query.category = category
  if (organizationId) query.responsibleOrgId = organizationId

  return ShipmentException.find(query)
    .populate('shipmentId', 'referenceId status origin destination')
    .populate('transportLegId', 'sequenceNumber transportMode origin destination')
    .populate('responsibleOrgId', 'name orgType')
    .populate('assignedToUserId', 'name email')
    .sort({ detectedAt: -1 })
    .lean()
}

export async function createException({ shipmentId, actorId, organizationId, data }) {
  if (!data?.category || !data?.title) {
    throw Object.assign(new Error('category and title are required'), { statusCode: 400 })
  }

  const dedupeKey = data.dedupeKey || `${data.category}:${shipmentId}:${data.transportLegId || 'SHIPMENT'}`
  const existing = await ShipmentException.findOne({
    dedupeKey,
    status: { $in: ['OPEN', 'ASSIGNED', 'UNDER_INVESTIGATION', 'IN_PROGRESS', 'ESCALATED'] },
  })
  if (existing) return existing

  const exc = await ShipmentException.create({
    referenceCode: `EXC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
    shipmentId,
    transportLegId: data.transportLegId,
    category: data.category,
    severity: data.severity || 'MEDIUM',
    title: data.title,
    description: data.description,
    detectedByRule: data.detectedByRule || 'MANUAL_REPORT',
    responsibleOrgId: data.responsibleOrgId || organizationId,
    assignedToUserId: data.assignedToUserId,
    recommendedActions: data.recommendedActions || [],
    resolutionDeadline: data.resolutionDeadline,
    dedupeKey,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'EXCEPTION_DETECTED',
    description: `Exception [${exc.severity}]: ${exc.title}`,
    actorId,
    metadata: { exceptionId: exc._id, category: exc.category },
  })

  await audit({
    actorId,
    organizationId,
    action: 'EXCEPTION_CREATED',
    entityType: 'ShipmentException',
    entityId: exc._id,
    metadata: { shipmentId, category: exc.category, severity: exc.severity },
  })

  return exc
}

export async function updateExceptionStatus({ exceptionId, actorId, organizationId, status, resolutionNotes, assignedToUserId }) {
  if (!EXCEPTION_STATUS.includes(status)) {
    throw Object.assign(new Error(`Invalid exception status: ${status}`), { statusCode: 400 })
  }

  const exc = await ShipmentException.findById(exceptionId)
  if (!exc) throw Object.assign(new Error('Exception not found'), { statusCode: 404 })

  const prevStatus = exc.status
  exc.status = status
  if (assignedToUserId) exc.assignedToUserId = assignedToUserId
  if (status === 'RESOLVED' || status === 'CLOSED') {
    exc.resolvedAt = new Date()
    exc.resolvedByUserId = actorId
    exc.resolutionNotes = resolutionNotes
  }
  await exc.save()

  await ShipmentEvent.create({
    shipmentId: exc.shipmentId,
    organizationId,
    type: status === 'RESOLVED' ? 'EXCEPTION_RESOLVED' : 'EXCEPTION_UPDATED',
    description: `Exception ${exc.referenceCode} moved from ${prevStatus} to ${status}${resolutionNotes ? `: ${resolutionNotes}` : ''}`,
    actorId,
    metadata: { exceptionId: exc._id },
  })

  await audit({
    actorId,
    organizationId,
    action: 'EXCEPTION_STATUS_UPDATED',
    entityType: 'ShipmentException',
    entityId: exc._id,
    metadata: { prevStatus, status, resolutionNotes },
  })

  return exc
}
