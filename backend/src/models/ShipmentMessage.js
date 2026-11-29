import mongoose from 'mongoose'

export const MESSAGE_TYPES = ['TEXT', 'SYSTEM', 'FILE', 'TASK_UPDATE', 'STATUS_UPDATE', 'HANDOVER_UPDATE', 'APPROVAL_UPDATE']

const shipmentMessageSchema = new mongoose.Schema(
  {
    shipmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shipment',
      required: true,
      index: true,
    },

    // Sender
    senderUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    senderOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
    },

    // Content
    messageType: {
      type: String,
      enum: MESSAGE_TYPES,
      default: 'TEXT',
    },
    content: { type: String, required: true },

    // Reply chain
    replyToMessageId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShipmentMessage',
    },

    // Attachments
    attachments: [{
      fileName: { type: String },
      filePath: { type: String },
      fileSize: { type: Number },
      mimeType: { type: String },
    }],

    // Mentions
    mentionedUserIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    }],
    mentionedOrgIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
    }],

    // Read tracking
    readBy: [{
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      readAt: { type: Date, default: Date.now },
    }],

    // Pinning
    isPinned: { type: Boolean, default: false },
    pinnedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    pinnedAt: { type: Date },

    // System message metadata
    systemEventType: { type: String },
    systemEventData: { type: mongoose.Schema.Types.Mixed },

    // Soft delete
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
)

shipmentMessageSchema.index({ shipmentId: 1, createdAt: -1 })
shipmentMessageSchema.index({ shipmentId: 1, isPinned: 1 })
shipmentMessageSchema.index({ senderUserId: 1, createdAt: -1 })

export const ShipmentMessage = mongoose.model('ShipmentMessage', shipmentMessageSchema)
