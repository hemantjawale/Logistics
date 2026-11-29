import crypto from 'crypto'
import mongoose from 'mongoose'
import { Organization, ORG_TYPES } from '../models/Organization.js'
import { OrganizationMembership, ORG_ROLES } from '../models/OrganizationMembership.js'
import { User } from '../models/User.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'

const ORG_TYPE_TO_DEFAULT_ROLE = {
  EXPORTER: 'EXPORTER',
  IMPORTER: 'IMPORTER',
  FREIGHT_FORWARDER: 'FREIGHT_FORWARDER',
  CUSTOMS_BROKER: 'CUSTOMS_BROKER',
  TRANSPORTER: 'TRANSPORTER',
  WAREHOUSE_OPERATOR: 'WAREHOUSE_OPERATOR',
  SHIPPING_LINE: 'CARRIER_OPERATOR',
  AIRLINE_CARGO: 'CARRIER_OPERATOR',
  RAILWAY_OPERATOR: 'CARRIER_OPERATOR',
  TERMINAL_OPERATOR: 'CARRIER_OPERATOR',
  LOGISTICS_SERVICE_PROVIDER: 'OPERATIONS_MANAGER',
}

function getDefaultPermissionsForRole(orgRole) {
  if (orgRole === 'ORG_ADMIN' || orgRole === 'PLATFORM_ADMIN') {
    return {
      canManageMembers: true,
      canManageSettings: true,
      canCreateShipments: true,
      canAssignDrivers: true,
      canManageFleet: true,
      canViewFinancials: true,
      canApproveDocuments: true,
      canManageHandovers: true,
      canViewAnalytics: true,
      canManageIntegrations: true,
    }
  }
  if (orgRole === 'FINANCE_MANAGER') {
    return {
      canManageMembers: false,
      canManageSettings: false,
      canCreateShipments: false,
      canAssignDrivers: false,
      canManageFleet: false,
      canViewFinancials: true,
      canApproveDocuments: true,
      canManageHandovers: false,
      canViewAnalytics: true,
      canManageIntegrations: false,
    }
  }
  if (orgRole === 'FLEET_MANAGER' || orgRole === 'TRANSPORTER') {
    return {
      canManageMembers: false,
      canManageSettings: false,
      canCreateShipments: true,
      canAssignDrivers: true,
      canManageFleet: true,
      canViewFinancials: false,
      canApproveDocuments: false,
      canManageHandovers: true,
      canViewAnalytics: true,
      canManageIntegrations: false,
    }
  }
  if (orgRole === 'CUSTOMS_BROKER') {
    return {
      canManageMembers: false,
      canManageSettings: false,
      canCreateShipments: false,
      canAssignDrivers: false,
      canManageFleet: false,
      canViewFinancials: false,
      canApproveDocuments: true,
      canManageHandovers: false,
      canViewAnalytics: false,
      canManageIntegrations: false,
    }
  }
  return {
    canManageMembers: false,
    canManageSettings: false,
    canCreateShipments: true,
    canAssignDrivers: false,
    canManageFleet: false,
    canViewFinancials: false,
    canApproveDocuments: false,
    canManageHandovers: true,
    canViewAnalytics: false,
    canManageIntegrations: false,
  }
}

export async function createOrganization({ ownerId, data }) {
  if (!data?.name || !data?.orgType) {
    throw Object.assign(new Error('Organization name and orgType are required'), { statusCode: 400 })
  }
  if (!ORG_TYPES.includes(data.orgType)) {
    throw Object.assign(new Error(`Invalid orgType. Must be one of: ${ORG_TYPES.join(', ')}`), { statusCode: 400 })
  }

  const baseSlug = data.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const uniqueSuffix = crypto.randomBytes(3).toString('hex')
  const slug = data.slug || `${baseSlug}-${uniqueSuffix}`

  const org = await Organization.create({
    ...data,
    slug,
    ownerId,
    verificationStatus: 'PENDING',
    memberCount: 1,
  })

  await OrganizationMembership.create({
    userId: ownerId,
    organizationId: org._id,
    orgRole: 'ORG_ADMIN',
    status: 'ACTIVE',
    joinedAt: new Date(),
    permissions: getDefaultPermissionsForRole('ORG_ADMIN'),
    designation: 'Organization Owner',
  })

  await User.findByIdAndUpdate(ownerId, {
    activeOrganizationId: org._id,
    $set: { defaultOrganizationId: org._id },
  })

  await audit({
    actorId: ownerId,
    organizationId: org._id,
    action: 'ORGANIZATION_CREATED',
    entityType: 'Organization',
    entityId: org._id,
    metadata: { name: org.name, orgType: org.orgType },
  })

  return org
}

