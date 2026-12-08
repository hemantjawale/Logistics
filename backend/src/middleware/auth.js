import { verifyToken } from '../utils/jwt.js'
import { User } from '../models/User.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import mongoose from 'mongoose'

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null

  if (!token) {
    return res.status(401).json({ error: { message: 'Missing auth token' } })
  }

  try {
    const decoded = verifyToken(token)
    const user = await User.findById(decoded.sub).lean()

    if (!user) {
      return res.status(401).json({ error: { message: 'User not found' } })
    }

    req.user = user

    // Resolve active organization context from header or user profile
    const headerOrgId = req.headers['x-organization-id']
    if (headerOrgId && (typeof headerOrgId !== 'string' || !mongoose.isValidObjectId(headerOrgId))) {
      return res.status(400).json({ error: { message: 'Invalid organization context' } })
    }
    const candidateOrgId =
      headerOrgId && mongoose.isValidObjectId(headerOrgId)
        ? headerOrgId
        : user.activeOrganizationId

    if (candidateOrgId) {
      const membership = await OrganizationMembership.findOne({
        userId: user._id,
        organizationId: candidateOrgId,
        status: 'ACTIVE',
      })
        .populate('organizationId', 'name orgType verificationStatus isActive logo')
        .lean()

      if (membership && membership.organizationId?.isActive !== false) {
        req.activeOrganizationId = String(membership.organizationId._id)
        req.activeOrganization = membership.organizationId
        req.orgMembership = membership
      } else if (headerOrgId) {
        return res.status(403).json({ error: { message: 'Active membership required in the selected organization' } })
      }
    }

    next()
  } catch {
    return res.status(401).json({ error: { message: 'Invalid token' } })
  }
}
