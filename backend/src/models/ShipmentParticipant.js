import mongoose from 'mongoose'

export const PARTICIPANT_ROLES = [
  'EXPORTER',
  'IMPORTER',
  'FREIGHT_FORWARDER',
  'CUSTOMS_BROKER',
  'TRANSPORTER',
  'DRIVER',
  'WAREHOUSE_OPERATOR',
  'CARRIER_OPERATOR',
  'CONSIGNEE',
  'OBSERVER',
]

export const PARTICIPANT_STATUS = ['INVITED', 'ACTIVE', 'REMOVED']

const shipmentParticipantSchema = new mongoose.Schema(
  {
    shipmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shipment',
      required: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
    },
    role: {
      type: String,
      enum: PARTICIPANT_ROLES,
      required: true,
    },

    // Status
    status: {
      type: String,
      enum: PARTICIPANT_STATUS,
      default: 'ACTIVE',
      index: true,
    },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    invitedAt: { type: Date, default: Date.now },
    joinedAt: { type: Date },
    removedAt: { type: Date },
    removedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // Responsibility
    isCurrentResponsible: { type: Boolean, default: false, index: true },
    responsibleSince: { type: Date },
    responsibleForLegs: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TransportLeg' }],

    // Permissions within this shipment
    permissions: {
      canEditShipment: { type: Boolean, default: false },
      canUploadDocuments: { type: Boolean, default: true },
      canApproveDocuments: { type: Boolean, default: false },
      canCreateTasks: { type: Boolean, default: true },
      canAssignTasks: { type: Boolean, default: false },
      canViewFinancials: { type: Boolean, default: false },
      canManageLegs: { type: Boolean, default: false },
      canInitiateHandover: { type: Boolean, default: false },
      canSendMessages: { type: Boolean, default: true },
    },

    // Metadata
    addedReason: { type: String },
    notes: { type: String },
  },
  { timestamps: true }
)

// Prevent duplicate participant entries
shipmentParticipantSchema.index(
  { shipmentId: 1, organizationId: 1, role: 1 },
  { unique: true, partialFilterExpression: { status: 'ACTIVE' } }
)
shipmentParticipantSchema.index({ shipmentId: 1, status: 1 })
shipmentParticipantSchema.index({ organizationId: 1, status: 1 })
shipmentParticipantSchema.index({ userId: 1, status: 1 })
shipmentParticipantSchema.index({ shipmentId: 1, isCurrentResponsible: 1 })

export const ShipmentParticipant = mongoose.model(
  'ShipmentParticipant',
  shipmentParticipantSchema
)
