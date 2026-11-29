import crypto from 'crypto'
import { TransportLeg } from '../models/TransportLeg.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentException } from '../models/ShipmentException.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { PartnerProfile } from '../models/PartnerProfile.js'
import { createNotification } from './notificationService.js'
import { audit } from './auditService.js'
import { getIO } from '../sockets/io.js'

const DEFAULT_HANDOVER_BUFFER_MIN = Number(process.env.DELAY_PROPAGATION_BUFFER_MIN || 60)

/**
 * Deterministic topological sort of transport legs using Kahn's algorithm.
 * Prevents circular dependencies and ensures downstream propagation runs in dependency order.
 */
function topologicalSortLegs(legs) {
  const byId = new Map(legs.map((l) => [String(l._id), l]))
  const inDegree = new Map()
  const children = new Map()

  for (const leg of legs) {
    const id = String(leg._id)
    inDegree.set(id, 0)
    children.set(id, [])
  }

  for (const leg of legs) {
    const id = String(leg._id)
    const deps = new Set([
      ...(leg.dependsOnLegIds || []).map(String),
      ...(leg.previousLegId ? [String(leg.previousLegId)] : []),
    ])
    for (const depId of deps) {
      if (byId.has(depId) && depId !== id) {
        children.get(depId).push(id)
        inDegree.set(id, inDegree.get(id) + 1)
      }
    }
  }

  const queue = []
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) queue.push(id)
  }

  const ordered = []
  while (queue.length > 0) {
    const curr = queue.shift()
    ordered.push(byId.get(curr))
    for (const nextId of children.get(curr) || []) {
      inDegree.set(nextId, inDegree.get(nextId) - 1)
      if (inDegree.get(nextId) === 0) queue.push(nextId)
    }
  }

  if (ordered.length !== legs.length) {
    throw Object.assign(new Error('Circular dependency detected in transport legs'), { statusCode: 400 })
  }

  return ordered
}

/**
 * Deterministic Cascading Delay Management Engine.
 * Evaluates how a delay on `delayedLegId` propagates across all downstream legs,
 * detects missed cutoffs/connections, updates estimated delivery date, creates
 * deduplicated exceptions and resolution tasks, and notifies stakeholders.
 */
