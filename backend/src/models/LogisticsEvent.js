import mongoose from 'mongoose'

const logisticsEventSchema = new mongoose.Schema(
  {
    eventId: { type: String, required: true, unique: true, index: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true, index: true },
    transportLegId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportLeg', index: true },
    eventSource: { type: String, required: true }, // e.g., 'INTERNAL', 'GPS_TELEMATICS', 'ULIP_SANDBOX', 'CARRIER_API'
    eventCategory: { type: String, required: true, index: true }, // e.g., 'CARGO_PICKED_UP', 'VEHICLE_DEPARTED', 'DELAY_DETECTED'
    eventTimestamp: { type: Date, required: true, index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', index: true },
    externalReference: { type: String },
    payload: { type: mongoose.Schema.Types.Mixed },
    processingStatus: {
      type: String,
      enum: ['RECEIVED', 'PROCESSED', 'DUPLICATE_IGNORED', 'FAILED'],
      default: 'PROCESSED',
    },
    processedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
)

logisticsEventSchema.index({ shipmentId: 1, eventTimestamp: -1 })

export const LogisticsEvent = mongoose.model('LogisticsEvent', logisticsEventSchema)
