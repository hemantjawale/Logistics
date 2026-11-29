import * as marketplaceService from '../services/marketplaceService.js'
import { ensureUserOrganization } from '../services/ecosystemSeedService.js'
import { RFQ } from '../models/RFQ.js'
import { PartnerQuotation } from '../models/PartnerQuotation.js'

export async function discoverPartners(req, res) {
  const partners = await marketplaceService.discoverPartners(req.query)
  res.json({ partners })
}

export async function upsertMyPartnerProfile(req, res) {
  const orgId = req.activeOrganizationId || await ensureUserOrganization(req.user)
  if (!orgId) {
    return res.status(400).json({ error: { message: 'Active organization required' } })
  }
  const profile = await marketplaceService.upsertPartnerProfile({
    organizationId: orgId,
    actorId: req.user._id,
    data: req.body,
  })
  res.json({ profile })
}

export async function createRFQ(req, res) {
  const orgId = req.activeOrganizationId || await ensureUserOrganization(req.user)
  if (!orgId) {
    return res.status(400).json({ error: { message: 'Active organization required to create an RFQ' } })
  }
  const rfq = await marketplaceService.createRFQ({
    requesterOrgId: orgId,
    requesterUserId: req.user._id,
    data: req.body,
  })
  res.status(201).json({ rfq })
}

export async function listRFQs(req, res) {
  const rfqs = await marketplaceService.listRFQs({
    organizationId: req.activeOrganizationId,
    status: req.query.status,
  })
  res.json({ rfqs })
}

export async function getRFQ(req, res) {
  const rfq = await RFQ.findById(req.params.rfqId)
    .populate('requesterOrgId', 'name orgType verificationStatus')
    .populate('awardedPartnerOrgId', 'name orgType')
    .lean()
  if (!rfq) return res.status(404).json({ error: { message: 'RFQ not found' } })
  const quotations = await PartnerQuotation.find({ rfqId: rfq._id })
    .populate('partnerOrgId', 'name orgType verificationStatus performanceMetrics')
    .lean()
  res.json({ rfq, quotations })
}

export async function submitQuotation(req, res) {
  const orgId = req.activeOrganizationId || await ensureUserOrganization(req.user)
  if (!orgId) {
    return res.status(400).json({ error: { message: 'Active organization required to submit a quotation' } })
  }
  const quotation = await marketplaceService.submitQuotation({
    rfqId: req.params.rfqId,
    partnerOrgId: orgId,
    submittedByUserId: req.user._id,
    data: req.body,
  })
  res.status(201).json({ quotation })
}

export async function compareQuotations(req, res) {
  const ranked = await marketplaceService.compareQuotations({
    rfqId: req.params.rfqId,
    preference: req.query.preference || 'BALANCED',
  })
  res.json({ ranked })
}

export async function acceptQuotation(req, res) {
  const result = await marketplaceService.acceptQuotation({
    rfqId: req.params.rfqId,
    quotationId: req.params.quotationId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json(result)
}

export async function counterOfferQuotation(req, res) {
  const quotation = await marketplaceService.counterOfferQuotation({
    rfqId: req.params.rfqId,
    quotationId: req.params.quotationId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.json({ quotation })
}
