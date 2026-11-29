import { TransportLeg, LEG_STATUS, LEG_TRANSPORT_MODES } from '../models/TransportLeg.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { Vehicle } from '../models/Vehicle.js'
import { User } from '../models/User.js'
import { addShipmentParticipant } from './participantService.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { haversineKm } from '../utils/geo.js'
import { getIO } from '../sockets/io.js'

const VALID_LEG_TRANSITIONS = {
  PLANNED: ['AWAITING_ASSIGNMENT', 'ASSIGNED', 'AWAITING_DOCUMENTS', 'READY', 'CANCELLED'],
  AWAITING_ASSIGNMENT: ['ASSIGNED', 'CANCELLED'],
  ASSIGNED: ['AWAITING_DOCUMENTS', 'READY', 'IN_TRANSIT', 'CANCELLED'],
  AWAITING_DOCUMENTS: ['READY', 'IN_TRANSIT', 'CANCELLED'],
  READY: ['IN_TRANSIT', 'DELAYED', 'CANCELLED'],
  IN_TRANSIT: ['DELAYED', 'AWAITING_HANDOVER', 'COMPLETED', 'CANCELLED'],
  DELAYED: ['IN_TRANSIT', 'AWAITING_HANDOVER', 'COMPLETED', 'CANCELLED'],
  AWAITING_HANDOVER: ['COMPLETED', 'DELAYED'],
  COMPLETED: [],
  CANCELLED: [],
}

function estimateLegHours(distanceKm, mode) {
  const speeds = { ROAD: 45, RAIL: 55, SEA: 30, AIR: 650 }
  const speed = speeds[mode] || 45
  return Math.max(0.5, Math.round((distanceKm / speed) * 10) / 10)
}

export async function listLegsForShipment(shipmentId) {
  return TransportLeg.find({ shipmentId })
    .populate('assignedOrganizationId', 'name orgType verificationStatus')
    .populate('assignedVehicleId', 'plateNumber model type capacityKg')
    .populate('assignedDriverId', 'name email phone')
    .sort({ sequenceNumber: 1 })
    .lean()
}

