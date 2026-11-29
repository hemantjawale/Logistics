import mongoose from 'mongoose'
import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'

/**
 * Enforces shipment-level authorization.
 * Grants access if:
 * 1. User is Platform ADMIN
 * 2. User is legacy MANAGER (for backward compatibility with non-org-scoped shipments)
 * 3. User is customerId, assignedDriverId, or createdBy on the shipment
 * 4. User or their activeOrganizationId is an ACTIVE ShipmentParticipant
 *
 * Optionally checks a participant permission flag (e.g., 'canViewFinancials', 'canManageLegs').
 */
export function requireShipmentAccess(options = {}) {
  const { permission = null, allowedParticipantRoles = null } = options

  return async function shipmentAccessGuard(req, res, next) {
    try {
      if (!req.user) {
        return res.status(401).json({ error: { message: 'Unauthorized' } })
      }

      const shipmentId = req.params.shipmentId || req.params.id
      if (!shipmentId || !mongoose.isValidObjectId(shipmentId)) {
        return res.status(400).json({ error: { message: 'Invalid shipment ID' } })
      }

      const shipment = await Shipment.findById(shipmentId).lean()
      if (!shipment) {
        return res.status(404).json({ error: { message: 'Shipment not found' } })
      }

      req.shipment = shipment

      // Platform ADMIN always has access
      if (req.user.role === 'ADMIN') {
        req.shipmentAccess = { via: 'PLATFORM_ADMIN', isOwner: true }
        return next()
      }

      const userId = String(req.user._id)
      const orgId = req.activeOrganizationId ? String(req.activeOrganizationId) : null

      // Direct user links on shipment
      const isDirectCustomer = shipment.customerId && String(shipment.customerId) === userId
      const isAssignedDriver = shipment.assignedDriverId && String(shipment.assignedDriverId) === userId
      const isCreator = shipment.createdBy && String(shipment.createdBy) === userId

      // Check active ShipmentParticipant record
      const participantQuery = {
        shipmentId: shipment._id,
        status: 'ACTIVE',
        $or: [{ userId: req.user._id }],
      }
      if (orgId) {
        participantQuery.$or.push({ organizationId: orgId })
      }

      const participant = await ShipmentParticipant.findOne(participantQuery).lean()

      if (participant) {
        if (allowedParticipantRoles && !allowedParticipantRoles.includes(participant.role)) {
          return res.status(403).json({ error: { message: 'Forbidden: Role not permitted for this action' } })
        }
        if (permission && !participant.permissions?.[permission] && req.orgMembership?.orgRole !== 'ORG_ADMIN') {
          return res.status(403).json({ error: { message: `Forbidden: Missing shipment permission ${permission}` } })
        }
        req.shipmentParticipant = participant
        req.shipmentAccess = { via: 'PARTICIPANT', role: participant.role, orgId }
        return next()
      }

      // Check org ownership on shipment
      if (orgId && shipment.organizationId && String(shipment.organizationId) === orgId) {
        req.shipmentAccess = { via: 'OWNER_ORG', orgId }
        return next()
      }

      // Direct legacy user access (customer / assigned driver / creator)
      if (isDirectCustomer || isAssignedDriver || isCreator) {
        req.shipmentAccess = { via: 'DIRECT_USER', isDirectCustomer, isAssignedDriver, isCreator }
        return next()
      }

      // Backward compatibility: legacy MANAGER on shipments without organizationId
      if (req.user.role === 'MANAGER' && !shipment.organizationId) {
        req.shipmentAccess = { via: 'LEGACY_MANAGER' }
        return next()
      }

      return res.status(403).json({ error: { message: 'Forbidden: You do not have access to this shipment' } })
    } catch (err) {
      next(err)
    }
  }
}
