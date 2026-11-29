import { ShipmentApproval, APPROVAL_TYPES } from '../models/ShipmentApproval.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { getIO } from '../sockets/io.js'

export async function listShipmentApprovals(shipmentId, { status } = {}) {
  const query = { shipmentId }
  if (status) query.status = status

  return ShipmentApproval.find(query)
    .populate('requestedByUserId', 'name email')
    .populate('requestedByOrgId', 'name orgType')
    .populate('approverUserId', 'name email')
    .populate('approverOrgId', 'name orgType')
    .populate('decidedByUserId', 'name email')
    .sort({ createdAt: -1 })
    .lean()
}

export async function requestApproval({ shipmentId, actorId, organizationId, data }) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  if (!data?.approvalType || !APPROVAL_TYPES.includes(data.approvalType)) {
    throw Object.assign(new Error('Valid approvalType is required'), { statusCode: 400 })
  }
  if (!data?.title) throw Object.assign(new Error('Approval title is required'), { statusCode: 400 })

  const approval = await ShipmentApproval.create({
    shipmentId,
    transportLegId: data.transportLegId,
    approvalType: data.approvalType,
    title: data.title,
    description: data.description,
    requestedByUserId: actorId,
    requestedByOrgId: organizationId,
    approverUserId: data.approverUserId,
    approverOrgId: data.approverOrgId,
    deadline: data.deadline,
    relatedTaskId: data.relatedTaskId,
    relatedDocumentId: data.relatedDocumentId,
    attachments: data.attachments || [],
    metadata: data.metadata,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'APPROVAL_REQUESTED',
    description: `Approval requested: ${approval.title} (${approval.approvalType})`,
    actorId,
    metadata: { approvalId: approval._id, approvalType: approval.approvalType },
  })

  await audit({
    actorId,
    organizationId,
    action: 'SHIPMENT_APPROVAL_REQUESTED',
    entityType: 'ShipmentApproval',
    entityId: approval._id,
    metadata: { shipmentId, approvalType: approval.approvalType },
  })

  if (data.approverUserId) {
    await createNotification({
      userId: data.approverUserId,
      organizationId: data.approverOrgId,
      shipmentId,
      type: 'APPROVAL_REQUESTED',
      severity: 'INFO',
      importance: 'HIGH',
      title: `Approval Required: ${approval.title}`,
      message: `Your approval is requested for shipment ${shipment.referenceId}.`,
      actionUrl: `/app/collaboration/${shipmentId}`,
    })
  }

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:approvalUpdated', { shipmentId: String(shipmentId), approval })
  } catch { /* optional */ }

  return approval
}

export async function decideApproval({ shipmentId, approvalId, actorId, organizationId, decision, comment, rejectionReason }) {
  if (!['APPROVED', 'REJECTED'].includes(decision)) {
    throw Object.assign(new Error('Decision must be APPROVED or REJECTED'), { statusCode: 400 })
  }

  const approval = await ShipmentApproval.findOne({ _id: approvalId, shipmentId })
  if (!approval) throw Object.assign(new Error('Approval request not found'), { statusCode: 404 })

  if (approval.status !== 'PENDING') {
    throw Object.assign(new Error(`Approval already ${approval.status}`), { statusCode: 409 })
  }
  if (decision === 'REJECTED' && !rejectionReason && !comment) {
    throw Object.assign(new Error('Rejection reason or comment is required'), { statusCode: 400 })
  }

  approval.status = decision
  approval.decidedAt = new Date()
  approval.decidedByUserId = actorId
  approval.comment = comment
  if (decision === 'REJECTED') approval.rejectionReason = rejectionReason || comment
  await approval.save()

  // Update related task if present
  if (approval.relatedTaskId) {
    await ShipmentTask.findByIdAndUpdate(approval.relatedTaskId, {
      $set: {
        status: decision === 'APPROVED' ? 'COMPLETED' : 'REJECTED',
        approvedBy: decision === 'APPROVED' ? actorId : undefined,
        approvedAt: decision === 'APPROVED' ? new Date() : undefined,
        completedAt: decision === 'APPROVED' ? new Date() : undefined,
        rejectionReason: decision === 'REJECTED' ? approval.rejectionReason : undefined,
      },
    })
  }

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: `APPROVAL_${decision}`,
    description: `Approval "${approval.title}" ${decision.toLowerCase()}${comment ? `: ${comment}` : ''}`,
    actorId,
    metadata: { approvalId: approval._id, decision },
  })

  await audit({
    actorId,
    organizationId,
    action: `SHIPMENT_APPROVAL_${decision}`,
    entityType: 'ShipmentApproval',
    entityId: approval._id,
    metadata: { shipmentId, decision, comment },
  })

  if (approval.requestedByUserId) {
    await createNotification({
      userId: approval.requestedByUserId,
      organizationId: approval.requestedByOrgId,
      shipmentId,
      type: `APPROVAL_${decision}`,
      severity: decision === 'APPROVED' ? 'SUCCESS' : 'WARNING',
      importance: 'HIGH',
      title: `Approval ${decision}: ${approval.title}`,
      message: `Your approval request "${approval.title}" was ${decision.toLowerCase()}.`,
    })
  }

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:approvalUpdated', { shipmentId: String(shipmentId), approval })
  } catch { /* optional */ }

  return approval
}