export async function listUserOrganizations(userId) {
  const memberships = await OrganizationMembership.find({
    userId,
    status: { $in: ['ACTIVE', 'INVITED'] },
  })
    .populate('organizationId')
    .sort({ createdAt: -1 })
    .lean()

  return memberships
    .filter((m) => m.organizationId && m.organizationId.isActive !== false)
    .map((m) => ({
      membershipId: m._id,
      orgRole: m.orgRole,
      status: m.status,
      permissions: m.permissions,
      department: m.department,
      designation: m.designation,
      joinedAt: m.joinedAt,
      organization: m.organizationId,
    }))
}

export async function listAllOrganizations({ orgType, verificationStatus, search, page = 1, limit = 25 } = {}) {
  const query = { isActive: true }
  if (orgType) query.orgType = orgType
  if (verificationStatus) query.verificationStatus = verificationStatus
  if (search) {
    query.$or = [
      { name: { $regex: search, $options: 'i' } },
      { serviceRegions: { $regex: search, $options: 'i' } },
      { gstNumber: { $regex: search, $options: 'i' } },
    ]
  }

  const skip = (Math.max(1, Number(page)) - 1) * Number(limit)
  const [organizations, total] = await Promise.all([
    Organization.find(query).sort({ createdAt: -1 }).skip(skip).limit(Number(limit)).lean(),
    Organization.countDocuments(query),
  ])

  return { organizations, total, page: Number(page), limit: Number(limit) }
}

export async function getOrganizationById(orgId) {
  if (!mongoose.isValidObjectId(orgId)) {
    throw Object.assign(new Error('Invalid organization ID'), { statusCode: 400 })
  }
  const org = await Organization.findById(orgId).populate('ownerId', 'name email phone').lean()
  if (!org || org.isActive === false) {
    throw Object.assign(new Error('Organization not found'), { statusCode: 404 })
  }
  return org
}

export async function updateOrganization({ orgId, actorId, updates }) {
  const allowedFields = [
    'name', 'logo', 'description', 'businessRegistration', 'gstNumber', 'iecCode',
    'contactEmail', 'contactPhone', 'website', 'registeredAddress', 'operationalLocations',
    'serviceRegions', 'supportedTransportModes', 'cargoSpecializations', 'availableCapacity', 'settings',
  ]
  const payload = {}
  for (const key of allowedFields) {
    if (updates[key] !== undefined) payload[key] = updates[key]
  }

  const org = await Organization.findByIdAndUpdate(orgId, { $set: payload }, { new: true, runValidators: true }).lean()
  if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 })

  await audit({
    actorId,
    organizationId: orgId,
    action: 'ORGANIZATION_UPDATED',
    entityType: 'Organization',
    entityId: orgId,
    metadata: { updatedFields: Object.keys(payload) },
  })

  return org
}

export async function verifyOrganization({ orgId, adminId, status, notes }) {
  if (!['VERIFIED', 'REJECTED', 'SUSPENDED'].includes(status)) {
    throw Object.assign(new Error('Invalid verification status'), { statusCode: 400 })
  }
  const org = await Organization.findByIdAndUpdate(
    orgId,
    {
      $set: {
        verificationStatus: status,
        verifiedAt: status === 'VERIFIED' ? new Date() : undefined,
        verifiedBy: adminId,
        verificationNotes: notes,
      },
    },
    { new: true }
  ).lean()

  if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 })

  await audit({
    actorId: adminId,
    organizationId: orgId,
    action: `ORGANIZATION_${status}`,
    entityType: 'Organization',
    entityId: orgId,
    metadata: { status, notes },
  })

  if (org.ownerId) {
    await createNotification({
      userId: org.ownerId,
      organizationId: orgId,
      type: 'ORGANIZATION_VERIFICATION',
      severity: status === 'VERIFIED' ? 'SUCCESS' : 'WARNING',
      title: `Organization ${status}`,
      message: `Your organization "${org.name}" verification status is now ${status}.${notes ? ` Note: ${notes}` : ''}`,
    })
  }

  return org
}

