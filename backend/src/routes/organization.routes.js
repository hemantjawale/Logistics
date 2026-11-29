import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireRole } from '../middleware/rbac.js'
import { requireOrgMember, requireOrgPermission } from '../middleware/orgAuth.js'
import * as orgCtrl from '../controllers/organizationController.js'

export const organizationRouter = Router()

organizationRouter.use(requireAuth)

// Public/user org discovery & creation
organizationRouter.get('/my', orgCtrl.getMyOrganizations)
organizationRouter.post('/', orgCtrl.createOrganization)
organizationRouter.post('/switch', orgCtrl.switchOrganization)
organizationRouter.post('/invitations/:membershipId/accept', orgCtrl.acceptInvitation)

// Directory & details
organizationRouter.get('/', orgCtrl.listOrganizations)
organizationRouter.get('/:orgId', orgCtrl.getOrganization)

// Org-scoped management
organizationRouter.patch(
  '/:orgId',
  requireOrgMember(),
  requireOrgPermission('canManageSettings'),
  orgCtrl.updateOrganization
)
organizationRouter.get('/:orgId/dashboard', requireOrgMember(), orgCtrl.getOrgDashboard)
organizationRouter.get('/:orgId/members', requireOrgMember(), orgCtrl.listMembers)
organizationRouter.post(
  '/:orgId/members/invite',
  requireOrgMember(),
  requireOrgPermission('canManageMembers'),
  orgCtrl.inviteMember
)
organizationRouter.patch(
  '/:orgId/members/:membershipId',
  requireOrgMember(),
  requireOrgPermission('canManageMembers'),
  orgCtrl.updateMember
)

// Platform Admin verification
organizationRouter.patch('/:orgId/verify', requireRole('ADMIN'), orgCtrl.verifyOrganization)
