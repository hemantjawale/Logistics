import crypto from 'crypto'
import { PartnerProfile } from '../models/PartnerProfile.js'
import { Organization } from '../models/Organization.js'
import { RFQ } from '../models/RFQ.js'
import { PartnerQuotation } from '../models/PartnerQuotation.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { addShipmentParticipant } from './participantService.js'
import { rankQuotations, rankPartners } from './rankingService.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'

export async function discoverPartners({
  orgType,
  transportMode,
  cargoSpecialization,
  region,
  verifiedOnly,
  minCapacityKg,
  preference = 'BALANCED',
} = {}) {
  const orgQuery = { isActive: true }
  if (orgType) orgQuery.orgType = orgType
  if (verifiedOnly === true || verifiedOnly === 'true') orgQuery.verificationStatus = 'VERIFIED'

  const matchingOrgs = await Organization.find(orgQuery).select('_id').lean()
  const orgIds = matchingOrgs.map((o) => o._id)

  const profileQuery = { organizationId: { $in: orgIds }, isAcceptingRfqs: true }
  if (transportMode) profileQuery.supportedModes = transportMode
  if (cargoSpecialization) profileQuery.cargoSpecializations = cargoSpecialization
  if (region) profileQuery.serviceRegions = { $regex: region, $options: 'i' }
  if (minCapacityKg) profileQuery.availableCapacityKg = { $gte: Number(minCapacityKg) }

  const profiles = await PartnerProfile.find(profileQuery)
    .populate('organizationId', 'name orgType logo verificationStatus performanceMetrics serviceRegions contactEmail')
    .lean()

  return rankPartners(profiles, { preference, requiredWeightKg: Number(minCapacityKg || 0) })
}

export async function upsertPartnerProfile({ organizationId, actorId, data }) {
  const profile = await PartnerProfile.findOneAndUpdate(
    { organizationId },
    { $set: { ...data, organizationId } },
    { new: true, upsert: true, runValidators: true }
  ).lean()

  await audit({
    actorId,
    organizationId,
    action: 'PARTNER_PROFILE_UPDATED',
    entityType: 'PartnerProfile',
    entityId: profile._id,
  })

  return profile
}