export async function switchActiveOrganization({ userId, organizationId }) {
  if (!mongoose.isValidObjectId(organizationId)) {
    throw Object.assign(new Error('Invalid organization ID'), { statusCode: 400 })
  }
  const membership = await OrganizationMembership.findOne({
    userId,
    organizationId,
    status: 'ACTIVE',
  })
    .populate('organizationId')
    .lean()

  if (!membership || !membership.organizationId || membership.organizationId.isActive === false) {
    throw Object.assign(new Error('You are not an active member of this organization'), { statusCode: 403 })
  }

  await User.findByIdAndUpdate(userId, { activeOrganizationId: organizationId })

  await audit({
    actorId: userId,
    organizationId,
    action: 'ORGANIZATION_SWITCHED',
    entityType: 'Organization',
    entityId: organizationId,
  })

  return {
    activeOrganizationId: String(organizationId),
    organization: membership.organizationId,
    membership,
  }
}

export async function inviteMember({ organizationId, inviterId, email, userId, orgRole, department, designation }) {
  const org = await Organization.findById(organizationId).lean()
  if (!org) throw Object.assign(new Error('Organization not found'), { statusCode: 404 })

  const targetRole = orgRole || ORG_TYPE_TO_DEFAULT_ROLE[org.orgType] || 'ORG_MEMBER'
  if (!ORG_ROLES.includes(targetRole)) {
    throw Object.assign(new Error('Invalid organization role'), { statusCode: 400 })
  }

  let targetUser = null
  if (userId) {
    targetUser = await User.findById(userId).lean()
  } else if (email) {
    targetUser = await User.findOne({ email: email.trim().toLowerCase() }).lean()
  }

  if (!targetUser) {
    throw Object.assign(new Error('Target user not found. Ask them to register first.'), { statusCode: 404 })
  }

  const existing = await OrganizationMembership.findOne({
    userId: targetUser._id,
    organizationId,
  })

  if (existing && existing.status === 'ACTIVE') {
    throw Object.assign(new Error('User is already an active member of this organization'), { statusCode: 409 })
  }

  const invitationToken = crypto.randomBytes(16).toString('hex')
  const invitationExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

  let membership
  if (existing) {
    existing.orgRole = targetRole
    existing.status = 'INVITED'
    existing.invitedBy = inviterId
    existing.invitedAt = new Date()
    existing.invitationToken = invitationToken
    existing.invitationExpiresAt = invitationExpiresAt
    existing.permissions = getDefaultPermissionsForRole(targetRole)
    existing.department = department
    existing.designation = designation
    membership = await existing.save()
  } else {
    membership = await OrganizationMembership.create({
      userId: targetUser._id,
      organizationId,
      orgRole: targetRole,
      status: 'INVITED',
      invitedBy: inviterId,
      invitedAt: new Date(),
      invitationToken,
      invitationExpiresAt,
      permissions: getDefaultPermissionsForRole(targetRole),
      department,
      designation,
    })
  }

  await createNotification({
    userId: targetUser._id,
    organizationId,
    type: 'ORG_INVITATION',
    severity: 'INFO',
    importance: 'HIGH',
    title: `Invitation to ${org.name}`,
    message: `You have been invited to join "${org.name}" as ${targetRole}.`,
    metadata: { organizationId, membershipId: membership._id, invitationToken },
  })

  await audit({
    actorId: inviterId,
    organizationId,
    action: 'ORG_MEMBER_INVITED',
    entityType: 'OrganizationMembership',
    entityId: membership._id,
    metadata: { targetUserId: targetUser._id, orgRole: targetRole },
  })

  return membership
}

