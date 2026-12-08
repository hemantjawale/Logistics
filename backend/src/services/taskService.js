import { ShipmentTask, TASK_STATUS } from '../models/ShipmentTask.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { audit } from './auditService.js'
import { createNotification } from './notificationService.js'
import { getIO } from '../sockets/io.js'
import { z } from 'zod'
import mongoose from 'mongoose'

async function validateDependencies(shipmentId, ids = [], session = null) {
  const parsed = z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(100).parse(ids)
  const unique = [...new Set(parsed)]
  if (await ShipmentTask.countDocuments({ shipmentId, _id: { $in: unique } }).session(session) !== unique.length) {
    throw Object.assign(new Error('Dependencies must be existing tasks on this shipment'), { statusCode: 400 })
  }
  return unique
}

/**
 * Checks whether adding `dependsOnTaskIds` to `taskId` creates a cycle in the task dependency graph.
 */
async function wouldCreateCycle(shipmentId, taskId, newDependsOnIds, session = null) {
  if (!newDependsOnIds || newDependsOnIds.length === 0) return false
  const targetStr = String(taskId)
  if (newDependsOnIds.map(String).includes(targetStr)) return true

  const allTasks = await ShipmentTask.find({ shipmentId }).select('_id dependsOnTaskIds').session(session).lean()
  const adj = new Map()
  for (const t of allTasks) {
    adj.set(String(t._id), (t.dependsOnTaskIds || []).map(String))
  }
  adj.set(targetStr, newDependsOnIds.map(String))

  // DFS from each dependency to see if we can reach targetStr
  const visited = new Set()
  const stack = [...newDependsOnIds.map(String)]
  while (stack.length > 0) {
    const curr = stack.pop()
    if (curr === targetStr) return true
    if (visited.has(curr)) continue
    visited.add(curr)
    const nexts = adj.get(curr) || []
    for (const n of nexts) {
      if (!visited.has(n)) stack.push(n)
    }
  }
  return false
}

export async function listShipmentTasks(shipmentId, { status, assignedToOrgId, category } = {}) {
  const query = { shipmentId }
  if (status) query.status = status
  if (assignedToOrgId) query.assignedToOrgId = assignedToOrgId
  if (category) query.category = category

  // Mark overdue tasks deterministically
  await ShipmentTask.updateMany(
    {
      shipmentId,
      deadline: { $lt: new Date() },
      status: { $in: ['PENDING', 'ASSIGNED', 'IN_PROGRESS'] },
    },
    { $set: { status: 'OVERDUE' } }
  )

  return ShipmentTask.find(query)
    .populate('assignedToUserId', 'name email role')
    .populate('assignedToOrgId', 'name orgType')
    .populate('createdByUserId', 'name email')
    .populate('dependsOnTaskIds', 'title status')
    .sort({ deadline: 1, createdAt: -1 })
    .lean()
}

export async function createShipmentTask({ shipmentId, actorId, organizationId, data }) {
  const shipment = await Shipment.findById(shipmentId)
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })
  if (!data?.title) throw Object.assign(new Error('Task title is required'), { statusCode: 400 })

  const initialStatus = data.assignedToUserId || data.assignedToOrgId ? 'ASSIGNED' : 'PENDING'
  const dependencies = await validateDependencies(shipmentId, data.dependsOnTaskIds)

  const task = await ShipmentTask.create({
    shipmentId,
    transportLegId: data.transportLegId,
    title: data.title,
    description: data.description,
    category: data.category || 'GENERAL',
    priority: data.priority || 'MEDIUM',
    createdByUserId: actorId,
    createdByOrgId: organizationId,
    assignedToUserId: data.assignedToUserId,
    assignedToOrgId: data.assignedToOrgId,
    status: initialStatus,
    deadline: data.deadline,
    dependsOnTaskIds: dependencies,
    isBlocking: Boolean(data.isBlocking),
    requiresApproval: Boolean(data.requiresApproval),
    isSystemGenerated: Boolean(data.isSystemGenerated),
    triggerEvent: data.triggerEvent,
  })

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'TASK_CREATED',
    description: `Task created: "${task.title}"`,
    actorId,
    metadata: { taskId: task._id, priority: task.priority, isBlocking: task.isBlocking },
  })

  await audit({
    actorId,
    organizationId,
    action: 'SHIPMENT_TASK_CREATED',
    entityType: 'ShipmentTask',
    entityId: task._id,
    metadata: { shipmentId, title: task.title },
  })

  if (data.assignedToUserId) {
    await createNotification({
      userId: data.assignedToUserId,
      organizationId: data.assignedToOrgId,
      shipmentId,
      type: 'TASK_ASSIGNED',
      severity: task.priority === 'CRITICAL' ? 'WARNING' : 'INFO',
      importance: ['HIGH', 'CRITICAL'].includes(task.priority) ? 'HIGH' : 'LOW',
      title: `Task Assigned: ${task.title}`,
      message: `You have been assigned task "${task.title}" on shipment ${shipment.referenceId}.`,
      actionUrl: `/app/collaboration/${shipmentId}`,
      metadata: { shipmentId, taskId: task._id },
    })
  }

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:taskUpdated', { shipmentId: String(shipmentId), task })
  } catch { /* optional */ }

  return task
}

