import * as participantService from '../services/participantService.js'
import * as collaborationService from '../services/collaborationService.js'
import * as taskService from '../services/taskService.js'
import * as approvalService from '../services/approvalService.js'

// Participants
export async function listParticipants(req, res) {
  const participants = await participantService.listShipmentParticipants(req.params.shipmentId)
  res.json({ participants })
}

export async function addParticipant(req, res) {
  const participant = await participantService.addShipmentParticipant({
    shipmentId: req.params.shipmentId,
    invitedBy: req.user._id,
    ...req.body,
  })
  res.status(201).json({ participant })
}

export async function removeParticipant(req, res) {
  const participant = await participantService.removeShipmentParticipant({
    shipmentId: req.params.shipmentId,
    participantId: req.params.participantId,
    actorId: req.user._id,
  })
  res.json({ participant })
}

// Messages
export async function listMessages(req, res) {
  const { search, pinnedOnly, page, limit } = req.query
  const result = await collaborationService.listShipmentMessages(req.params.shipmentId, {
    search,
    pinnedOnly,
    page,
    limit,
  })
  res.json(result)
}

export async function sendMessage(req, res) {
  const message = await collaborationService.sendShipmentMessage({
    shipmentId: req.params.shipmentId,
    senderUserId: req.user._id,
    senderOrgId: req.activeOrganizationId,
    ...req.body,
  })
  res.status(201).json({ message })
}

export async function togglePinMessage(req, res) {
  const message = await collaborationService.togglePinMessage({
    shipmentId: req.params.shipmentId,
    messageId: req.params.messageId,
    userId: req.user._id,
  })
  res.json({ message })
}

export async function markMessagesRead(req, res) {
  const result = await collaborationService.markMessagesRead({
    shipmentId: req.params.shipmentId,
    userId: req.user._id,
  })
  res.json(result)
}

export async function getActivityFeed(req, res) {
  const events = await collaborationService.getShipmentActivityFeed(req.params.shipmentId, req.query)
  res.json({ events })
}

// Tasks
export async function listTasks(req, res) {
  const tasks = await taskService.listShipmentTasks(req.params.shipmentId, req.query)
  res.json({ tasks })
}

export async function createTask(req, res) {
  const task = await taskService.createShipmentTask({
    shipmentId: req.params.shipmentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    data: req.body,
  })
  res.status(201).json({ task })
}

export async function updateTaskStatus(req, res) {
  const task = await taskService.updateShipmentTaskStatus({
    shipmentId: req.params.shipmentId,
    taskId: req.params.taskId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    status: req.body.status,
    comment: req.body.comment,
  })
  res.json({ task })
}

export async function updateTaskDependencies(req, res) {
  const task = await taskService.updateTaskDependencies({
    shipmentId: req.params.shipmentId,
    taskId: req.params.taskId,
    dependsOnTaskIds: req.body.dependsOnTaskIds || [],
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json({ task })
}

// Approvals
export async function listApprovals(req, res) {
  const approvals = await approvalService.listShipmentApprovals(req.params.shipmentId, req.query)
  res.json({ approvals })
}

export async function requestApproval(req, res) {
  const approval = await approvalService.requestApproval({
    shipmentId: req.params.shipmentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    data: req.body,
  })
  res.status(201).json({ approval })
}

export async function decideApproval(req, res) {
  const approval = await approvalService.decideApproval({
    shipmentId: req.params.shipmentId,
    approvalId: req.params.approvalId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    decision: req.body.decision,
    comment: req.body.comment,
    rejectionReason: req.body.rejectionReason,
  })
  res.json({ approval })
}
