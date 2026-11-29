import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { TransportLeg } from '../models/TransportLeg.js'
import { Document } from '../models/Document.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentApproval } from '../models/ShipmentApproval.js'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { AuditLog } from '../models/AuditLog.js'
import { Invoice } from '../models/Invoice.js'

/**
 * Builds the full Digital Shipment Passport for an authorized stakeholder.
 * Financial details are gated by `canViewFinancials`.
 */
export async function getDigitalShipmentPassport({ shipmentId, user, participant, activeOrganizationId }) {
  const shipment = await Shipment.findById(shipmentId)
    .populate('organizationId', 'name orgType logo verificationStatus')
    .populate('currentResponsibleOrgId', 'name orgType logo')
    .populate('assignedDriverId', 'name email phone performanceRating')
    .populate('assignedVehicleId', 'plateNumber model type capacityKg')
    .populate('customerId', 'name email phone legalName')
    .lean()

  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  const [
    participants,
    legs,
    documents,
    tasks,
    approvals,
    handovers,
    events,
    auditHistory,
    invoices,
  ] = await Promise.all([
    ShipmentParticipant.find({ shipmentId, status: { $ne: 'REMOVED' } })
      .populate('organizationId', 'name orgType logo verificationStatus')
      .populate('userId', 'name email role')
      .sort({ createdAt: 1 })
      .lean(),
    TransportLeg.find({ shipmentId })
      .populate('assignedOrganizationId', 'name orgType verificationStatus')
      .populate('assignedVehicleId', 'plateNumber model type')
      .populate('assignedDriverId', 'name email phone')
      .sort({ sequenceNumber: 1 })
      .lean(),
    Document.find({ shipmentId })
      .populate('uploadedById', 'name email')
      .populate('verifiedById', 'name email')
      .sort({ createdAt: -1 })
      .lean(),
    ShipmentTask.find({ shipmentId })
      .populate('assignedToOrgId', 'name orgType')
      .populate('assignedToUserId', 'name email')
      .sort({ deadline: 1, createdAt: -1 })
      .lean(),
    ShipmentApproval.find({ shipmentId })
      .populate('requestedByOrgId', 'name')
      .populate('approverOrgId', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    ShipmentHandover.find({ shipmentId })
      .populate('sendingOrgId', 'name orgType')
      .populate('receivingOrgId', 'name orgType')
      .sort({ scheduledAt: 1, createdAt: 1 })
      .lean(),
    ShipmentEvent.find({ shipmentId })
      .populate('actorId', 'name email role')
      .populate('organizationId', 'name orgType')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean(),
    AuditLog.find({ entityId: String(shipmentId) })
      .populate('actorId', 'name email role')
      .populate('organizationId', 'name')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean(),
    Invoice.find({ shipmentId }).lean(),
  ])

  const canViewFinancials =
    user.role === 'ADMIN' ||
    user.role === 'MANAGER' ||
    String(shipment.customerId?._id || shipment.customerId || '') === String(user._id) ||
    Boolean(participant?.permissions?.canViewFinancials) ||
    (activeOrganizationId && String(shipment.organizationId?._id || shipment.organizationId || '') === String(activeOrganizationId))

  const completedLegs = legs.filter((l) => l.status === 'COMPLETED')
  const currentLeg = legs.find((l) => ['IN_TRANSIT', 'DELAYED', 'AWAITING_HANDOVER', 'READY'].includes(l.status)) || legs[0] || null

  const nextActionTask = tasks.find((t) => ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE'].includes(t.status)) || null

  const passport = {
    identity: {
      shipmentId: shipment._id,
      referenceId: shipment.referenceId,
      geographicType: shipment.geographicType || 'DOMESTIC',
      tradeType: shipment.tradeType || 'DOMESTIC_ONLY',
      businessType: shipment.businessType,
      deliveryClassification: shipment.deliveryClassification || 'STANDARD',
      freightType: shipment.freightType || 'GENERAL',
      cargoHandling: shipment.cargoHandling || 'GENERAL',
      shipmentType: shipment.shipmentType,
      status: shipment.status,
      priority: shipment.shipmentPriority || 'NORMAL',
      qrVerificationUrl: `/verify/shipment/${shipment.referenceId}`,
    },
    overview: {
      origin: shipment.origin,
      destination: shipment.destination,
      originCountry: shipment.originCountry,
      destinationCountry: shipment.destinationCountry,
      cargoDescription: shipment.cargoDescription || shipment.customGoodsCategory || shipment.shipmentType,
      packageDetails: shipment.packageDetails,
      numberOfPackages: shipment.numberOfPackages,
      specialHandlingRequirements: shipment.specialHandlingRequirements || [],
      incoterms: shipment.incoterms,
      hsCode: shipment.hsCode,
      temperatureRange: shipment.temperatureRange,
      containerInfo: shipment.containerInfo,
      estimatedDeliveryDate: shipment.estimatedDeliveryDate || shipment.predictedEta || shipment.eta,
    },
    progress: {
      currentLocation: shipment.currentLocation,
      eta: shipment.eta,
      predictedEta: shipment.predictedEta,
      progressPercentage: shipment.progressPercentage ?? 0,
      isMultiLeg: shipment.isMultiLeg || legs.length > 1,
      totalLegs: legs.length || 1,
      completedLegsCount: completedLegs.length,
      currentLeg,
      nextRequiredAction: nextActionTask ? { type: 'TASK', title: nextActionTask.title, deadline: nextActionTask.deadline } : null,
      currentResponsibleOrg: shipment.currentResponsibleOrgId || shipment.organizationId,
    },
    stakeholders: participants,
    legs,
    documents: documents.map((doc) => ({
      ...doc,
      isAuthoritativeTemplate: doc.source === 'GENERATED_TEMPLATE',
    })),
    tasks,
    approvals,
    handovers,
    events,
    auditHistory,
    financials: canViewFinancials
      ? {
          visible: true,
          estimatedCost: shipment.totalEstimatedCost ?? shipment.price,
          actualCost: shipment.totalActualCost ?? shipment.paymentAmount,
          paymentStatus: shipment.paymentStatus,
          paymentOption: shipment.paymentOption,
          currency: shipment.declaredValueCurrency || 'INR',
          invoices,
          legCosts: legs.map((l) => ({
            legNumber: l.sequenceNumber,
            mode: l.transportMode,
            estimatedCost: l.estimatedCost,
            actualCost: l.actualCost,
          })),
        }
      : { visible: false, message: 'Financial details restricted to authorized stakeholders' },
  }

  return passport
}

/**
 * Public/limited QR verification payload — exposes NO confidential customer, financial, or document info.
 */
export async function getPublicPassportVerification(referenceId) {
  const shipment = await Shipment.findOne({ referenceId })
    .select('referenceId status geographicType tradeType origin.name destination.name progressPercentage eta predictedEta createdAt updatedAt currentLegNumber totalLegs')
    .lean()

  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  const legs = await TransportLeg.find({ shipmentId: shipment._id })
    .select('sequenceNumber transportMode origin.name destination.name status')
    .sort({ sequenceNumber: 1 })
    .lean()

  return {
    verified: true,
    referenceId: shipment.referenceId,
    status: shipment.status,
    geographicType: shipment.geographicType || 'DOMESTIC',
    originName: shipment.origin?.name,
    destinationName: shipment.destination?.name,
    progressPercentage: shipment.progressPercentage ?? 0,
    totalLegs: legs.length || shipment.totalLegs || 1,
    currentLegNumber: shipment.currentLegNumber || 1,
    legsSummary: legs.map((l) => ({
      sequenceNumber: l.sequenceNumber,
      mode: l.transportMode,
      from: l.origin?.name,
      to: l.destination?.name,
      status: l.status,
    })),
    lastUpdatedAt: shipment.updatedAt,
    notice: 'Limited public verification view. Sign in as an authorized stakeholder for full Digital Shipment Passport details.',
  }
}