export async function createTransportLeg({ shipmentId, actorId, organizationId, data }) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  if (!data?.transportMode || !LEG_TRANSPORT_MODES.includes(data.transportMode)) {
    throw Object.assign(new Error('Valid transportMode (ROAD, RAIL, SEA, AIR) is required'), { statusCode: 400 })
  }
  if (!data?.origin?.name || !data?.destination?.name) {
    throw Object.assign(new Error('Origin and destination names are required'), { statusCode: 400 })
  }

  const existingLegs = await TransportLeg.find({ shipmentId }).sort({ sequenceNumber: 1 })
  const sequenceNumber = data.sequenceNumber ?? existingLegs.length + 1
  const previousLeg = existingLegs.find((l) => l.sequenceNumber === sequenceNumber - 1)

  let distanceKm = data.distanceKm
  if (!distanceKm && data.origin.lat != null && data.origin.lng != null && data.destination.lat != null && data.destination.lng != null) {
    distanceKm = Math.round(haversineKm(data.origin, data.destination) * 100) / 100
  }

  const estimatedDurationHrs = data.estimatedDurationHrs ?? (distanceKm ? estimateLegHours(distanceKm, data.transportMode) : undefined)

  const leg = await TransportLeg.create({
    shipmentId,
    sequenceNumber,
    transportMode: data.transportMode,
    origin: data.origin,
    destination: data.destination,
    intermediateStops: data.intermediateStops || [],
    assignedOrganizationId: data.assignedOrganizationId,
    assignedVehicleId: data.assignedVehicleId,
    assignedDriverId: data.assignedDriverId,
    carrierName: data.carrierName,
    carrierBookingRef: data.carrierBookingRef,
    vesselName: data.vesselName,
    voyageNumber: data.voyageNumber,
    containerNumber: data.containerNumber,
    plannedDeparture: data.plannedDeparture,
    plannedArrival: data.plannedArrival,
    estimatedArrival: data.estimatedArrival || data.plannedArrival,
    cutoffTime: data.cutoffTime,
    estimatedCost: data.estimatedCost,
    currency: data.currency || 'INR',
    distanceKm,
    estimatedDurationHrs,
    requiredDocuments: data.requiredDocuments || [],
    status: data.assignedOrganizationId ? 'ASSIGNED' : 'PLANNED',
    handoverConditions: data.handoverConditions,
    previousLegId: previousLeg?._id,
    dependsOnLegIds: previousLeg ? [previousLeg._id] : [],
    notes: data.notes,
    specialInstructions: data.specialInstructions,
  })

  // Update shipment multi-leg metadata
  const allLegsCount = existingLegs.length + 1
  shipment.isMultiLeg = allLegsCount > 1
  shipment.totalLegs = allLegsCount
  if (data.estimatedCost) {
    shipment.totalEstimatedCost = (shipment.totalEstimatedCost || 0) + Number(data.estimatedCost)
  }
  await shipment.save()

  // Auto-add assigned organization as participant
  if (data.assignedOrganizationId) {
    const roleMap = {
      ROAD: 'TRANSPORTER',
      SEA: 'CARRIER_OPERATOR',
      AIR: 'CARRIER_OPERATOR',
      RAIL: 'CARRIER_OPERATOR',
    }
    await addShipmentParticipant({
      shipmentId,
      organizationId: data.assignedOrganizationId,
      role: roleMap[data.transportMode] || 'TRANSPORTER',
      invitedBy: actorId,
      addedReason: `Assigned to Leg #${sequenceNumber} (${data.transportMode})`,
    })
  }

  await ShipmentEvent.create({
    shipmentId,
    transportLegId: leg._id,
    organizationId,
    type: 'TRANSPORT_LEG_CREATED',
    description: `Leg #${sequenceNumber} (${data.transportMode}) created: ${data.origin.name} → ${data.destination.name}`,
    actorId,
    metadata: { legId: leg._id, sequenceNumber, transportMode: data.transportMode },
  })

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEG_CREATED',
    entityType: 'TransportLeg',
    entityId: leg._id,
    metadata: { shipmentId, sequenceNumber, transportMode: data.transportMode },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:legUpdated', { shipmentId: String(shipmentId), leg })
  } catch { /* optional */ }

  return leg
}

export async function updateTransportLeg({ shipmentId, legId, actorId, organizationId, updates }) {
  const leg = await TransportLeg.findOne({ _id: legId, shipmentId })
  if (!leg) throw Object.assign(new Error('Transport leg not found'), { statusCode: 404 })

  if (leg.status === 'COMPLETED' && !updates.allowAuditOverride) {
    throw Object.assign(new Error('Completed transportation legs cannot be modified without audit override'), { statusCode: 400 })
  }

  const updatable = [
    'transportMode', 'origin', 'destination', 'intermediateStops',
    'carrierName', 'carrierBookingRef', 'vesselName', 'voyageNumber', 'containerNumber',
    'plannedDeparture', 'plannedArrival', 'estimatedArrival', 'cutoffTime',
    'estimatedCost', 'actualCost', 'requiredDocuments', 'handoverConditions',
    'notes', 'specialInstructions', 'trackingSource',
  ]
  for (const key of updatable) {
    if (updates[key] !== undefined) leg[key] = updates[key]
  }
  await leg.save()

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEG_UPDATED',
    entityType: 'TransportLeg',
    entityId: leg._id,
    metadata: { shipmentId, updatedFields: Object.keys(updates) },
  })

  return leg
}

