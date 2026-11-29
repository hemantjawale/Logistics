import { ShipmentParticipant, PARTICIPANT_ROLES } from '../models/ShipmentParticipant.js'
import { Shipment } from '../models/Shipment.js'
import { Organization } from '../models/Organization.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { getIO } from '../sockets/io.js'

function defaultPermissionsForParticipantRole(role) {
  switch (role) {
    case 'EXPORTER':
    case 'IMPORTER':
      return {
        canEditShipment: true,
        canUploadDocuments: true,
        canApproveDocuments: true,
        canCreateTasks: true,
        canAssignTasks: true,
        canViewFinancials: true,
        canManageLegs: false,
        canInitiateHandover: true,
        canSendMessages: true,
      }
    case 'FREIGHT_FORWARDER':
      return {
        canEditShipment: true,
        canUploadDocuments: true,
        canApproveDocuments: true,
        canCreateTasks: true,
        canAssignTasks: true,
        canViewFinancials: true,
        canManageLegs: true,
        canInitiateHandover: true,
        canSendMessages: true,
      }
    case 'CUSTOMS_BROKER':
      return {
        canEditShipment: false,
        canUploadDocuments: true,
        canApproveDocuments: true,
        canCreateTasks: true,
        canAssignTasks: false,
        canViewFinancials: false,
        canManageLegs: false,
        canInitiateHandover: false,
        canSendMessages: true,
      }
    case 'TRANSPORTER':
    case 'WAREHOUSE_OPERATOR':
    case 'CARRIER_OPERATOR':
      return {
        canEditShipment: false,
        canUploadDocuments: true,
        canApproveDocuments: false,
        canCreateTasks: true,
        canAssignTasks: false,
        canViewFinancials: false,
        canManageLegs: false,
        canInitiateHandover: true,
        canSendMessages: true,
      }
    case 'DRIVER':
      return {
        canEditShipment: false,
        canUploadDocuments: true,
        canApproveDocuments: false,
        canCreateTasks: false,
        canAssignTasks: false,
        canViewFinancials: false,
        canManageLegs: false,
        canInitiateHandover: true,
        canSendMessages: true,
      }
    case 'CONSIGNEE':
    case 'OBSERVER':
    default:
      return {
        canEditShipment: false,
        canUploadDocuments: false,
        canApproveDocuments: false,
        canCreateTasks: false,
        canAssignTasks: false,
        canViewFinancials: false,
        canManageLegs: false,
        canInitiateHandover: false,
        canSendMessages: true,
      }
  }
}

export async function addShipmentParticipant({
  shipmentId,
  organizationId,
  userId,
  role,
  invitedBy,
  permissions,
  isCurrentResponsible = false,
  addedReason,
  notes,
}) {
  if (!PARTICIPANT_ROLES.includes(role)) {
    throw Object.assign(new Error(`Invalid participant role: ${role}`), { statusCode: 400 })
  }
  if (!organizationId && !userId) {
    throw Object.assign(new Error('Either organizationId or userId is required'), { statusCode: 400 })
  }

  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  let org = null
  if (organizationId) {
    org = await Organization.findById(organizationId).lean()
    if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 })
  }

  // Upsert / avoid duplicate active participant
  const query = { shipmentId, role, status: 'ACTIVE' }
  if (organizationId) query.organizationId = organizationId
  else query.userId = userId

  const existing = await ShipmentParticipant.findOne(query)
  if (existing) {
    return existing
  }

  if (isCurrentResponsible && organizationId) {
    await ShipmentParticipant.updateMany(
      { shipmentId, isCurrentResponsible: true },
      { $set: { isCurrentResponsible: false } }
    )
    shipment.currentResponsibleOrgId = organizationId
    await shipment.save()
  }

  const participant = await ShipmentParticipant.create({
    shipmentId,
    organizationId,
    userId,
    role,
    status: 'ACTIVE',
    invitedBy,
    invitedAt: new Date(),
    joinedAt: new Date(),
    isCurrentResponsible,
    responsibleSince: isCurrentResponsible ? new Date() : undefined,
    permissions: { ...defaultPermissionsForParticipantRole(role), ...(permissions || {}) },
    addedReason,
    notes,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'PARTICIPANT_ADDED',
    description: `${org ? org.name : 'User'} joined shipment as ${role}`,
    actorId: invitedBy,
    metadata: { participantId: participant._id, role, organizationId, userId },
  })

  await audit({
    actorId: invitedBy,
    organizationId,
    action: 'SHIPMENT_PARTICIPANT_ADDED',
    entityType: 'ShipmentParticipant',
    entityId: participant._id,
    metadata: { shipmentId, role, organizationId, userId },
  })

  // Notify org owner or user
  const notifyUserId = userId || org?.ownerId
  if (notifyUserId) {
    await createNotification({
      userId: notifyUserId,
      organizationId,
      shipmentId,
      type: 'SHIPMENT_INVITATION',
      severity: 'INFO',
      importance: 'HIGH',
      title: `Added to Shipment ${shipment.referenceId}`,
      message: `You have been added as ${role} on shipment ${shipment.referenceId}.`,
      actionUrl: `/app/passport/${shipmentId}`,
      metadata: { shipmentId, referenceId: shipment.referenceId, role },
    })
  }

  try {
    const io = getIO()
    io.to(`shipment:${shipmentId}`).emit('shipment:participantAdded', {
      shipmentId: String(shipmentId),
      participant,
    })
  } catch { /* socket optional in tests */ }

  return participant
}

