import * as passportService from '../services/passportService.js'

export async function getShipmentPassport(req, res) {
  const passport = await passportService.getDigitalShipmentPassport({
    shipmentId: req.params.shipmentId,
    user: req.user,
    participant: req.shipmentParticipant,
    activeOrganizationId: req.activeOrganizationId,
  })
  res.json({ passport })
}

export async function verifyPublicPassport(req, res) {
  const verification = await passportService.getPublicPassportVerification(req.params.referenceId)
  res.json({ verification })
}
