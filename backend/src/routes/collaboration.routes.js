import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireShipmentAccess } from '../middleware/shipmentAuth.js'
import * as collabCtrl from '../controllers/collaborationController.js'
import * as docCollabCtrl from '../controllers/documentCollabController.js'

export const collaborationRouter = Router()

collaborationRouter.use(requireAuth)

// Participants
collaborationRouter.get('/:shipmentId/participants', requireShipmentAccess(), collabCtrl.listParticipants)
collaborationRouter.post('/:shipmentId/participants', requireShipmentAccess(), collabCtrl.addParticipant)
collaborationRouter.delete('/:shipmentId/participants/:participantId', requireShipmentAccess(), collabCtrl.removeParticipant)

// Messages
collaborationRouter.get('/:shipmentId/messages', requireShipmentAccess(), collabCtrl.listMessages)
collaborationRouter.post(
  '/:shipmentId/messages',
  requireShipmentAccess({ permission: 'canSendMessages' }),
  collabCtrl.sendMessage
)
collaborationRouter.patch('/:shipmentId/messages/:messageId/pin', requireShipmentAccess(), collabCtrl.togglePinMessage)
collaborationRouter.post('/:shipmentId/messages/read', requireShipmentAccess(), collabCtrl.markMessagesRead)

// Activity Feed
collaborationRouter.get('/:shipmentId/activity', requireShipmentAccess(), collabCtrl.getActivityFeed)

// Tasks
collaborationRouter.get('/:shipmentId/tasks', requireShipmentAccess(), collabCtrl.listTasks)
collaborationRouter.post(
  '/:shipmentId/tasks',
  requireShipmentAccess({ permission: 'canCreateTasks' }),
  collabCtrl.createTask
)
collaborationRouter.patch('/:shipmentId/tasks/:taskId/status', requireShipmentAccess(), collabCtrl.updateTaskStatus)
collaborationRouter.patch('/:shipmentId/tasks/:taskId/dependencies', requireShipmentAccess(), collabCtrl.updateTaskDependencies)

// Approvals
collaborationRouter.get('/:shipmentId/approvals', requireShipmentAccess(), collabCtrl.listApprovals)
collaborationRouter.post('/:shipmentId/approvals', requireShipmentAccess(), collabCtrl.requestApproval)
collaborationRouter.patch('/:shipmentId/approvals/:approvalId/decide', requireShipmentAccess(), collabCtrl.decideApproval)

// Collaborative Documents
collaborationRouter.get('/:shipmentId/documents', requireShipmentAccess(), docCollabCtrl.listDocuments)
collaborationRouter.post(
  '/:shipmentId/documents',
  requireShipmentAccess({ permission: 'canUploadDocuments' }),
  docCollabCtrl.uploadShipmentDocument
)
collaborationRouter.post(
  '/:shipmentId/documents/:documentId/versions',
  requireShipmentAccess({ permission: 'canUploadDocuments' }),
  docCollabCtrl.uploadNewVersion
)
collaborationRouter.get('/:shipmentId/documents/:documentId/versions', requireShipmentAccess(), docCollabCtrl.getVersions)
collaborationRouter.patch(
  '/:shipmentId/documents/:documentId/review',
  requireShipmentAccess({ permission: 'canApproveDocuments' }),
  docCollabCtrl.reviewDocument
)
collaborationRouter.post('/:shipmentId/documents/:documentId/comments', requireShipmentAccess(), docCollabCtrl.addComment)
