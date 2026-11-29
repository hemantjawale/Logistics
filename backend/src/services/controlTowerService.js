import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { TransportLeg } from '../models/TransportLeg.js'
import { ShipmentException } from '../models/ShipmentException.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentApproval } from '../models/ShipmentApproval.js'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { Document } from '../models/Document.js'
import { Vehicle } from '../models/Vehicle.js'
import { Organization } from '../models/Organization.js'

/**
 * Unified Logistics Control Tower aggregation.
 * Scoped to authorized shipments for the user/organization (or all for ADMIN).
 */
export async function getControlTowerOverview({ user, activeOrganizationId, filters = {} }) {
  const shipmentQuery = {}

  if (user.role !== 'ADMIN') {
    const orClauses = [{ customerId: user._id }, { createdBy: user._id }, { assignedDriverId: user._id }]
    if (activeOrganizationId) {
      orClauses.push({ organizationId: activeOrganizationId })
      const participations = await ShipmentParticipant.find({
        organizationId: activeOrganizationId,
        status: 'ACTIVE',
      }).select('shipmentId').lean()
      const partIds = participations.map((p) => p.shipmentId)
      if (partIds.length > 0) orClauses.push({ _id: { $in: partIds } })
    }
    if (user.role === 'MANAGER') {
      orClauses.push({ organizationId: { $exists: false } }, { organizationId: null })
    }
    shipmentQuery.$or = orClauses
  }

  if (filters.geographicType) shipmentQuery.geographicType = filters.geographicType
  if (filters.tradeType) shipmentQuery.tradeType = filters.tradeType
  if (filters.businessType) shipmentQuery.businessType = filters.businessType
  if (filters.transportMode) shipmentQuery.transportMode = filters.transportMode
  if (filters.status) shipmentQuery.status = filters.status
  if (filters.fromDate || filters.toDate) {
    shipmentQuery.createdAt = {}
    if (filters.fromDate) shipmentQuery.createdAt.$gte = new Date(filters.fromDate)
    if (filters.toDate) shipmentQuery.createdAt.$lte = new Date(filters.toDate)
  }

  const shipments = await Shipment.find(shipmentQuery)
    .populate('organizationId', 'name orgType')
    .populate('currentResponsibleOrgId', 'name orgType')
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean()

  const shipmentIds = shipments.map((s) => s._id)

  const [
    openExceptions,
    pendingApprovals,
    pendingHandovers,
    overdueTasks,
    pendingDocs,
    vehiclesCount,
    inUseVehiclesCount,
    activePartnersCount,
    legs,
  ] = await Promise.all([
    ShipmentException.find({ shipmentId: { $in: shipmentIds }, status: { $nin: ['RESOLVED', 'CLOSED'] } })
      .populate('shipmentId', 'referenceId')
      .sort({ detectedAt: -1 })
      .limit(20)
      .lean(),
    ShipmentApproval.countDocuments({ shipmentId: { $in: shipmentIds }, status: 'PENDING' }),
    ShipmentHandover.countDocuments({
      shipmentId: { $in: shipmentIds },
      status: { $in: ['SCHEDULED', 'AWAITING_SENDER_CONFIRMATION', 'AWAITING_RECEIVER_CONFIRMATION', 'UNDER_INSPECTION'] },
    }),
    ShipmentTask.countDocuments({ shipmentId: { $in: shipmentIds }, status: { $in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE'] } }),
    Document.countDocuments({ shipmentId: { $in: shipmentIds }, status: { $in: ['PENDING', 'UPLOADED', 'REJECTED'] } }),
    Vehicle.countDocuments({}),
    Vehicle.countDocuments({ status: 'IN_USE' }),
    Organization.countDocuments({ isActive: true, verificationStatus: 'VERIFIED' }),
    TransportLeg.find({ shipmentId: { $in: shipmentIds } }).lean(),
  ])

  const kpis = {
    totalShipments: shipments.length,
    activeShipments: shipments.filter((s) => !['DELIVERED', 'CLOSED', 'CANCELLED'].includes(s.status)).length,
    domesticShipments: shipments.filter((s) => (s.geographicType || 'DOMESTIC') === 'DOMESTIC').length,
    internationalShipments: shipments.filter((s) => s.geographicType === 'INTERNATIONAL').length,
    importShipments: shipments.filter((s) => s.tradeType === 'IMPORT').length,
    exportShipments: shipments.filter((s) => s.tradeType === 'EXPORT').length,
    delayedShipments: shipments.filter((s) => s.status === 'DELAYED').length,
    openExceptionsCount: openExceptions.length,
    pendingApprovalsCount: pendingApprovals,
    pendingHandoversCount: pendingHandovers,
    outstandingTasksCount: overdueTasks,
    pendingDocumentsCount: pendingDocs,
    activePartnersCount,
    fleetUtilizationPercent: vehiclesCount > 0 ? Math.round((inUseVehiclesCount / vehiclesCount) * 100) : 0,
    byMode: {
      ROAD: legs.filter((l) => l.transportMode === 'ROAD').length + shipments.filter((s) => !s.isMultiLeg && s.transportMode === 'ROAD').length,
      RAIL: legs.filter((l) => l.transportMode === 'RAIL').length + shipments.filter((s) => !s.isMultiLeg && s.transportMode === 'RAIL').length,
      SEA: legs.filter((l) => l.transportMode === 'SEA').length + shipments.filter((s) => !s.isMultiLeg && s.transportMode === 'SEA').length,
      AIR: legs.filter((l) => l.transportMode === 'AIR').length,
    },
  }

  // Explicit tracking source classification — never misrepresent simulated/planned as live GPS
  const mapItems = shipments.map((s) => {
    const activeLeg = legs.find((l) => String(l.shipmentId) === String(s._id) && ['IN_TRANSIT', 'DELAYED'].includes(l.status))
    let trackingClassification = 'UNAVAILABLE'
    let position = null

    if (s.currentLocation?.lat != null && s.currentLocation?.lng != null) {
      position = { lat: s.currentLocation.lat, lng: s.currentLocation.lng, updatedAt: s.currentLocation.updatedAt }
      trackingClassification = activeLeg?.trackingSource === 'SIMULATED' ? 'SIMULATED' : 'ACTUAL_GPS'
    } else if (activeLeg?.currentLocation?.lat != null) {
      position = activeLeg.currentLocation
      trackingClassification = activeLeg.trackingSource || 'LAST_KNOWN'
    } else if (s.origin?.lat != null && s.origin?.lng != null) {
      position = { lat: s.origin.lat, lng: s.origin.lng }
      trackingClassification = 'PLANNED_ORIGIN'
    }

    return {
      shipmentId: s._id,
      referenceId: s.referenceId,
      status: s.status,
      geographicType: s.geographicType || 'DOMESTIC',
      origin: s.origin,
      destination: s.destination,
      position,
      trackingClassification,
      progressPercentage: s.progressPercentage ?? 0,
      predictedEta: s.predictedEta || s.eta,
    }
  })

  return {
    kpis,
    shipments,
    openExceptions,
    mapItems,
  }
}
