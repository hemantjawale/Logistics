import mongoose from 'mongoose'

export const ORG_TYPES = [
  'EXPORTER',
  'IMPORTER',
  'FREIGHT_FORWARDER',
  'CUSTOMS_BROKER',
  'TRANSPORTER',
  'WAREHOUSE_OPERATOR',
  'SHIPPING_LINE',
  'AIRLINE_CARGO',
  'RAILWAY_OPERATOR',
  'TERMINAL_OPERATOR',
  'LOGISTICS_SERVICE_PROVIDER',
]

export const ORG_VERIFICATION_STATUS = ['UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED', 'SUSPENDED']

export const TRANSPORT_MODES = ['ROAD', 'RAIL', 'SEA', 'AIR']

export const CARGO_SPECIALIZATIONS = [
  'GENERAL',
  'PERISHABLE',
  'FRAGILE',
  'HAZARDOUS',
  'COLD_CHAIN',
  'HIGH_VALUE',
  'BULK',
  'LIQUID',
  'OVERSIZED',
  'LIVESTOCK',
]

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String },
    line2: { type: String },
    city: { type: String },
    state: { type: String },
    country: { type: String, default: 'India' },
    postalCode: { type: String },
    lat: { type: Number },
    lng: { type: Number },
  },
  { _id: false }
)

const organizationSchema = new mongoose.Schema(
  {
    // Core identity
    name: { type: String, required: true, trim: true, index: true },
    slug: { type: String, unique: true, sparse: true, lowercase: true, trim: true },
    logo: { type: String }, // URL/path to logo image
    description: { type: String },
    orgType: { type: String, enum: ORG_TYPES, required: true, index: true },

    // Business registration
    businessRegistration: {
      registrationNumber: { type: String },
      registrationType: { type: String }, // e.g., 'PRIVATE_LIMITED', 'LLP', 'SOLE_PROPRIETOR'
      incorporationDate: { type: Date },
      panNumber: { type: String },
    },
    gstNumber: { type: String, trim: true, sparse: true },
    iecCode: { type: String, trim: true, sparse: true }, // Import Export Code

    // Contact
    contactEmail: { type: String, trim: true, lowercase: true },
    contactPhone: { type: String, trim: true },
    website: { type: String, trim: true },

    // Address
    registeredAddress: { type: addressSchema },

    // Operational
    operationalLocations: [
      {
        name: { type: String },
        address: { type: addressSchema },
        isPrimary: { type: Boolean, default: false },
      },
    ],
    serviceRegions: [{ type: String }], // e.g., ['Maharashtra', 'Gujarat', 'Middle East']
    supportedTransportModes: [{ type: String, enum: TRANSPORT_MODES }],
    cargoSpecializations: [{ type: String, enum: CARGO_SPECIALIZATIONS }],
    availableCapacity: {
      vehicleCount: { type: Number },
      warehouseAreaSqFt: { type: Number },
      monthlyShipmentCapacity: { type: Number },
    },

    // Verification
    verificationStatus: {
      type: String,
      enum: ORG_VERIFICATION_STATUS,
      default: 'UNVERIFIED',
      index: true,
    },
    verifiedAt: { type: Date },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verificationNotes: { type: String },

    // Membership
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    memberCount: { type: Number, default: 1 },

    // Performance (computed aggregates — not AI)
    performanceMetrics: {
      totalShipments: { type: Number, default: 0 },
      completedShipments: { type: Number, default: 0 },
      onTimeDeliveryRate: { type: Number, default: 0 }, // 0-100
      avgResponseTimeHrs: { type: Number },
      avgRating: { type: Number, default: 0 }, // 0-5
      totalRatings: { type: Number, default: 0 },
      handoverAcceptanceRate: { type: Number, default: 0 }, // 0-100
      lastUpdatedAt: { type: Date },
    },

    // Settings
    settings: {
      autoAcceptHandovers: { type: Boolean, default: false },
      requireDocumentApproval: { type: Boolean, default: true },
      defaultCurrency: { type: String, default: 'INR' },
      timezone: { type: String, default: 'Asia/Kolkata' },
      notificationPreferences: {
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
        inApp: { type: Boolean, default: true },
      },
    },

    // Soft delete
    isActive: { type: Boolean, default: true, index: true },
    deactivatedAt: { type: Date },
  },
  { timestamps: true }
)

// Compound indexes
organizationSchema.index({ orgType: 1, verificationStatus: 1 })
organizationSchema.index({ orgType: 1, isActive: 1 })
organizationSchema.index({ serviceRegions: 1 })
organizationSchema.index({ supportedTransportModes: 1 })
organizationSchema.index({ 'performanceMetrics.avgRating': -1 })

// Generate slug from name if not set
organizationSchema.pre('save', function (next) {
  if (!this.slug && this.name) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  }
  next()
})

export const Organization = mongoose.model('Organization', organizationSchema)
