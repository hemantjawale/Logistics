import * as handoverService from '../services/handoverService.js'

export async function resolveDispute(req, res) {
  const handover = await handoverService.resolveHandoverDispute({
    shipmentId: req.params.shipmentId, handoverId: req.params.handoverId,
    actorId: req.user._id, organizationId: req.activeOrganizationId,
    resolution: req.body.resolution,
  })
  res.json({ handover })
}

export async function listShipmentHandovers(req, res) {
  const handovers = await handoverService.listHandoversForShipment(req.params.shipmentId)
  res.json({ handovers })
}

export async function listMyOrgHandovers(req, res) {
  const orgId = req.activeOrganizationId || req.params.orgId
  if (!orgId) {
    return res.status(400).json({ error: { message: 'Active organization required' } })
  }
  const handovers = await handoverService.listHandoversForOrganization(orgId)
  res.json({ handovers })
}

export async function scheduleHandover(req, res) {
  const handover = await handoverService.scheduleHandover({
    shipmentId: req.params.shipmentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    data: req.body,
  })
  res.status(201).json({ handover })
}

export async function confirmSender(req, res) {
  const handover = await handoverService.confirmHandoverSender({
    ...req.body,
    shipmentId: req.params.shipmentId,
    handoverId: req.params.handoverId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json({ handover })
}

export async function confirmReceiver(req, res) {
  const handover = await handoverService.confirmHandoverReceiver({
    ...req.body,
    shipmentId: req.params.shipmentId,
    handoverId: req.params.handoverId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json({ handover })
}

export async function rejectOrDispute(req, res) {
  const handover = await handoverService.rejectOrDisputeHandover({
    shipmentId: req.params.shipmentId,
    handoverId: req.params.handoverId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    action: req.body.action || 'REJECTED',
    reason: req.body.reason,
    exceptionType: req.body.exceptionType,
  })
  res.json({ handover })
}