export async function updateTaskDependencies({ shipmentId, taskId, dependsOnTaskIds, actorId, organizationId }) {
  const task = await mongoose.connection.transaction(async session => {
    // All dependency edits lock the same shipment so concurrent inverse edges
    // cannot both pass the cycle check against an older graph snapshot.
    const shipment = await Shipment.findByIdAndUpdate(shipmentId, { $inc: { __v: 1 } }, { session })
    if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })
    const task = await ShipmentTask.findOne({ _id: taskId, shipmentId }).session(session)
    if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404 })
  
    dependsOnTaskIds = await validateDependencies(shipmentId, dependsOnTaskIds, session)
    if (['IN_PROGRESS', 'AWAITING_APPROVAL', 'COMPLETED', 'CANCELLED'].includes(task.status)) {
      throw Object.assign(new Error('Only unstarted tasks may change dependencies'), { statusCode: 409 })
    }
  
    if (await wouldCreateCycle(shipmentId, taskId, dependsOnTaskIds, session)) {
      throw Object.assign(new Error('Circular task dependency detected'), { statusCode: 400 })
    }
  
    task.dependsOnTaskIds = dependsOnTaskIds
    await task.save({ session })
    return task
  })

  await audit({
    actorId,
    organizationId,
    action: 'SHIPMENT_TASK_DEPENDENCIES_UPDATED',
    entityType: 'ShipmentTask',
    entityId: task._id,
    metadata: { shipmentId, dependsOnTaskIds },
  })

  return task
}

export async function updateShipmentTaskStatus({ shipmentId, taskId, actorId, organizationId, status, comment }) {
  if (!TASK_STATUS.includes(status)) {
    throw Object.assign(new Error(`Invalid task status: ${status}`), { statusCode: 400 })
  }

  const task = await ShipmentTask.findOne({ _id: taskId, shipmentId })
  if (!task) throw Object.assign(new Error('Task not found'), { statusCode: 404 })

  // Enforce prerequisite dependencies when moving to IN_PROGRESS or COMPLETED
  if (['IN_PROGRESS', 'COMPLETED'].includes(status) && task.dependsOnTaskIds?.length > 0) {
    const deps = await ShipmentTask.find({
      shipmentId,
      _id: { $in: task.dependsOnTaskIds },
    }).select('title status').lean()
    if (deps.length !== new Set(task.dependsOnTaskIds.map(String)).size) {
      throw Object.assign(new Error('A prerequisite task is missing from this shipment'), { statusCode: 409 })
    }
    const incompleteDeps = deps.filter(dep => dep.status !== 'COMPLETED')

    if (incompleteDeps.length > 0) {
      throw Object.assign(
        new Error(`Prerequisite task(s) must be completed first: ${incompleteDeps.map((d) => d.title).join(', ')}`),
        { statusCode: 400 }
      )
    }
  }

  const prevStatus = task.status
  task.status = status
  if (status === 'COMPLETED') {
    task.completedAt = new Date()
    task.completedByUserId = actorId
    if (comment) {
      task.resolution = { comment, resolvedBy: actorId, resolvedAt: new Date() }
    }
  }
  if (status === 'REJECTED' && comment) {
    task.rejectionReason = comment
  }
  await task.save()

  await ShipmentEvent.create({
    shipmentId,
    organizationId,
    type: 'TASK_STATUS_UPDATED',
    description: `Task "${task.title}" moved from ${prevStatus} to ${status}`,
    previousStatus: prevStatus,
    updatedStatus: status,
    actorId,
    metadata: { taskId: task._id },
  })

  await audit({
    actorId,
    organizationId,
    action: 'SHIPMENT_TASK_STATUS_UPDATED',
    entityType: 'ShipmentTask',
    entityId: task._id,
    metadata: { shipmentId, prevStatus, status },
  })

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:taskUpdated', { shipmentId: String(shipmentId), task })
  } catch { /* optional */ }

  return task
}