export async function propagateLegDelay({
  shipmentId,
  delayedLegId,
  delayMinutes,
  reason = 'Operational delay reported',
  actorId,
  organizationId,
}) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  const rawLegs = await TransportLeg.find({ shipmentId }).sort({ sequenceNumber: 1 })
  if (rawLegs.length === 0) {
    throw Object.assign(new Error('No transport legs found for shipment'), { statusCode: 404 })
  }

  const legs = topologicalSortLegs(rawLegs)
  const delayedLegIndex = legs.findIndex((l) => String(l._id) === String(delayedLegId))
  if (delayedLegIndex === -1) {
    throw Object.assign(new Error('Delayed leg not found in shipment'), { statusCode: 404 })
  }

  const delayedLeg = legs[delayedLegIndex]
  const delayMs = Math.max(0, Number(delayMinutes || 0)) * 60 * 1000

  // 1. Update delayed leg status & estimated arrival
  const baseArrival = delayedLeg.plannedArrival || delayedLeg.estimatedArrival || new Date()
  const newDelayedArrival = new Date(new Date(baseArrival).getTime() + delayMs)

  delayedLeg.status = 'DELAYED'
  delayedLeg.estimatedArrival = newDelayedArrival
  await delayedLeg.save()

  // 2. Propagate downstream through subsequent legs
  const affectedLegs = []
  let missedConnections = 0
  let prevArrival = newDelayedArrival

  for (let i = delayedLegIndex + 1; i < legs.length; i++) {
    const nextLeg = legs[i]
    const bufferMin = nextLeg.handoverConditions?.minimumHandoverBufferMin ?? DEFAULT_HANDOVER_BUFFER_MIN
    const requiredReadyTime = new Date(prevArrival.getTime() + bufferMin * 60 * 1000)

    const plannedDep = nextLeg.plannedDeparture ? new Date(nextLeg.plannedDeparture) : null
    const cutoff = nextLeg.cutoffTime ? new Date(nextLeg.cutoffTime) : null

    const missedCutoff = Boolean(cutoff && requiredReadyTime > cutoff)
    const missedDeparture = Boolean(plannedDep && requiredReadyTime > plannedDep)
    const connectionAtRisk = missedCutoff || missedDeparture

    let downstreamShiftMs = 0
    if (plannedDep && requiredReadyTime > plannedDep) {
      downstreamShiftMs = requiredReadyTime.getTime() - plannedDep.getTime()
    }

    let estimatedNextArrival = nextLeg.plannedArrival ? new Date(nextLeg.plannedArrival) : null
    if (estimatedNextArrival && downstreamShiftMs > 0) {
      estimatedNextArrival = new Date(estimatedNextArrival.getTime() + downstreamShiftMs)
      nextLeg.estimatedArrival = estimatedNextArrival
      await nextLeg.save()
    }

    if (connectionAtRisk) {
      missedConnections += 1
    }

    affectedLegs.push({
      legId: nextLeg._id,
      sequenceNumber: nextLeg.sequenceNumber,
      transportMode: nextLeg.transportMode,
      origin: nextLeg.origin?.name,
      destination: nextLeg.destination?.name,
      plannedDeparture: plannedDep,
      cutoffTime: cutoff,
      requiredReadyTime,
      missedCutoff,
      missedDeparture,
      connectionAtRisk,
      downstreamShiftMinutes: Math.round(downstreamShiftMs / 60000),
      estimatedArrival: estimatedNextArrival,
    })

    prevArrival = estimatedNextArrival || requiredReadyTime
  }

  // 3. Update shipment estimated delivery date & status
  const lastLeg = legs[legs.length - 1]
  const updatedFinalEta = lastLeg.estimatedArrival || lastLeg.plannedArrival || prevArrival
  if (updatedFinalEta) {
    shipment.predictedEta = updatedFinalEta
    shipment.estimatedDeliveryDate = updatedFinalEta
    shipment.predictedEtaUpdatedAt = new Date()
  }
  if (['IN_TRANSIT', 'ASSIGNED', 'PICKED_UP'].includes(shipment.status)) {
    shipment.status = 'DELAYED'
  }
  await shipment.save()

  // 4. Create deduplicated ShipmentException
  const dedupeKey = `CASCADE_DELAY:${shipmentId}:${delayedLeg._id}`
  let exception = await ShipmentException.findOne({
    dedupeKey,
    status: { $in: ['OPEN', 'ASSIGNED', 'UNDER_INVESTIGATION', 'IN_PROGRESS', 'ESCALATED'] },
  })

  if (!exception) {
    exception = await ShipmentException.create({
      referenceCode: `EXC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
      shipmentId,
      transportLegId: delayedLeg._id,
      category: missedConnections > 0 ? 'MISSED_CONNECTION' : 'DELAYED_LEG',
      severity: missedConnections > 0 ? 'CRITICAL' : delayMinutes >= 120 ? 'HIGH' : 'MEDIUM',
      title: missedConnections > 0
        ? `Cascading Delay: Leg #${delayedLeg.sequenceNumber} threatens ${missedConnections} downstream connection(s)`
        : `Delay on Leg #${delayedLeg.sequenceNumber} (${delayMinutes} min)`,
      description: `${reason}. New estimated arrival: ${newDelayedArrival.toISOString()}.`,
      detectedByRule: 'CASCADING_DELAY_ENGINE_V1',
      responsibleOrgId: delayedLeg.assignedOrganizationId || shipment.currentResponsibleOrgId,
      estimatedImpact: {
        delayMinutes: Number(delayMinutes),
        affectedLegIds: affectedLegs.filter((a) => a.connectionAtRisk).map((a) => a.legId),
        missedCutoff: affectedLegs.some((a) => a.missedCutoff),
        summary: `${affectedLegs.filter((a) => a.connectionAtRisk).length} downstream leg(s) at risk`,
      },
      recommendedActions: [
        'Coordinate with freight forwarder to evaluate next available departure/cutoff',
        'Notify customs broker and receiving terminal of revised ETA',
        'Verify handover readiness to minimize port/warehouse dwell time',
      ],
      resolutionDeadline: new Date(Date.now() + 4 * 60 * 60 * 1000),
      dedupeKey,
    })

    // 5. Automatically create a resolution task
    const participants = await ShipmentParticipant.find({ shipmentId, status: 'ACTIVE' }).lean()
    const forwarder = participants.find((p) => p.role === 'FREIGHT_FORWARDER')

    const resolutionTask = await ShipmentTask.create({
      shipmentId,
      transportLegId: delayedLeg._id,
      title: `Resolve Cascading Delay from Leg #${delayedLeg.sequenceNumber}`,
      description: `Leg #${delayedLeg.sequenceNumber} delayed by ${delayMinutes} min (${reason}). ${missedConnections} downstream connection(s) impacted.`,
      category: 'RESOLUTION',
      priority: missedConnections > 0 ? 'CRITICAL' : 'HIGH',
      createdByUserId: actorId || shipment.createdBy,
      createdByOrgId: organizationId,
      assignedToOrgId: forwarder?.organizationId || shipment.organizationId,
      status: forwarder?.organizationId ? 'ASSIGNED' : 'PENDING',
      deadline: new Date(Date.now() + 4 * 60 * 60 * 1000),
      isBlocking: missedConnections > 0,
      isSystemGenerated: true,
      triggerEvent: 'CASCADING_DELAY_PROPAGATION',
    })

    exception.relatedTaskId = resolutionTask._id
    await exception.save()

    // 6. Notify all active stakeholders
    for (const p of participants) {
      const targetUser = p.userId
      if (targetUser) {
        await createNotification({
          userId: targetUser,
          organizationId: p.organizationId,
          shipmentId,
          type: 'CASCADING_DELAY_ALERT',
          severity: missedConnections > 0 ? 'ERROR' : 'WARNING',
          importance: 'HIGH',
          title: `Cascading Delay Alert: ${shipment.referenceId}`,
          message: `Leg #${delayedLeg.sequenceNumber} delayed by ${delayMinutes} min. ${missedConnections} connection(s) at risk.`,
          actionUrl: `/app/passport/${shipmentId}`,
        })
      }
    }
  }

  // 7. Find valid alternative partners ONLY from real PartnerProfile records
  const atRiskModes = [...new Set(affectedLegs.filter((a) => a.connectionAtRisk).map((a) => a.transportMode))]
  let validAlternatives = []
  if (atRiskModes.length > 0) {
    validAlternatives = await PartnerProfile.find({
      supportedModes: { $in: atRiskModes },
      isAcceptingRfqs: true,
    })
      .populate('organizationId', 'name orgType verificationStatus')
      .limit(5)
      .lean()
  }

  // 8. Record audit & event trail
  await ShipmentEvent.create({
    shipmentId,
    transportLegId: delayedLeg._id,
    organizationId,
    type: 'CASCADING_DELAY_PROPAGATED',
    description: `Delay of ${delayMinutes} min on Leg #${delayedLeg.sequenceNumber} propagated. ${missedConnections} connection(s) at risk.`,
    actorId,
    metadata: { delayMinutes, missedConnections, updatedFinalEta, exceptionId: exception._id },
  })

  await audit({
    actorId,
    organizationId,
    action: 'CASCADING_DELAY_PROPAGATED',
    entityType: 'Shipment',
    entityId: shipmentId,
    metadata: { delayedLegId, delayMinutes, missedConnections, updatedFinalEta },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:delayPropagated', {
      shipmentId: String(shipmentId),
      delayedLegId: String(delayedLegId),
      delayMinutes,
      missedConnections,
      updatedFinalEta,
      exception,
    })
  } catch { /* optional */ }

  return {
    shipmentId,
    delayedLeg: {
      legId: delayedLeg._id,
      sequenceNumber: delayedLeg.sequenceNumber,
      delayMinutes: Number(delayMinutes),
      newEstimatedArrival: newDelayedArrival,
    },
    affectedLegs,
    missedConnectionsCount: missedConnections,
    updatedFinalEta,
    exception,
    availableAlternativePartners: validAlternatives.map((alt) => ({
      organizationId: alt.organizationId?._id,
      name: alt.organizationId?.name,
      orgType: alt.organizationId?.orgType,
      supportedModes: alt.supportedModes,
      note: 'Verified system partner record (requires RFQ/booking confirmation)',
    })),
  }
}