export async function listShipmentParticipants(shipmentId) {
  return ShipmentParticipant.find({ shipmentId, status: { $ne: 'REMOVED' } })
    .populate('organizationId', 'name orgType logo verificationStatus contactEmail')
    .populate('userId', 'name email phone role')
    .populate('invitedBy', 'name email')
    .sort({ createdAt: 1 })
    .lean()
}

export async function removeShipmentParticipant({ shipmentId, participantId, actorId }) {
  const participant = await ShipmentParticipant.findOne({ _id: participantId, shipmentId })
  if (!participant) throw Object.assign(new Error('Participant not found'), { statusCode: 404 })

  participant.status = 'REMOVED'
  participant.removedAt = new Date()
  participant.removedBy = actorId
  participant.isCurrentResponsible = false
  await participant.save()

  await ShipmentEvent.create({
    shipmentId,
    organizationId: participant.organizationId,
    type: 'PARTICIPANT_REMOVED',
    description: `Participant (${participant.role}) removed from shipment`,
    actorId,
    metadata: { participantId, role: participant.role },
  })

  await audit({
    actorId,
    organizationId: participant.organizationId,
    action: 'SHIPMENT_PARTICIPANT_REMOVED',
    entityType: 'ShipmentParticipant',
    entityId: participant._id,
    metadata: { shipmentId },
  })

  return participant
}

export async function transferShipmentResponsibility({ shipmentId, toOrganizationId, actorId, reason }) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  const previousOrgId = shipment.currentResponsibleOrgId

  await ShipmentParticipant.updateMany(
    { shipmentId, isCurrentResponsible: true },
    { $set: { isCurrentResponsible: false } }
  )

  const receiverParticipant = await ShipmentParticipant.findOneAndUpdate(
    { shipmentId, organizationId: toOrganizationId, status: 'ACTIVE' },
    { $set: { isCurrentResponsible: true, responsibleSince: new Date() } },
    { new: true }
  )

  shipment.currentResponsibleOrgId = toOrganizationId
  await shipment.save()

  await ShipmentEvent.create({
    shipmentId,
    organizationId: toOrganizationId,
    type: 'RESPONSIBILITY_TRANSFERRED',
    description: reason || `Cargo responsibility transferred to organization ${toOrganizationId}`,
    actorId,
    metadata: { previousOrgId, newOrgId: toOrganizationId },
  })

  await audit({
    actorId,
    organizationId: toOrganizationId,
    action: 'SHIPMENT_RESPONSIBILITY_TRANSFERRED',
    entityType: 'Shipment',
    entityId: shipmentId,
    metadata: { previousOrgId, toOrganizationId, reason },
  })

  return { shipment, receiverParticipant }
}
