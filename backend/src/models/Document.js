import mongoose from 'mongoose'

export const DOC_TYPES = [
  // UNIVERSAL
  'COMMERCIAL_INVOICE',
  'PACKING_LIST',
  'CERTIFICATE_OF_ORIGIN',

  // SEA FREIGHT
  'BILL_OF_LADING',
  'TELEX_RELEASE',
  'SEA_WAYBILL',

  // AIR FREIGHT
  'AIR_WAYBILL',

  // ROAD FREIGHT
  'CMR_ROAD_CONSIGNMENT_NOTE',
  'TRIP_SHEET',

  // CUSTOMS
  'SHIPPING_BILL',
  'BILL_OF_ENTRY',

  // LEGACY/CORE
  'POD',
  'GST_INVOICE',
  'DISPATCH_MANIFEST',
  'VEHICLE_INSPECTION',
  'E_WAY_BILL',
  'BOOKING_CONFIRMATION',
  'CONSIGNMENT_NOTE',

  // EXTENDED (LogiTHON 2026)
  'WAREHOUSE_RECEIPT',
  'DELIVERY_RECEIPT',
  'INSURANCE_CERTIFICATE',
  'CARGO_INSPECTION_REPORT',
  'OTHER',
]

export const DOCUMENT_STATUS = [
  'PENDING',
  'UPLOADED',
  'GENERATED_TEMPLATE',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'VERIFIED',
  'EXPIRED',
]

export const DOCUMENT_SOURCE = ['UPLOADED', 'GENERATED_TEMPLATE']

const documentSchema = new mongoose.Schema(
  {
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', index: true },
    transportLegId: { type: mongoose.Schema.Types.ObjectId, ref: 'TransportLeg', index: true },
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', index: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    driverId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
    vehicleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', index: true },

    type: { type: String, enum: DOC_TYPES, required: true },
    title: { type: String },
    fileName: { type: String, required: true },
    filePath: { type: String, required: true },
    fileSize: { type: Number },
    mimeType: { type: String },

    source: { type: String, enum: DOCUMENT_SOURCE, default: 'UPLOADED' },
    status: { type: String, enum: DOCUMENT_STATUS, default: 'UPLOADED', index: true },
    currentVersion: { type: Number, default: 1 },

    uploadedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    uploadedByOrgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },

    verified: { type: Boolean, default: false },
    verifiedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },

    reviewedById: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    rejectionReason: { type: String },
    expiresAt: { type: Date, index: true },

    visibleToRoles: [{ type: String }],
    visibleToOrgIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Organization' }],
    isConfidential: { type: Boolean, default: false },

    comments: [{
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      orgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
      comment: { type: String, required: true },
      createdAt: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true }
)

export const Document = mongoose.model('Document', documentSchema)