export async function createRFQ({ requesterOrgId, requesterUserId, data }) {
  if (!data?.title || !data?.origin?.name || !data?.destination?.name || !data?.weightKg) {
    throw Object.assign(new Error('title, origin, destination, and weightKg are required'), { statusCode: 400 })
  }

  const referenceId = `RFQ-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
  const rfq = await RFQ.create({
    referenceId,
    shipmentId: data.shipmentId,
    requesterOrgId,
    requesterUserId,
    title: data.title,
    origin: data.origin,
    destination: data.destination,
    cargoCategory: data.cargoCategory || 'GENERAL',
    cargoDescription: data.cargoDescription,
    weightKg: data.weightKg,
    dimensions: data.dimensions,
    numberOfPackages: data.numberOfPackages || 1,
    transportModes: data.transportModes || ['ROAD'],
    requiredService: data.requiredService || 'END_TO_END_FREIGHT',
    expectedPickupDate: data.expectedPickupDate,
    expectedDeliveryDate: data.expectedDeliveryDate,
    specialHandlingRequirements: data.specialHandlingRequirements || [],
    requiredDocuments: data.requiredDocuments || [],
    submissionDeadline: data.submissionDeadline || new Date(Date.now() + 3 * 24 * 60 * 60 * 1000),
    visibility: data.visibility || 'PUBLIC',
    invitedOrgIds: data.invitedOrgIds || [],
    legacyInternationalQuoteId: data.legacyInternationalQuoteId,
  })

  await audit({
    actorId: requesterUserId,
    organizationId: requesterOrgId,
    action: 'RFQ_CREATED',
    entityType: 'RFQ',
    entityId: rfq._id,
    metadata: { referenceId, shipmentId: data.shipmentId },
  })

  return rfq
}

export async function listRFQs({ organizationId, status } = {}) {
  const query = {}
  if (status) query.status = status
  if (organizationId) {
    query.$or = [
      { requesterOrgId: organizationId },
      { visibility: 'PUBLIC' },
      { invitedOrgIds: organizationId },
    ]
  }

  return RFQ.find(query)
    .populate('requesterOrgId', 'name orgType verificationStatus')
    .populate('shipmentId', 'referenceId status')
    .sort({ createdAt: -1 })
    .lean()
}

export async function submitQuotation({ rfqId, partnerOrgId, submittedByUserId, data }) {
  const rfq = await RFQ.findById(rfqId)
  if (!rfq) throw Object.assign(new Error('RFQ not found'), { statusCode: 404 })
  if (rfq.status !== 'OPEN' && rfq.status !== 'EVALUATING') {
    throw Object.assign(new Error(`RFQ is ${rfq.status} and no longer accepting quotations`), { statusCode: 400 })
  }

  if (data?.quotedPrice == null || data?.estimatedTransitDays == null) {
    throw Object.assign(new Error('quotedPrice and estimatedTransitDays are required'), { statusCode: 400 })
  }

  const quotation = await PartnerQuotation.create({
    rfqId,
    partnerOrgId,
    submittedByUserId,
    quotedPrice: data.quotedPrice,
    currency: data.currency || 'INR',
    estimatedTransitDays: data.estimatedTransitDays,
    availableCapacityKg: data.availableCapacityKg,
    availabilityDate: data.availabilityDate,
    additionalCharges: data.additionalCharges || [],
    includedServices: data.includedServices || [],
    excludedServices: data.excludedServices || [],
    termsAndConditions: data.termsAndConditions,
    validUntil: data.validUntil || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  })

  await createNotification({
    userId: rfq.requesterUserId,
    organizationId: rfq.requesterOrgId,
    shipmentId: rfq.shipmentId,
    type: 'QUOTATION_RECEIVED',
    severity: 'INFO',
    importance: 'HIGH',
    title: `New Quotation for ${rfq.referenceId}`,
    message: `Received a quotation of ${quotation.currency} ${quotation.quotedPrice} (${quotation.estimatedTransitDays} days).`,
    actionUrl: `/app/marketplace`,
  })

  await audit({
    actorId: submittedByUserId,
    organizationId: partnerOrgId,
    action: 'QUOTATION_SUBMITTED',
    entityType: 'PartnerQuotation',
    entityId: quotation._id,
    metadata: { rfqId, quotedPrice: quotation.quotedPrice },
  })

  return quotation
}

export async function compareQuotations({ rfqId, preference = 'BALANCED' }) {
  const quotations = await PartnerQuotation.find({ rfqId })
    .populate('partnerOrgId', 'name orgType logo verificationStatus performanceMetrics serviceRegions')
    .lean()

  return rankQuotations(quotations, { preference })
}

export async function acceptQuotation({ rfqId, quotationId, actorId, organizationId }) {
  const rfq = await RFQ.findById(rfqId)
  if (!rfq) throw Object.assign(new Error('RFQ not found'), { statusCode: 404 })
  if (rfq.status === 'AWARDED') {
    throw Object.assign(new Error('RFQ has already been awarded'), { statusCode: 409 })
  }

  const quotation = await PartnerQuotation.findOne({ _id: quotationId, rfqId })
  if (!quotation) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 })
  if (quotation.status === 'ACCEPTED') {
    throw Object.assign(new Error('Quotation already accepted'), { statusCode: 409 })
  }

  quotation.status = 'ACCEPTED'
  quotation.decidedByUserId = actorId
  quotation.decidedAt = new Date()
  await quotation.save()

  // Reject other competing quotations
  await PartnerQuotation.updateMany(
    { rfqId, _id: { $ne: quotationId }, status: { $in: ['SUBMITTED', 'SHORTLISTED', 'COUNTER_OFFERED'] } },
    { $set: { status: 'REJECTED', decidedByUserId: actorId, decidedAt: new Date(), rejectionReason: 'Another quotation was selected' } }
  )

  rfq.status = 'AWARDED'
  rfq.awardedQuotationId = quotation._id
  rfq.awardedPartnerOrgId = quotation.partnerOrgId
  rfq.awardedAt = new Date()
  await rfq.save()

  // Link winning partner to shipment if shipmentId exists
  if (rfq.shipmentId) {
    const partnerOrg = await Organization.findById(quotation.partnerOrgId).select('orgType name').lean()
    const roleMap = {
      FREIGHT_FORWARDER: 'FREIGHT_FORWARDER',
      CUSTOMS_BROKER: 'CUSTOMS_BROKER',
      TRANSPORTER: 'TRANSPORTER',
      WAREHOUSE_OPERATOR: 'WAREHOUSE_OPERATOR',
      SHIPPING_LINE: 'CARRIER_OPERATOR',
      AIRLINE_CARGO: 'CARRIER_OPERATOR',
      RAILWAY_OPERATOR: 'CARRIER_OPERATOR',
    }
    await addShipmentParticipant({
      shipmentId: rfq.shipmentId,
      organizationId: quotation.partnerOrgId,
      role: roleMap[partnerOrg?.orgType] || 'FREIGHT_FORWARDER',
      invitedBy: actorId,
      addedReason: `Awarded RFQ ${rfq.referenceId}`,
    })

    await Shipment.findByIdAndUpdate(rfq.shipmentId, {
      $set: {
        totalEstimatedCost: quotation.quotedPrice,
        price: quotation.quotedPrice,
      },
    })

    await ShipmentEvent.create({
      shipmentId: rfq.shipmentId,
      organizationId,
      type: 'QUOTATION_ACCEPTED',
      description: `Accepted quotation from ${partnerOrg?.name || 'Partner'} (${quotation.currency} ${quotation.quotedPrice})`,
      actorId,
      metadata: { rfqId: rfq._id, quotationId: quotation._id },
    })
  }

  await createNotification({
    userId: quotation.submittedByUserId,
    organizationId: quotation.partnerOrgId,
    shipmentId: rfq.shipmentId,
    type: 'QUOTATION_ACCEPTED',
    severity: 'SUCCESS',
    importance: 'HIGH',
    title: `Quotation Accepted: ${rfq.referenceId}`,
    message: `Your quotation of ${quotation.currency} ${quotation.quotedPrice} was accepted!`,
    actionUrl: rfq.shipmentId ? `/app/passport/${rfq.shipmentId}` : `/app/marketplace`,
  })

  await audit({
    actorId,
    organizationId,
    action: 'QUOTATION_ACCEPTED',
    entityType: 'PartnerQuotation',
    entityId: quotation._id,
    metadata: { rfqId, partnerOrgId: quotation.partnerOrgId, amount: quotation.quotedPrice },
  })

  return { rfq, quotation }
}

export async function counterOfferQuotation({ rfqId, quotationId, actorId, organizationId, proposedPrice, proposedTransitDays, notes }) {
  const quotation = await PartnerQuotation.findOne({ _id: quotationId, rfqId })
  if (!quotation) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 })

  quotation.status = 'COUNTER_OFFERED'
  quotation.counterOffer = {
    proposedPrice,
    proposedTransitDays,
    notes,
    proposedByUserId: actorId,
    proposedAt: new Date(),
  }
  await quotation.save()

  await createNotification({
    userId: quotation.submittedByUserId,
    organizationId: quotation.partnerOrgId,
    type: 'QUOTATION_COUNTER_OFFER',
    severity: 'INFO',
    importance: 'HIGH',
    title: 'Counter-offer Received',
    message: `Counter-offer proposed: ${quotation.currency} ${proposedPrice}. ${notes || ''}`,
  })

  await audit({
    actorId,
    organizationId,
    action: 'QUOTATION_COUNTER_OFFERED',
    entityType: 'PartnerQuotation',
    entityId: quotation._id,
    metadata: { proposedPrice, proposedTransitDays },
  })

  return quotation
}
