import mongoose from 'mongoose'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { Organization } from '../models/Organization.js'

/**
 * Ensures the authenticated user is an active member of the target organization
 * (from req.params.orgId, req.params.organizationId, req.headers['x-organization-id'], or req.activeOrganizationId).
 */
export function requireOrgMember(options = {}) {
  const { allowPlatformAdmin = true } = options

  return async function orgMemberGuard(req, res, next) {
    if (!req.user) {
      return res.status(401).json({ error: { message: 'Unauthorized' } })
    }

    if (allowPlatformAdmin && req.user.role === 'ADMIN') {
      const paramOrgId = req.params.orgId || req.params.organizationId || req.activeOrganizationId
      if (paramOrgId && mongoose.isValidObjectId(paramOrgId)) {
        const org = await Organization.findById(paramOrgId).lean()
        if (org) {
          req.targetOrganization = org
          req.activeOrganizationId = String(org._id)
        }
      }
      return next()
    }

    const targetOrgId =
      req.params.orgId ||
      req.params.organizationId ||
      req.headers['x-organization-id'] ||
      req.activeOrganizationId

    if (!targetOrgId || !mongoose.isValidObjectId(targetOrgId)) {
      return res.status(400).json({ error: { message: 'Valid organization context is required' } })
    }

    const membership = await OrganizationMembership.findOne({
      userId: req.user._id,
      organizationId: targetOrgId,
      status: 'ACTIVE',
    })
      .populate('organizationId')
      .lean()

    if (!membership || !membership.organizationId || membership.organizationId.isActive === false) {
      return res.status(403).json({ error: { message: 'Forbidden: Not an active member of this organization' } })
    }

    req.orgMembership = membership
    req.targetOrganization = membership.organizationId
    req.activeOrganizationId = String(membership.organizationId._id)
    next()
  }
}

/**
 * Requires the user to hold one of the specified organization roles (or ADMIN).
 */
export function requireOrgRole(...roles) {
  const allowed = roles.flat()
  return function orgRoleGuard(req, res, next) {
    if (req.user?.role === 'ADMIN') return next()
    const orgRole = req.orgMembership?.orgRole
    if (!orgRole || (!allowed.includes(orgRole) && orgRole !== 'PLATFORM_ADMIN')) {
      return res.status(403).json({ error: { message: 'Forbidden: Insufficient organization role' } })
    }
    next()
  }
}

/**
 * Requires a specific fine-grained permission flag on OrganizationMembership (ORG_ADMIN and ADMIN always pass).
 */
export function requireOrgPermission(permissionKey) {
  return function orgPermGuard(req, res, next) {
    if (req.user?.role === 'ADMIN') return next()
    const membership = req.orgMembership
    if (!membership) {
      return res.status(403).json({ error: { message: 'Forbidden: Organization membership required' } })
    }
    if (membership.orgRole === 'ORG_ADMIN' || membership.orgRole === 'PLATFORM_ADMIN') {
      return next()
    }
    if (!membership.permissions?.[permissionKey]) {
      return res.status(403).json({ error: { message: `Forbidden: Missing permission ${permissionKey}` } })
    }
    next()
  }
}
