import mongoose from 'mongoose'

export const HANDOVER_STATUS = [
  'SCHEDULED',
  'AWAITING_SENDER_CONFIRMATION',
  'AWAITING_RECEIVER_CONFIRMATION',
  'UNDER_INSPECTION',
  'ACCEPTED',
  'REJECTED',
  'DISPUTED',
  'COMPLETED',
]

export const HANDOVER_EXCEPTION_TYPES = [
  'DAMAGED_CARGO',
  'MISSING_PACKAGES',
  'INCORRECT_QUANTITIES',
  'MISSING_DOCUMENTS',
  'DELAYED_HANDOVER',
  'REJECTED_CARGO',
  'OTHER',
]

const shipmentHandoverSchema = new mongoose.Schema(
  {
    shipmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shipment',
      required: true,
      index: true,
    },

    // Transportation legs
    fromLegId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransportLeg',
      index: true,
    },
    toLegId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransportLeg',
      index: true,
    },

    // Organizations
    sendingOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    receivingOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },

    // Representatives
    sendingRepUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    receivingRepUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },

    // Location
    handoverLocation: {
      name: { type: String },
      lat: { type: Number },
      lng: { type: Number },
      address: { type: String },
    },

    // Schedule
    scheduledAt: { type: Date },
    actualAt: { type: Date },

    // Cargo condition
    cargoCondition: {
      type: String,
      enum: ['GOOD', 'MINOR_DAMAGE', 'MAJOR_DAMAGE', 'MISSING_ITEMS'],
      default: 'GOOD',
    },
    cargoConditionNotes: { type: String },

    // Quantities
    expectedPackageCount: { type: Number },
    actualPackageCount: { type: Number },
    expectedWeight: { type: Number },
    actualWeight: { type: Number },
    quantityVerified: { type: Boolean, default: false },

    // Photos / evidence
    photos: [{
      url: { type: String },
      caption: { type: String },
      uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      uploadedAt: { type: Date, default: Date.now },
    }],

    // Documents
    requiredDocuments: [{ type: String }],
    providedDocuments: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Document',
    }],
    documentsVerified: { type: Boolean, default: false },

    // Digital confirmation
    senderConfirmed: { type: Boolean, default: false },
    senderConfirmedAt: { type: Date },
    senderConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    receiverConfirmed: { type: Boolean, default: false },
    receiverConfirmedAt: { type: Date },
    receiverConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    // QR / Digital Signature verification
    verificationMethod: {
      type: String,
      enum: ['QR', 'DIGITAL_SIGNATURE', 'NONE'],
      default: 'QR',
    },
    verificationCode: { type: String }, // OTP or QR data
    verificationCodeExpiresAt: { type: Date },
    verificationCompleted: { type: Boolean, default: false },

    // Status
    status: {
      type: String,
      enum: HANDOVER_STATUS,
      default: 'SCHEDULED',
      index: true,
    },

    // Exceptions
    exceptions: [{
      type: {
        type: String,
        enum: HANDOVER_EXCEPTION_TYPES,
      },
      description: { type: String },
      reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      reportedAt: { type: Date, default: Date.now },
      photos: [{ type: String }],
      resolved: { type: Boolean, default: false },
      resolvedAt: { type: Date },
      resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      resolutionNotes: { type: String },
    }],

    // Dispute
    disputeReason: { type: String },
    disputeRaisedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    disputeRaisedAt: { type: Date },
    disputeResolvedAt: { type: Date },
    disputeResolution: { type: String },

    // Notes
    notes: { type: String },
  },
  { timestamps: true }
)

shipmentHandoverSchema.index({ shipmentId: 1, status: 1 })
shipmentHandoverSchema.index({ sendingOrgId: 1, status: 1 })
shipmentHandoverSchema.index({ receivingOrgId: 1, status: 1 })
shipmentHandoverSchema.index({ scheduledAt: 1 })

export const ShipmentHandover = mongoose.model('ShipmentHandover', shipmentHandoverSchema)
