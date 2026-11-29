import mongoose from 'mongoose'

export const APPROVAL_TYPES = [
  'FREIGHT_QUOTATION',
  'SHIPMENT_BOOKING',
  'DOCUMENT_SUBMISSION',
  'CUSTOMS_READINESS',
  'CARGO_PICKUP',
  'WAREHOUSE_ACCEPTANCE',
  'TRANSPORTATION_HANDOVER',
  'DELIVERY_CONFIRMATION',
  'ADDITIONAL_CHARGES',
  'SHIPMENT_CLOSURE',
  'LEG_ASSIGNMENT',
  'PARTICIPANT_ADDITION',
  'EXCEPTION_RESOLUTION',
]

export const APPROVAL_STATUS = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
]

const shipmentApprovalSchema = new mongoose.Schema(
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
    },

    // Approval details
    approvalType: {
      type: String,
      enum: APPROVAL_TYPES,
      required: true,
    },
    title: { type: String, required: true },
    description: { type: String },

    // Requesting stakeholder
    requestedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    requestedByOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
    },
    requestedAt: { type: Date, default: Date.now },

    // Responsible approver
    approverUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    approverOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },

    // Deadline
    deadline: { type: Date },

    // Status
    status: {
      type: String,
      enum: APPROVAL_STATUS,
      default: 'PENDING',
      index: true,
    },

    // Decision
    decidedAt: { type: Date },
    decidedByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    comment: { type: String },
    rejectionReason: { type: String },

    // Supporting evidence
    attachments: [{
      fileName: { type: String },
      filePath: { type: String },
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      uploadedAt: { type: Date, default: Date.now },
    }],

    // Related entities
    relatedTaskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShipmentTask',
    },
    relatedDocumentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
    },

    // Metadata for the specific approval type
    metadata: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
)

shipmentApprovalSchema.index({ shipmentId: 1, status: 1 })
shipmentApprovalSchema.index({ approverOrgId: 1, status: 1 })
shipmentApprovalSchema.index({ approverUserId: 1, status: 1 })
shipmentApprovalSchema.index({ deadline: 1, status: 1 })

export const ShipmentApproval = mongoose.model('ShipmentApproval', shipmentApprovalSchema)
