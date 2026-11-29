import crypto from 'crypto'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { Shipment } from '../models/Shipment.js'
import { TransportLeg } from '../models/TransportLeg.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { transferShipmentResponsibility } from './participantService.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { Organization } from '../models/Organization.js'
import { getIO } from '../sockets/io.js'

export async function listHandoversForShipment(shipmentId) {
  return ShipmentHandover.find({ shipmentId })
    .populate('sendingOrgId', 'name orgType')
    .populate('receivingOrgId', 'name orgType')
    .populate('sendingRepUserId', 'name email phone')
    .populate('receivingRepUserId', 'name email phone')
    .populate('fromLegId', 'sequenceNumber transportMode origin destination')
    .populate('toLegId', 'sequenceNumber transportMode origin destination')
    .sort({ scheduledAt: 1, createdAt: 1 })
    .lean()
}

export async function listHandoversForOrganization(organizationId) {
  return ShipmentHandover.find({
    $or: [{ sendingOrgId: organizationId }, { receivingOrgId: organizationId }],
  })
    .populate('shipmentId', 'referenceId status origin destination')
    .populate('sendingOrgId', 'name orgType')
    .populate('receivingOrgId', 'name orgType')
    .sort({ createdAt: -1 })
    .lean()
}

export async function scheduleHandover({ shipmentId, actorId, organizationId, data }) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  if (!data?.sendingOrgId || !data?.receivingOrgId) {
    throw Object.assign(new Error('sendingOrgId and receivingOrgId are required'), { statusCode: 400 })
  }

  const verificationMethod = data.verificationMethod || 'OTP'
  const verificationCode =
    verificationMethod === 'OTP'
      ? String(Math.floor(100000 + Math.random() * 900000))
      : verificationMethod === 'QR'
        ? crypto.randomBytes(12).toString('hex')
        : undefined

  const handover = await ShipmentHandover.create({
    shipmentId,
    fromLegId: data.fromLegId,
    toLegId: data.toLegId,
    sendingOrgId: data.sendingOrgId,
    receivingOrgId: data.receivingOrgId,
    sendingRepUserId: data.sendingRepUserId,
    receivingRepUserId: data.receivingRepUserId,
    handoverLocation: data.handoverLocation,
    scheduledAt: data.scheduledAt || new Date(),
    expectedPackageCount: data.expectedPackageCount ?? shipment.numberOfPackages,
    expectedWeight: data.expectedWeight ?? shipment.packageDetails?.weight,
    requiredDocuments: data.requiredDocuments || [],
    verificationMethod,
    verificationCode,
    verificationCodeExpiresAt: verificationCode ? new Date(Date.now() + 24 * 60 * 60 * 1000) : undefined,
    status: 'AWAITING_SENDER_CONFIRMATION',
    notes: data.notes,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'HANDOVER_SCHEDULED',
    description: `Cargo handover scheduled between organizations`,
    location: data.handoverLocation,
    actorId,
    metadata: { handoverId: handover._id, sendingOrgId: data.sendingOrgId, receivingOrgId: data.receivingOrgId },
  })

  await audit({
    actorId,
    organizationId,
    action: 'HANDOVER_SCHEDULED',
    entityType: 'ShipmentHandover',
    entityId: handover._id,
    metadata: { shipmentId },
  })

  // Notify receiving org owner
  const receivingOrg = await Organization.findById(data.receivingOrgId).select('ownerId name').lean()
  if (receivingOrg?.ownerId) {
    await createNotification({
      userId: receivingOrg.ownerId,
      organizationId: data.receivingOrgId,
      shipmentId,
      type: 'HANDOVER_REQUEST',
      severity: 'INFO',
      importance: 'HIGH',
      title: `Handover Scheduled: ${shipment.referenceId}`,
      message: `A cargo handover for shipment ${shipment.referenceId} has been scheduled for ${receivingOrg.name}.`,
      actionUrl: `/app/handovers/${shipmentId}`,
    })
  }

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:handoverUpdated', { shipmentId: String(shipmentId), handover })
  } catch { /* optional */ }

  return handover
}

export async function confirmHandoverSender({ shipmentId, handoverId, actorId, organizationId, cargoCondition, notes, photos }) {
  const handover = await ShipmentHandover.findOne({ _id: handoverId, shipmentId })
  if (!handover) throw Object.assign(new Error('Handover not found'), { statusCode: 404 })

  if (handover.senderConfirmed) {
    throw Object.assign(new Error('Sender has already confirmed this handover'), { statusCode: 409 })
  }

  handover.senderConfirmed = true
  handover.senderConfirmedAt = new Date()
  handover.senderConfirmedBy = actorId
  if (cargoCondition) handover.cargoCondition = cargoCondition
  if (notes) handover.cargoConditionNotes = notes
  if (Array.isArray(photos) && photos.length > 0) {
    handover.photos.push(...photos.map((url) => ({ url, uploadedBy: actorId, uploadedAt: new Date() })))
  }
  handover.status = handover.receiverConfirmed ? 'COMPLETED' : 'AWAITING_RECEIVER_CONFIRMATION'
  await handover.save()

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'HANDOVER_SENDER_CONFIRMED',
    description: `Sending organization confirmed cargo handover`,
    actorId,
    metadata: { handoverId: handover._id },
  })

  await audit({
    actorId,
    organizationId,
    action: 'HANDOVER_SENDER_CONFIRMED',
    entityType: 'ShipmentHandover',
    entityId: handover._id,
    metadata: { shipmentId },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:handoverUpdated', { shipmentId: String(shipmentId), handover })
  } catch { /* optional */ }

  return handover
}

