import mongoose from 'mongoose'
import { z } from 'zod'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { Shipment } from '../models/Shipment.js'
import { TransportLeg } from '../models/TransportLeg.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { Organization } from '../models/Organization.js'
import { Document } from '../models/Document.js'
import { AuditLog } from '../models/AuditLog.js'
import { getIO } from '../sockets/io.js'

const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }) }
const id = z.string().regex(/^[a-f\d]{24}$/i)
const condition = z.enum(['GOOD', 'MINOR_DAMAGE', 'MAJOR_DAMAGE', 'MISSING_ITEMS'])
const evidence = z.object({
  cargoCondition: condition,
  notes: z.string().trim().max(4000).optional(),
  photos: z.array(z.string().url().regex(/^https?:\/\//)).max(20).default([]),
  actualPackageCount: z.number().int().nonnegative().optional(),
  actualWeight: z.number().nonnegative().optional(),
})
const scheduleSchema = z.object({
  sendingOrgId: id, receivingOrgId: id,
  fromLegId: id.optional(), toLegId: id.optional(),
  sendingRepUserId: id.optional(), receivingRepUserId: id.optional(),
  handoverLocation: z.object({ name: z.string().trim().min(1), lat: z.number().min(-90).max(90).optional(), lng: z.number().min(-180).max(180).optional(), address: z.string().optional() }),
  scheduledAt: z.coerce.date().optional(),
  expectedPackageCount: z.number().int().nonnegative().optional(), expectedWeight: z.number().nonnegative().optional(),
  requiredDocuments: z.array(z.string()).max(30).default([]), notes: z.string().max(4000).optional(),
})

export async function listHandoversForShipment(shipmentId) {
  return ShipmentHandover.find({ shipmentId }).select('-verificationCode -verificationCodeExpiresAt')
    .populate('sendingOrgId receivingOrgId', 'name orgType')
    .populate('sendingRepUserId receivingRepUserId', 'name')
    .populate('fromLegId toLegId', 'sequenceNumber transportMode origin destination')
    .sort({ scheduledAt: 1, createdAt: 1 }).lean()
}
export async function listHandoversForOrganization(organizationId) {
  return ShipmentHandover.find({ $or: [{ sendingOrgId: organizationId }, { receivingOrgId: organizationId }] })
    .select('-verificationCode -verificationCodeExpiresAt')
    .populate('shipmentId', 'referenceId status').populate('sendingOrgId receivingOrgId', 'name orgType')
    .sort({ createdAt: -1 }).lean()
}
async function requireRepresentative(organizationId, actorId, expectedOrgId, session) {
  if (!organizationId || String(organizationId) !== String(expectedOrgId)) fail('Switch to the organization responsible for this acknowledgement', 403)
  const org = await Organization.findOne({ _id: organizationId, isActive: true }).session(session)
  const member = await OrganizationMembership.findOne({ organizationId, userId: actorId, status: 'ACTIVE' }).session(session)
  if (!org || !member || (member.orgRole !== 'ORG_ADMIN' && !member.permissions?.canManageHandovers)) fail('Handover permission required in this organization', 403)
}
async function requireParticipant(shipmentId, organizationId, session) {
  if (!await ShipmentParticipant.exists({ shipmentId, organizationId, status: 'ACTIVE' }).session(session)) fail('Both organizations must be active shipment participants')
}
async function record(session, args, handover, type, previousStatus, metadata = {}) {
  const { actorId, organizationId, shipmentId } = args
  await ShipmentEvent.create([{ shipmentId, actorId, organizationId, type, previousStatus, updatedStatus: handover.status,
    description: type.replaceAll('_', ' '), evidenceUrls: handover.photos.map(p => p.url),
    metadata: { handoverId: handover._id, ...metadata } }], { session })
  await AuditLog.create([{ actorId, organizationId, action: type, entityType: 'ShipmentHandover', entityId: String(handover._id), metadata: { shipmentId, previousStatus, status: handover.status, ...metadata } }], { session })
}
async function atomic(args, operation) {
  const result = await mongoose.connection.transaction(session => operation(session))
  try { getIO().to(`shipment:${args.shipmentId}`).emit('shipment:handoverUpdated', { shipmentId: String(args.shipmentId), handover: result }) } catch { /* socket optional */ }
  return result
}
async function load(args, session) {
  const handover = await ShipmentHandover.findOne({ _id: args.handoverId, shipmentId: args.shipmentId }).session(session)
  if (!handover) fail('Handover not found', 404)
  return handover
}
function addEvidence(handover, data, actorId) {
  handover.cargoCondition = data.cargoCondition
  if (data.notes) handover.cargoConditionNotes = data.notes
  handover.photos.push(...data.photos.map(url => ({ url, uploadedBy: actorId, uploadedAt: new Date() })))
}
export async function scheduleHandover(args) {
  const data = scheduleSchema.parse(args.data)
  return atomic(args, async session => {
    const shipment = await Shipment.findById(args.shipmentId).session(session)
    if (!shipment) fail('Shipment not found', 404)
    if (['CLOSED', 'CANCELLED', 'DELIVERED'].includes(shipment.status)) fail('Shipment is no longer open for handovers', 409)
    if (data.sendingOrgId === data.receivingOrgId) fail('Sender and receiver must be different organizations')
    await requireRepresentative(args.organizationId, args.actorId, data.sendingOrgId, session)
    for (const orgId of [data.sendingOrgId, data.receivingOrgId]) await requireParticipant(args.shipmentId, orgId, session)
    if (String(shipment.currentResponsibleOrgId || shipment.organizationId) !== data.sendingOrgId) fail('Sender must currently hold cargo responsibility', 409)
    for (const [legId, orgId] of [[data.fromLegId, data.sendingOrgId], [data.toLegId, data.receivingOrgId]]) {
      if (legId && !await TransportLeg.exists({ _id: legId, shipmentId: args.shipmentId, assignedOrganizationId: orgId, status: { $ne: 'CANCELLED' } }).session(session)) fail('Leg must belong to this shipment and the corresponding organization')
    }
    if (data.fromLegId) {
      const fromLeg = await TransportLeg.findById(data.fromLegId).session(session)
      data.requiredDocuments = [...new Set([...data.requiredDocuments, ...fromLeg.requiredDocuments])]
    }
    if (data.fromLegId && data.toLegId) {
      const next = await TransportLeg.findById(data.toLegId).session(session)
      if (String(next.previousLegId) !== data.fromLegId) fail('Handover legs must be connected in the journey')
    }
    for (const [userId, orgId] of [[data.sendingRepUserId, data.sendingOrgId], [data.receivingRepUserId, data.receivingOrgId]]) {
      if (userId && !await OrganizationMembership.exists({ userId, organizationId: orgId, status: 'ACTIVE' }).session(session)) fail('Representative must be an active organization member')
    }
    if (await ShipmentHandover.exists({ shipmentId: args.shipmentId, status: { $nin: ['COMPLETED', 'REJECTED'] } }).session(session)) fail('Resolve the existing handover before scheduling another', 409)
    // Serialize scheduling against concurrent requests for the same shipment.
    shipment.markModified('currentResponsibleOrgId')
    shipment.currentResponsibleOrgId = data.sendingOrgId
    await shipment.save({ session })
    const [handover] = await ShipmentHandover.create([{ ...data, shipmentId: args.shipmentId,
      expectedPackageCount: data.expectedPackageCount ?? shipment.numberOfPackages,
      expectedWeight: data.expectedWeight ?? shipment.packageDetails?.weight,
      verificationMethod: 'AUTHENTICATED_ACKNOWLEDGEMENT', status: 'AWAITING_SENDER_CONFIRMATION' }], { session })
    await record(session, args, handover, 'HANDOVER_SCHEDULED', undefined)
    return handover
  })
}
export async function confirmHandoverSender(args) {
  const data = evidence.parse(args)
  return atomic(args, async session => {
    const handover = await load(args, session)
    await requireRepresentative(args.organizationId, args.actorId, handover.sendingOrgId, session)
    await requireParticipant(args.shipmentId, handover.sendingOrgId, session)
    if (handover.sendingRepUserId && String(handover.sendingRepUserId) !== String(args.actorId)) fail('Only the designated sender representative can acknowledge', 403)
    if (handover.status !== 'AWAITING_SENDER_CONFIRMATION' || handover.senderConfirmed) fail('Handover is not awaiting sender confirmation', 409)
    const previous = handover.status
    addEvidence(handover, data, args.actorId)
    handover.senderConfirmed = true
    handover.senderConfirmedAt = new Date()
    handover.senderConfirmedBy = args.actorId
    handover.status = 'AWAITING_RECEIVER_CONFIRMATION'
    await handover.save({ session })
    await record(session, args, handover, 'HANDOVER_SENDER_CONFIRMED', previous)
    return handover
  })
}
export async function confirmHandoverReceiver(args) {
  const data = evidence.parse(args)
  return atomic(args, async session => {
    const handover = await load(args, session)
    await requireRepresentative(args.organizationId, args.actorId, handover.receivingOrgId, session)
    await requireParticipant(args.shipmentId, handover.receivingOrgId, session)
    if (handover.receivingRepUserId && String(handover.receivingRepUserId) !== String(args.actorId)) fail('Only the designated receiver representative can acknowledge', 403)
    if (handover.status !== 'AWAITING_RECEIVER_CONFIRMATION' || !handover.senderConfirmed || handover.receiverConfirmed) fail('Handover is not awaiting receiver confirmation', 409)
    if (String(handover.senderConfirmedBy) === String(args.actorId)) fail('A different representative must acknowledge receipt', 403)
    if (data.cargoCondition !== 'GOOD') fail('Report a discrepancy for damaged or missing cargo before transferring custody', 409)
    if (handover.expectedPackageCount !== undefined && data.actualPackageCount !== handover.expectedPackageCount) fail('Count the packages; discrepancies must be resolved before acceptance', 409)
    if (handover.expectedWeight !== undefined && data.actualWeight !== handover.expectedWeight) fail('Verify the cargo weight; discrepancies must be resolved before acceptance', 409)
    const documents = await Document.find({ shipmentId: args.shipmentId, type: { $in: handover.requiredDocuments }, status: { $in: ['APPROVED', 'VERIFIED'] }, $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).session(session)
    if (handover.requiredDocuments.some(type => !documents.some(doc => doc.type === type))) fail('Required documents must pass internal review before acceptance', 409)
    const shipment = await Shipment.findOne({ _id: args.shipmentId, currentResponsibleOrgId: handover.sendingOrgId, status: { $nin: ['CLOSED', 'CANCELLED', 'DELIVERED'] } }).session(session)
    if (!shipment) fail('Shipment responsibility or status changed; handover cannot proceed', 409)
    if (handover.fromLegId) {
      const leg = await TransportLeg.findOne({ _id: handover.fromLegId, shipmentId: args.shipmentId, status: { $in: ['AWAITING_HANDOVER', 'COMPLETED'] } }).session(session)
      if (!leg) fail('The incoming leg must have arrived before handover', 409)
      if (leg.handoverConditions?.requirePhotos && data.photos.length === 0) fail('Photographic receipt evidence is required for this leg', 409)
      leg.status = 'COMPLETED'
      leg.actualArrival ||= new Date()
      await leg.save({ session })
    }
    // Outgoing legs retain their readiness checks; custody alone does not make a leg ready.
    const previous = handover.status
    addEvidence(handover, data, args.actorId)
    Object.assign(handover, { actualPackageCount: data.actualPackageCount, actualWeight: data.actualWeight, quantityVerified: true, documentsVerified: true, providedDocuments: documents.map(doc => doc._id), receiverConfirmed: true, receiverConfirmedBy: args.actorId, receiverConfirmedAt: new Date(), actualAt: new Date(), verificationMethod: 'AUTHENTICATED_ACKNOWLEDGEMENT', verificationCompleted: true, status: 'COMPLETED' })
    await handover.save({ session })
    await ShipmentParticipant.updateMany({ shipmentId: args.shipmentId, isCurrentResponsible: true }, { $set: { isCurrentResponsible: false } }, { session })
    await ShipmentParticipant.updateMany({ shipmentId: args.shipmentId, organizationId: handover.receivingOrgId, status: 'ACTIVE' }, { $set: { isCurrentResponsible: true, responsibleSince: new Date() } }, { session })
    shipment.currentResponsibleOrgId = handover.receivingOrgId
    await shipment.save({ session })
    await record(session, args, handover, 'HANDOVER_COMPLETED', previous, { previousOrgId: handover.sendingOrgId, newOrgId: handover.receivingOrgId })
    return handover
  })
}
export async function rejectOrDisputeHandover(args) {
  const data = z.object({ action: z.enum(['REJECTED', 'DISPUTED']).default('REJECTED'), reason: z.string().trim().min(1).max(4000) }).parse(args)
  return atomic(args, async session => {
    const handover = await load(args, session)
    if (![String(handover.sendingOrgId), String(handover.receivingOrgId)].includes(String(args.organizationId))) fail('Only sender or receiver may dispute a handover', 403)
    await requireRepresentative(args.organizationId, args.actorId, args.organizationId, session)
    if (['COMPLETED', 'REJECTED', 'DISPUTED'].includes(handover.status)) fail('Handover is already closed or disputed', 409)
    const previous = handover.status
    Object.assign(handover, { status: data.action, disputeReason: data.reason, disputeRaisedBy: args.actorId, disputeRaisedAt: new Date() })
    await handover.save({ session })
    await record(session, args, handover, `HANDOVER_${data.action}`, previous, { reason: data.reason })
    return handover
  })
}

// Resolve by closing the disputed record, preserving every acknowledgement and
// leaving custody unchanged. A corrected handover requires fresh signatures.
export async function resolveHandoverDispute(args) {
  const { resolution } = z.object({ resolution: z.string().trim().min(1).max(4000) }).parse(args)
  return atomic(args, async session => {
    const handover = await load(args, session)
    await requireRepresentative(args.organizationId, args.actorId, handover.sendingOrgId, session)
    const member = await OrganizationMembership.findOne({ organizationId: args.organizationId, userId: args.actorId, status: 'ACTIVE', orgRole: 'ORG_ADMIN' }).session(session)
    if (!member) fail('The sending organization administrator must resolve the dispute', 403)
    if (handover.status !== 'DISPUTED') fail('Handover is not disputed', 409)
    handover.status = 'REJECTED'
    handover.disputeResolvedAt = new Date()
    handover.disputeResolution = resolution
    await handover.save({ session })
    await record(session, args, handover, 'HANDOVER_DISPUTE_RESOLVED', 'DISPUTED', { resolution })
    return handover
  })
}