export async function assignTransportLeg({ shipmentId, legId, actorId, organizationId, assignedOrganizationId, assignedVehicleId, assignedDriverId, carrierName, carrierBookingRef }) {
  const leg = await TransportLeg.findOne({ _id: legId, shipmentId })
  if (!leg) throw Object.assign(new Error('Transport leg not found'), { statusCode: 404 })

  if (assignedOrganizationId) {
    leg.assignedOrganizationId = assignedOrganizationId
    const roleMap = { ROAD: 'TRANSPORTER', SEA: 'CARRIER_OPERATOR', AIR: 'CARRIER_OPERATOR', RAIL: 'CARRIER_OPERATOR' }
    await addShipmentParticipant({
      shipmentId,
      organizationId: assignedOrganizationId,
      role: roleMap[leg.transportMode] || 'TRANSPORTER',
      invitedBy: actorId,
      addedReason: `Assigned to Leg #${leg.sequenceNumber}`,
    })
  }

  if (assignedVehicleId) {
    const vehicle = await Vehicle.findById(assignedVehicleId).lean()
    if (!vehicle) throw Object.assign(new Error('Vehicle not found'), { statusCode: 404 })
    leg.assignedVehicleId = assignedVehicleId
  }

  if (assignedDriverId) {
    const driver = await User.findById(assignedDriverId).lean()
    if (!driver || driver.role !== 'DRIVER') throw Object.assign(new Error('Driver not found'), { statusCode: 404 })
    leg.assignedDriverId = assignedDriverId

    await addShipmentParticipant({
      shipmentId,
      userId: assignedDriverId,
      role: 'DRIVER',
      invitedBy: actorId,
      addedReason: `Assigned as driver for Leg #${leg.sequenceNumber}`,
    })

    await createNotification({
      userId: assignedDriverId,
      shipmentId,
      type: 'LEG_ASSIGNMENT',
      severity: 'INFO',
      importance: 'HIGH',
      title: `Assigned to Leg #${leg.sequenceNumber}`,
      message: `You have been assigned to transport leg ${leg.origin.name} → ${leg.destination.name}.`,
    })
  }

  if (carrierName) leg.carrierName = carrierName
  if (carrierBookingRef) leg.carrierBookingRef = carrierBookingRef

  if (leg.status === 'PLANNED' || leg.status === 'AWAITING_ASSIGNMENT') {
    leg.status = 'ASSIGNED'
  }
  await leg.save()

  // Sync legacy shipment fields if Leg #1 road assignment
  if (leg.sequenceNumber === 1 && (assignedVehicleId || assignedDriverId)) {
    const shipmentUpdate = {}
    if (assignedVehicleId) shipmentUpdate.assignedVehicleId = assignedVehicleId
    if (assignedDriverId) shipmentUpdate.assignedDriverId = assignedDriverId
    await Shipment.findByIdAndUpdate(shipmentId, { $set: shipmentUpdate })
  }

  await ShipmentEvent.create({
    shipmentId,
    transportLegId: leg._id,
    organizationId,
    type: 'TRANSPORT_LEG_ASSIGNED',
    description: `Leg #${leg.sequenceNumber} assigned`,
    actorId,
    metadata: { legId: leg._id, assignedOrganizationId, assignedVehicleId, assignedDriverId },
  })

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEG_ASSIGNED',
    entityType: 'TransportLeg',
    entityId: leg._id,
    metadata: { shipmentId, assignedOrganizationId, assignedVehicleId, assignedDriverId },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:legUpdated', { shipmentId: String(shipmentId), leg })
  } catch { /* optional */ }

  return leg
}

