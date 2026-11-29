import * as transportLegService from '../services/transportLegService.js'

export async function listLegs(req, res) {
  const legs = await transportLegService.listLegsForShipment(req.params.shipmentId)
  res.json({ legs })
}

export async function createLeg(req, res) {
  const leg = await transportLegService.createTransportLeg({
    shipmentId: req.params.shipmentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    data: req.body,
  })
  res.status(201).json({ leg })
}

export async function updateLeg(req, res) {
  const leg = await transportLegService.updateTransportLeg({
    shipmentId: req.params.shipmentId,
    legId: req.params.legId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    updates: req.body,
  })
  res.json({ leg })
}

export async function assignLeg(req, res) {
  const leg = await transportLegService.assignTransportLeg({
    shipmentId: req.params.shipmentId,
    legId: req.params.legId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.json({ leg })
}

export async function updateLegStatus(req, res) {
  const leg = await transportLegService.updateTransportLegStatus({
    shipmentId: req.params.shipmentId,
    legId: req.params.legId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.json({ leg })
}

export async function deleteLeg(req, res) {
  const result = await transportLegService.deleteTransportLeg({
    shipmentId: req.params.shipmentId,
    legId: req.params.legId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json(result)
}

export async function reorderLegs(req, res) {
  const legs = await transportLegService.reorderTransportLegs({
    shipmentId: req.params.shipmentId,
    orderedLegIds: req.body.orderedLegIds || [],
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json({ legs })
}
