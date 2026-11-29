import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', index: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', index: true },
    type: { type: String, required: true },
    severity: { type: String, enum: ['INFO', 'WARNING', 'ERROR', 'SUCCESS'], default: 'INFO' },
    importance: { type: String, enum: ['HIGH', 'LOW'], default: 'LOW' },
    title: { type: String },
    message: { type: String, required: true },
    actionUrl: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed },
    readAt: { type: Date },
    resolvedAt: { type: Date },
    isResolved: { type: Boolean, default: false },
    escalatedAt: { type: Date },
    escalatedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
)

export const Notification = mongoose.model('Notification', notificationSchema)