export async function acceptInvitation({ membershipId, userId }) {
  const membership = await OrganizationMembership.findOne({
    _id: membershipId,
    userId,
    status: 'INVITED',
  })

  if (!membership) {
    throw Object.assign(new Error('Invitation not found or already processed'), { statusCode: 404 })
  }

  membership.status = 'ACTIVE'
  membership.joinedAt = new Date()
  membership.invitationToken = undefined
  await membership.save()

  const activeCount = await OrganizationMembership.countDocuments({
    organizationId: membership.organizationId,
    status: 'ACTIVE',
  })
  await Organization.findByIdAndUpdate(membership.organizationId, { memberCount: activeCount })

  const user = await User.findById(userId).select('activeOrganizationId').lean()
  if (!user?.activeOrganizationId) {
    await User.findByIdAndUpdate(userId, { activeOrganizationId: membership.organizationId })
  }

  await audit({
    actorId: userId,
    organizationId: membership.organizationId,
    action: 'ORG_INVITATION_ACCEPTED',
    entityType: 'OrganizationMembership',
    entityId: membership._id,
  })

  return membership
}

export async function listOrganizationMembers(organizationId) {
  return OrganizationMembership.find({
    organizationId,
    status: { $ne: 'REMOVED' },
  })
    .populate('userId', 'name email phone role driverApprovalStatus performanceRating')
    .sort({ createdAt: -1 })
    .lean()
}

export async function updateMemberRoleOrPermissions({ organizationId, membershipId, actorId, orgRole, permissions, status }) {
  const membership = await OrganizationMembership.findOne({ _id: membershipId, organizationId })
  if (!membership) throw Object.assign(new Error('Membership not found'), { statusCode: 404 })

  if (orgRole) {
    if (!ORG_ROLES.includes(orgRole)) throw Object.assign(new Error('Invalid orgRole'), { statusCode: 400 })
    membership.orgRole = orgRole
    if (!permissions) {
      membership.permissions = getDefaultPermissionsForRole(orgRole)
    }
  }
  if (permissions) {
    membership.permissions = { ...membership.permissions, ...permissions }
  }
  if (status && ['ACTIVE', 'SUSPENDED', 'REMOVED'].includes(status)) {
    membership.status = status
    if (status === 'REMOVED') {
      membership.removedAt = new Date()
      membership.removedBy = actorId
    }
  }

  await membership.save()

  const activeCount = await OrganizationMembership.countDocuments({ organizationId, status: 'ACTIVE' })
  await Organization.findByIdAndUpdate(organizationId, { memberCount: activeCount })

  await audit({
    actorId,
    organizationId,
    action: 'ORG_MEMBER_UPDATED',
    entityType: 'OrganizationMembership',
    entityId: membership._id,
    metadata: { orgRole, status },
  })

  return membership
}

export async function getOrganizationDashboardStats(organizationId) {
  const [
    participations,
    ownedShipmentsCount,
    openTasksCount,
    pendingHandoversCount,
    membersCount,
  ] = await Promise.all([
    ShipmentParticipant.find({ organizationId, status: 'ACTIVE' }).select('shipmentId isCurrentResponsible').lean(),
    Shipment.countDocuments({ organizationId }),
    ShipmentTask.countDocuments({ assignedToOrgId: organizationId, status: { $in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'OVERDUE'] } }),
    ShipmentHandover.countDocuments({
      $or: [{ sendingOrgId: organizationId }, { receivingOrgId: organizationId }],
      status: { $in: ['SCHEDULED', 'AWAITING_SENDER_CONFIRMATION', 'AWAITING_RECEIVER_CONFIRMATION', 'UNDER_INSPECTION'] },
    }),
    OrganizationMembership.countDocuments({ organizationId, status: 'ACTIVE' }),
  ])

  const shipmentIds = [...new Set(participations.map((p) => String(p.shipmentId)))]
  const activeShipmentsCount = await Shipment.countDocuments({
    $or: [{ _id: { $in: shipmentIds } }, { organizationId }],
    status: { $nin: ['DELIVERED', 'CLOSED', 'CANCELLED'] },
  })

  const currentlyResponsibleCount = participations.filter((p) => p.isCurrentResponsible).length

  return {
    ownedShipmentsCount,
    participatingShipmentsCount: shipmentIds.length,
    activeShipmentsCount,
    currentlyResponsibleCount,
    openTasksCount,
    pendingHandoversCount,
    membersCount,
  }
}
