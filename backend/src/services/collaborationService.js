import { ShipmentMessage } from '../models/ShipmentMessage.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { createNotification } from './notificationService.js'
import { getIO } from '../sockets/io.js'

export async function listShipmentMessages(shipmentId, { search, pinnedOnly, page = 1, limit = 50 } = {}) {
  const query = { shipmentId, isDeleted: false }
  if (pinnedOnly === true || pinnedOnly === 'true') query.isPinned = true
  if (search) query.content = { $regex: search, $options: 'i' }

  const skip = (Math.max(1, Number(page)) - 1) * Number(limit)
  const [messages, total] = await Promise.all([
    ShipmentMessage.find(query)
      .populate('senderUserId', 'name email role')
      .populate('senderOrgId', 'name orgType')
      .populate('replyToMessageId', 'content senderUserId createdAt')
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(Number(limit))
      .lean(),
    ShipmentMessage.countDocuments(query),
  ])

  return { messages, total, page: Number(page), limit: Number(limit) }
}

export async function sendShipmentMessage({
  shipmentId,
  senderUserId,
  senderOrgId,
  content,
  messageType = 'TEXT',
  replyToMessageId,
  attachments = [],
  mentionedUserIds = [],
  mentionedOrgIds = [],
  systemEventType,
  systemEventData,
}) {
  if (!content || !content.trim()) {
    throw Object.assign(new Error('Message content is required'), { statusCode: 400 })
  }

  const shipment = await Shipment.findById(shipmentId).select('referenceId').lean()
  if (!shipment) throw Object.assign(new Error('Shipment not found'), { statusCode: 404 })

  const msg = await ShipmentMessage.create({
    shipmentId,
    senderUserId,
    senderOrgId,
    messageType,
    content: content.trim(),
    replyToMessageId,
    attachments,
    mentionedUserIds,
    mentionedOrgIds,
    readBy: senderUserId ? [{ userId: senderUserId, readAt: new Date() }] : [],
    systemEventType,
    systemEventData,
  })

  const populated = await ShipmentMessage.findById(msg._id)
    .populate('senderUserId', 'name email role')
    .populate('senderOrgId', 'name orgType')
    .populate('replyToMessageId', 'content senderUserId createdAt')
    .lean()

  // Notify mentioned users
  for (const uid of mentionedUserIds) {
    if (String(uid) !== String(senderUserId)) {
      await createNotification({
        userId: uid,
        shipmentId,
        type: 'MESSAGE_MENTION',
        severity: 'INFO',
        importance: 'HIGH',
        title: `Mentioned in ${shipment.referenceId}`,
        message: content.slice(0, 120),
        actionUrl: `/app/collaboration/${shipmentId}`,
      })
    }
  }

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:message', {
      shipmentId: String(shipmentId),
      message: populated,
    })
  } catch { /* optional */ }

  return populated
}

export async function togglePinMessage({ shipmentId, messageId, userId }) {
  const msg = await ShipmentMessage.findOne({ _id: messageId, shipmentId, isDeleted: false })
  if (!msg) throw Object.assign(new Error('Message not found'), { statusCode: 404 })

  msg.isPinned = !msg.isPinned
  msg.pinnedBy = msg.isPinned ? userId : undefined
  msg.pinnedAt = msg.isPinned ? new Date() : undefined
  await msg.save()

  try {
    getIO().to(`shipment:${shipmentId}`).emit('shipment:messagePinned', {
      shipmentId: String(shipmentId),
      messageId: String(messageId),
      isPinned: msg.isPinned,
    })
  } catch { /* optional */ }

  return msg
}

export async function markMessagesRead({ shipmentId, userId }) {
  await ShipmentMessage.updateMany(
    {
      shipmentId,
      'readBy.userId': { $ne: userId },
    },
    {
      $push: { readBy: { userId, readAt: new Date() } },
    }
  )
  return { ok: true }
}

export async function getShipmentActivityFeed(shipmentId, { limit = 50 } = {}) {
  return ShipmentEvent.find({ shipmentId })
    .populate('actorId', 'name email role')
    .populate('organizationId', 'name orgType')
    .sort({ createdAt: -1 })
    .limit(Number(limit))
    .lean()
}
