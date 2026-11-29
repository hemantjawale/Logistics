import * as orgService from '../services/organizationService.js'

export async function createOrganization(req, res) {
  const org = await orgService.createOrganization({
    ownerId: req.user._id,
    data: req.body,
  })
  res.status(201).json({ organization: org })
}

export async function getMyOrganizations(req, res) {
  const memberships = await orgService.listUserOrganizations(req.user._id)
  res.json({
    organizations: memberships,
    activeOrganizationId: req.activeOrganizationId || req.user.activeOrganizationId || null,
  })
}

export async function listOrganizations(req, res) {
  const { orgType, verificationStatus, search, page, limit } = req.query
  const result = await orgService.listAllOrganizations({ orgType, verificationStatus, search, page, limit })
  res.json(result)
}

export async function getOrganization(req, res) {
  const org = await orgService.getOrganizationById(req.params.orgId)
  res.json({ organization: org })
}

export async function updateOrganization(req, res) {
  const org = await orgService.updateOrganization({
    orgId: req.params.orgId,
    actorId: req.user._id,
    updates: req.body,
  })
  res.json({ organization: org })
}

export async function verifyOrganization(req, res) {
  const { status, notes } = req.body
  const org = await orgService.verifyOrganization({
    orgId: req.params.orgId,
    adminId: req.user._id,
    status,
    notes,
  })
  res.json({ organization: org })
}

export async function switchOrganization(req, res) {
  const organizationId = req.body.organizationId || req.params.orgId
  const result = await orgService.switchActiveOrganization({
    userId: req.user._id,
    organizationId,
  })
  res.json(result)
}

export async function inviteMember(req, res) {
  const membership = await orgService.inviteMember({
    organizationId: req.params.orgId,
    inviterId: req.user._id,
    ...req.body,
  })
  res.status(201).json({ membership })
}

export async function acceptInvitation(req, res) {
  const membership = await orgService.acceptInvitation({
    membershipId: req.params.membershipId,
    userId: req.user._id,
  })
  res.json({ membership })
}

export async function listMembers(req, res) {
  const members = await orgService.listOrganizationMembers(req.params.orgId)
  res.json({ members })
}

export async function updateMember(req, res) {
  const membership = await orgService.updateMemberRoleOrPermissions({
    organizationId: req.params.orgId,
    membershipId: req.params.membershipId,
    actorId: req.user._id,
    ...req.body,
  })
  res.json({ membership })
}

export async function getOrgDashboard(req, res) {
  const stats = await orgService.getOrganizationDashboardStats(req.params.orgId)
  res.json({ stats })
}
