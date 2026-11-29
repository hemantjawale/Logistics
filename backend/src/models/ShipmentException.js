import mongoose from 'mongoose'

export const EXCEPTION_CATEGORIES = [
  'DELAYED_LEG',
  'ROUTE_DEVIATION',
  'VEHICLE_BREAKDOWN',
  'SEVERE_WEATHER',
  'TEMPERATURE_VIOLATION',
  'MISSED_CONNECTION',
  'CUSTOMS_DELAY',
  'MISSING_DOCUMENTS',
  'UNCONFIRMED_HANDOVER',
  'OVERDUE_APPROVAL',
  'OVERDUE_TASK',
  'MISSED_PICKUP',
  'MISSED_DELIVERY',
  'CARGO_DAMAGE',
]

export const EXCEPTION_SEVERITY = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL']

export const EXCEPTION_STATUS = [
  'OPEN',
  'ASSIGNED',
  'UNDER_INVESTIGATION',
  'IN_PROGRESS',
  'RESOLVED',
  'ESCALATED',
  'CLOSED',
]

const shipmentExceptionSchema = new mongoose.Schema(
  {
    referenceCode: { type: String, required: true, unique: true, index: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', required: true, index: true },
    transportLegId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportLeg', index: true },

    category: { type: String, enum: EXCEPTION_CATEGORIES, required: true, index: true },
    severity: { type: String, enum: EXCEPTION_SEVERITY, default: 'MEDIUM', index: true },
    title: { type: String, required: true },
    description: { type: String },

    detectedAt: { type: Date, default: Date.now, index: true },
    detectedByRule: { type: String }, // Deterministic rule identifier
    responsibleOrgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', index: true },
    assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

    estimatedImpact: {
      delayMinutes: { type: Number },
      affectedLegIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'TransportLeg' }],
      missedCutoff: { type: Boolean, default: false },
      summary: { type: String },
    },

    recommendedActions: [{ type: String }],
    resolutionDeadline: { type: Date },
    status: { type: String, enum: EXCEPTION_STATUS, default: 'OPEN', index: true },

    resolvedAt: { type: Date },
    resolvedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    resolutionNotes: { type: String },
    relatedTaskId: { type: mongoose.Schema.Types.ObjectId, ref: 'ShipmentTask' },
    evidenceUrls: [{ type: String }],

    // Deduplication key so the same rule doesn't create duplicate active exceptions
    dedupeKey: { type: String, index: true },
  },
  { timestamps: true }
)

shipmentExceptionSchema.index({ shipmentId: 1, status: 1 })
shipmentExceptionSchema.index({ dedupeKey: 1, status: 1 })

export const ShipmentException = mongoose.model('ShipmentException', shipmentExceptionSchema)
