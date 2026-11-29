import mongoose from 'mongoose'

export const TASK_STATUS = [
  'PENDING',
  'ASSIGNED',
  'IN_PROGRESS',
  'AWAITING_APPROVAL',
  'COMPLETED',
  'REJECTED',
  'OVERDUE',
  'CANCELLED',
]

export const TASK_PRIORITY = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export const TASK_CATEGORIES = [
  'DOCUMENT_UPLOAD',
  'DOCUMENT_REVIEW',
  'CARGO_PICKUP',
  'CARGO_DELIVERY',
  'HANDOVER',
  'CUSTOMS_CLEARANCE',
  'INSPECTION',
  'PAYMENT',
  'BOOKING',
  'ASSIGNMENT',
  'APPROVAL',
  'RESOLUTION',
  'GENERAL',
]

const shipmentTaskSchema = new mongoose.Schema(
  {
    shipmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shipment',
      required: true,
      index: true,
    },
    transportLegId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransportLeg',
      index: true,
    },

    // Task details
    title: { type: String, required: true },
    description: { type: String },
    category: {
      type: String,
      enum: TASK_CATEGORIES,
      default: 'GENERAL',
      index: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITY,
      default: 'MEDIUM',
      index: true,
    },

    // Assignment
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    createdByOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
    },
    assignedToUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    assignedToOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },

    // Status
    status: {
      type: String,
      enum: TASK_STATUS,
      default: 'PENDING',
      index: true,
    },

    // Deadlines
    deadline: { type: Date, index: true },
    completedAt: { type: Date },
    completedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Dependencies
    dependsOnTaskIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShipmentTask',
    }],
    isBlocking: { type: Boolean, default: false },

    // Evidence
    attachments: [{
      fileName: { type: String },
      filePath: { type: String },
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      uploadedAt: { type: Date, default: Date.now },
    }],

    // Resolution
    resolution: {
      comment: { type: String },
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      resolvedAt: { type: Date },
    },
    rejectionReason: { type: String },

    // Approval
    requiresApproval: { type: Boolean, default: false },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },

    // Automation
    isSystemGenerated: { type: Boolean, default: false },
    triggerEvent: { type: String }, // What event created this task
  },
  { timestamps: true }
)

shipmentTaskSchema.index({ shipmentId: 1, status: 1 })
shipmentTaskSchema.index({ assignedToOrgId: 1, status: 1 })
shipmentTaskSchema.index({ assignedToUserId: 1, status: 1 })
shipmentTaskSchema.index({ deadline: 1, status: 1 })
shipmentTaskSchema.index({ shipmentId: 1, category: 1 })

export const ShipmentTask = mongoose.model('ShipmentTask', shipmentTaskSchema)
