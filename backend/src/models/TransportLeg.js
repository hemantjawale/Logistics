import mongoose from 'mongoose'

export const LEG_STATUS = [
  'PLANNED',
  'AWAITING_ASSIGNMENT',
  'ASSIGNED',
  'AWAITING_DOCUMENTS',
  'READY',
  'IN_TRANSIT',
  'DELAYED',
  'AWAITING_HANDOVER',
  'COMPLETED',
  'CANCELLED',
]

export const LEG_TRANSPORT_MODES = ['ROAD', 'RAIL', 'SEA', 'AIR']

const locationPointSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    lat: { type: Number },
    lng: { type: Number },
    address: { type: String },
    city: { type: String },
    country: { type: String },
    portCode: { type: String }, // UN/LOCODE or IATA code
  },
  { _id: false }
)

const intermediateStopSchema = new mongoose.Schema(
  {
    location: { type: locationPointSchema },
    purpose: { type: String }, // e.g., 'FUEL', 'REST', 'CUSTOMS', 'TRANSSHIPMENT'
    plannedArrival: { type: Date },
    plannedDeparture: { type: Date },
    actualArrival: { type: Date },
    actualDeparture: { type: Date },
  },
  { _id: true }
)

const transportLegSchema = new mongoose.Schema(
  {
    shipmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shipment',
      required: true,
      index: true,
    },
    sequenceNumber: { type: Number, required: true },
    transportMode: {
      type: String,
      enum: LEG_TRANSPORT_MODES,
      required: true,
      index: true,
    },

    // Locations
    origin: { type: locationPointSchema, required: true },
    destination: { type: locationPointSchema, required: true },
    intermediateStops: [intermediateStopSchema],

    // Assignments
    assignedOrganizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      index: true,
    },
    assignedVehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Vehicle',
    },
    assignedDriverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    // For carrier (sea/air/rail)
    carrierName: { type: String },
    carrierBookingRef: { type: String },
    vesselName: { type: String }, // Ship name, flight number, train number
    voyageNumber: { type: String },
    containerNumber: { type: String },

    // Schedule
    plannedDeparture: { type: Date },
    actualDeparture: { type: Date },
    plannedArrival: { type: Date },
    actualArrival: { type: Date },
    estimatedArrival: { type: Date },
    cutoffTime: { type: Date }, // Cargo cutoff for carrier legs

    // Cost
    estimatedCost: { type: Number },
    actualCost: { type: Number },
    currency: { type: String, default: 'INR' },
    costBreakdown: { type: mongoose.Schema.Types.Mixed },

    // Distance & Duration
    distanceKm: { type: Number },
    estimatedDurationHrs: { type: Number },

    // Documents
    requiredDocuments: [{ type: String }], // Document type strings
    submittedDocuments: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Document' }],

    // Status
    status: {
      type: String,
      enum: LEG_STATUS,
      default: 'PLANNED',
      index: true,
    },

    // Handover
    handoverConditions: {
      requireOtp: { type: Boolean, default: false },
      requirePhotos: { type: Boolean, default: false },
      requireDocumentCheck: { type: Boolean, default: true },
      requireQuantityVerification: { type: Boolean, default: true },
      minimumHandoverBufferMin: { type: Number, default: 60 },
    },

    // Tracking
    trackingSource: {
      type: String,
      enum: ['GPS', 'CARRIER_API', 'MANUAL', 'SIMULATED', 'NONE'],
      default: 'NONE',
    },
    currentLocation: {
      lat: { type: Number },
      lng: { type: Number },
      updatedAt: { type: Date },
    },
    routeGeoJson: { type: mongoose.Schema.Types.Mixed },

    // Dependencies
    previousLegId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransportLeg',
    },
    dependsOnLegIds: [{
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TransportLeg',
    }],

    // Notes
    notes: { type: String },
    specialInstructions: { type: String },
  },
  { timestamps: true }
)

// Compound indexes
transportLegSchema.index({ shipmentId: 1, sequenceNumber: 1 }, { unique: true })
transportLegSchema.index({ shipmentId: 1, status: 1 })
transportLegSchema.index({ assignedOrganizationId: 1, status: 1 })
transportLegSchema.index({ assignedDriverId: 1, status: 1 })
transportLegSchema.index({ plannedDeparture: 1 })
transportLegSchema.index({ plannedArrival: 1 })

export const TransportLeg = mongoose.model('TransportLeg', transportLegSchema)