export async function confirmHandoverReceiver({
  shipmentId,
  handoverId,
  actorId,
  organizationId,
  verificationCode,
  actualPackageCount,
  actualWeight,
  cargoCondition,
  notes,
  photos,
}) {
  const handover = await ShipmentHandover.findOne({ _id: handoverId, shipmentId })
  if (!handover) throw Object.assign(new Error('Handover not found'), { statusCode: 404 })

  if (handover.receiverConfirmed) {
    throw Object.assign(new Error('Receiver has already confirmed this handover'), { statusCode: 409 })
  }
  if (!handover.senderConfirmed) {
    throw Object.assign(new Error('Sender must confirm handover before receiver can accept'), { statusCode: 400 })
  }

  if (handover.verificationMethod === 'OTP' || handover.verificationMethod === 'QR') {
    if (handover.verificationCode && verificationCode && handover.verificationCode !== verificationCode) {
      throw Object.assign(new Error('Invalid handover verification code'), { statusCode: 400 })
    }
    if (handover.verificationCode && verificationCode === handover.verificationCode) {
      handover.verificationCompleted = true
    }
  }

  handover.receiverConfirmed = true
  handover.receiverConfirmedAt = new Date()
  handover.receiverConfirmedBy = actorId
  handover.actualAt = new Date()
  if (actualPackageCount !== undefined) {
    handover.actualPackageCount = actualPackageCount
    handover.quantityVerified = handover.expectedPackageCount === undefined || actualPackageCount === handover.expectedPackageCount
  }
  if (actualWeight !== undefined) handover.actualWeight = actualWeight
  if (cargoCondition) handover.cargoCondition = cargoCondition
  if (notes) handover.notes = notes
  if (Array.isArray(photos) && photos.length > 0) {
    handover.photos.push(...photos.map((url) => ({ url, uploadedBy: actorId, uploadedAt: new Date() })))
  }

  handover.status = 'COMPLETED'
  await handover.save()

  // Complete fromLeg and mark toLeg READY if applicable
  if (handover.fromLegId) {
    await TransportLeg.findByIdAndUpdate(handover.fromLegId, {
      $set: { status: 'COMPLETED', actualArrival: new Date() },
    })
  }
  if (handover.toLegId) {
    await TransportLeg.findOneAndUpdate(
      { _id: handover.toLegId, status: { $in: ['PLANNED', 'ASSIGNED', 'AWAITING_DOCUMENTS'] } },
      { $set: { status: 'READY' } }
    )
  }

  // Transfer cargo responsibility to receiving organization
  await transferShipmentResponsibility({
    shipmentId,
    toOrganizationId: handover.receivingOrgId,
    actorId,
    reason: `Digital handover #${handover._id} completed`,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'HANDOVER_COMPLETED',
    description: `Cargo handover accepted and responsibility transferred`,
    location: handover.handoverLocation,
    actorId,
    metadata: { handoverId: handover._id, receivingOrgId: handover.receivingOrgId },
  })

  await audit({
    actorId,
    organizationId,
    action: 'HANDOVER_COMPLETED',
    entityType: 'ShipmentHandover',
    entityId: handover._id,
    metadata: { shipmentId, receivingOrgId: handover.receivingOrgId },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:handoverUpdated', { shipmentId: String(shipmentId), handover })
  } catch { /* optional */ }

  return handover
}

export async function rejectOrDisputeHandover({ shipmentId, handoverId, actorId, organizationId, action = 'REJECTED', reason, exceptionType }) {
  if (!['REJECTED', 'DISPUTED'].includes(action)) {
    throw Object.assign(new Error('Action must be REJECTED or DISPUTED'), { statusCode: 400 })
  }
  if (!reason) {
    throw Object.assign(new Error('Reason is required when rejecting or disputing a handover'), { statusCode: 400 })
  }

  const handover = await ShipmentHandover.findOne({ _id: handoverId, shipmentId })
  if (!handover) throw Object.assign(new Error('Handover not found'), { statusCode: 404 })

  handover.status = action
  handover.disputeReason = reason
  handover.disputeRaisedBy = actorId
  handover.disputeRaisedAt = new Date()
  if (exceptionType) {
    handover.exceptions.push({
      type: exceptionType,
      description: reason,
      reportedBy: actorId,
      reportedAt: new Date(),
    })
  }
  await handover.save()

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: `HANDOVER_${action}`,
    description: `Handover ${action.toLowerCase()}: ${reason}`,
    actorId,
    metadata: { handoverId: handover._id, exceptionType },
  })

  await audit({
    actorId,
    organizationId,
    action: `HANDOVER_${action}`,
    entityType: 'ShipmentHandover',
    entityId: handover._id,
    metadata: { shipmentId, reason, exceptionType },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:handoverUpdated', { shipmentId: String(shipmentId), handover })
  } catch { /* optional */ }

  return handover
}
