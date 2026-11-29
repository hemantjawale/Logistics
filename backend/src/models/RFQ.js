import mongoose from 'mongoose'
import { TRANSPORT_MODES } from './Organization.js'

export const RFQ_STATUS = ['OPEN', 'EVALUATING', 'AWARDED', 'EXPIRED', 'CANCELLED']

const rfqSchema = new mongoose.Schema(
  {
    referenceId: { type: String, required: true, unique: true, index: true },
    shipmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shipment', index: true },
    requesterOrgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    requesterUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    title: { type: String, required: true },
    origin: {
      name: { type: String, required: true },
      city: { type: String },
      country: { type: String },
      lat: { type: Number },
      lng: { type: Number },
    },
    destination: {
      name: { type: String, required: true },
      city: { type: String },
      country: { type: String },
      lat: { type: Number },
      lng: { type: Number },
    },

    cargoCategory: { type: String, required: true },
    cargoDescription: { type: String },
    weightKg: { type: Number, required: true, min: 0.1 },
    dimensions: { type: String },
    numberOfPackages: { type: Number, default: 1 },

    transportModes: [{ type: String, enum: TRANSPORT_MODES }],
    requiredService: { type: String, default: 'END_TO_END_FREIGHT' },
    expectedPickupDate: { type: Date },
    expectedDeliveryDate: { type: Date },
    specialHandlingRequirements: [{ type: String }],
    requiredDocuments: [{ type: String }],
    submissionDeadline: { type: Date, required: true },

    visibility: { type: String, enum: ['PUBLIC', 'INVITED'], default: 'PUBLIC' },
    invitedOrgIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Organization' }],

    status: { type: String, enum: RFQ_STATUS, default: 'OPEN', index: true },
    awardedQuotationId: { type: mongoose.Schema.Types.ObjectId, ref: 'PartnerQuotation' },
    awardedPartnerOrgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization' },
    awardedAt: { type: Date },

    // Link to legacy InternationalQuote if converted
    legacyInternationalQuoteId: { type: String },
  },
  { timestamps: true }
)

rfqSchema.index({ status: 1, submissionDeadline: 1 })

export const RFQ = mongoose.model('RFQ', rfqSchema)