export async function updateTransportLegStatus({ shipmentId, legId, actorId, organizationId, status, location, notes }) {
  if (!LEG_STATUS.includes(status)) {
    throw Object.assign(new Error(`Invalid leg status: ${status}`), { statusCode: 400 })
  }

  const leg = await TransportLeg.findOne({ _id: legId, shipmentId })
  if (!leg) throw Object.assign(new Error('Transport leg not found'), { statusCode: 404 })

  const allowedNext = VALID_LEG_TRANSITIONS[leg.status] || []
  if (leg.status !== status && !allowedNext.includes(status)) {
    throw Object.assign(
      new Error(`Invalid leg transition from ${leg.status} to ${status}`),
      { statusCode: 400 }
    )
  }

  // Check blocking prerequisite tasks before starting IN_TRANSIT or COMPLETED
  if (status === 'IN_TRANSIT' || status === 'READY') {
    const blockingTasks = await ShipmentTask.find({
      shipmentId,
      transportLegId: leg._id,
      isBlocking: true,
      status: { $nin: ['COMPLETED', 'CANCELLED'] },
    }).lean()
    if (blockingTasks.length > 0) {
      throw Object.assign(
        new Error(`Cannot transition leg to ${status}: ${blockingTasks.length} blocking task(s) incomplete`),
        { statusCode: 400 }
      )
    }
  }

  const previousStatus = leg.status
  leg.status = status
  if (status === 'IN_TRANSIT' && !leg.actualDeparture) leg.actualDeparture = new Date()
  if (status === 'COMPLETED' && !leg.actualArrival) leg.actualArrival = new Date()
  if (location) leg.currentLocation = { ...location, updatedAt: new Date() }
  if (notes) leg.notes = notes
  await leg.save()

  // Update shipment currentLegNumber
  if (status === 'IN_TRANSIT') {
    await Shipment.findByIdAndUpdate(shipmentId, {
      $set: { currentLegNumber: leg.sequenceNumber, lastEventAt: new Date() },
    })
  }

  await ShipmentEvent.create({
    shipmentId,
    transportLegId: leg._id,
    organizationId,
    type: 'TRANSPORT_LEG_STATUS_UPDATED',
    description: `Leg #${leg.sequenceNumber} status changed from ${previousStatus} to ${status}`,
    previousStatus,
    updatedStatus: status,
    location,
    actorId,
    metadata: { legId: leg._id, sequenceNumber: leg.sequenceNumber },
  })

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEG_STATUS_UPDATED',
    entityType: 'TransportLeg',
    entityId: leg._id,
    metadata: { shipmentId, previousStatus, newStatus: status },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:legUpdated', { shipmentId: String(shipmentId), leg })
  } catch { /* optional */ }

  return leg
}

export async function deleteTransportLeg({ shipmentId, legId, actorId, organizationId }) {
  const leg = await TransportLeg.findOne({ _id: legId, shipmentId })
  if (!leg) throw Object.assign(new Error('Transport leg not found'), { statusCode: 404 })

  if (['IN_TRANSIT', 'AWAITING_HANDOVER', 'COMPLETED'].includes(leg.status)) {
    throw Object.assign(new Error('Started or completed transportation legs cannot be deleted'), { statusCode: 400 })
  }

  await TransportLeg.deleteOne({ _id: leg._id })

  // Resequence remaining legs
  const remaining = await TransportLeg.find({ shipmentId }).sort({ sequenceNumber: 1 })
  for (let i = 0; i < remaining.length; i++) {
    remaining[i].sequenceNumber = i + 1
    remaining[i].previousLegId = i > 0 ? remaining[i - 1]._id : undefined
    await remaining[i].save()
  }

  await Shipment.findByIdAndUpdate(shipmentId, {
    $set: {
      totalLegs: Math.max(1, remaining.length),
      isMultiLeg: remaining.length > 1,
    },
  })

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEG_DELETED',
    entityType: 'TransportLeg',
    entityId: leg._id,
    metadata: { shipmentId, sequenceNumber: leg.sequenceNumber },
  })

  return { deleted: true }
}

export async function reorderTransportLegs({ shipmentId, orderedLegIds, actorId, organizationId }) {
  const legs = await TransportLeg.find({ shipmentId }).sort({ sequenceNumber: 1 })
  const startedLegs = legs.filter((l) => ['IN_TRANSIT', 'AWAITING_HANDOVER', 'COMPLETED'].includes(l.status))
  if (startedLegs.length > 0) {
    throw Object.assign(new Error('Cannot reorder legs once transportation has started'), { statusCode: 400 })
  }

  for (let i = 0; i < orderedLegIds.length; i++) {
    await TransportLeg.findOneAndUpdate(
      { _id: orderedLegIds[i], shipmentId },
      {
        $set: {
          sequenceNumber: i + 1,
          previousLegId: i > 0 ? orderedLegIds[i - 1] : undefined,
        },
      }
    )
  }

  await audit({
    actorId,
    organizationId,
    action: 'TRANSPORT_LEGS_REORDERED',
    entityType: 'Shipment',
    entityId: shipmentId,
    metadata: { orderedLegIds },
  })

  return listLegsForShipment(shipmentId)
}
