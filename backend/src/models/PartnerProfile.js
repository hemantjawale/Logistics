import mongoose from 'mongoose'
import { TRANSPORT_MODES, CARGO_SPECIALIZATIONS } from './Organization.js'

const serviceListingSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String },
    transportMode: { type: String, enum: TRANSPORT_MODES, required: true },
    serviceType: {
      type: String,
      enum: ['FREIGHT_FORWARDING', 'CUSTOMS_CLEARANCE', 'ROAD_TRANSPORT', 'SEA_FREIGHT', 'AIR_CARGO', 'RAIL_FREIGHT', 'WAREHOUSING', 'LAST_MILE', 'COLD_CHAIN'],
      required: true,
    },
    originRegions: [{ type: String }],
    destinationRegions: [{ type: String }],
    baseRateInr: { type: Number },
    ratePerKmInr: { type: Number },
    ratePerKgInr: { type: Number },
    estimatedTransitDays: { type: Number },
    availableCapacityKg: { type: Number },
    isActive: { type: Boolean, default: true },
  },
  { _id: true }
)

const partnerProfileSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      unique: true,
      index: true,
    },
    headline: { type: String },
    summary: { type: String },
    supportedModes: [{ type: String, enum: TRANSPORT_MODES }],
    cargoSpecializations: [{ type: String, enum: CARGO_SPECIALIZATIONS }],
    serviceRegions: [{ type: String }],
    originHubs: [{ type: String }],
    destinationHubs: [{ type: String }],
    availableCapacityKg: { type: Number, default: 50000 },
    minShipmentWeightKg: { type: Number, default: 1 },
    maxShipmentWeightKg: { type: Number, default: 100000 },
    basePricePerKmInr: { type: Number },
    basePricePerKgInr: { type: Number },
    isAcceptingRfqs: { type: Boolean, default: true, index: true },
    services: [serviceListingSchema],
    certifications: [{ type: String }],
  },
  { timestamps: true }
)

partnerProfileSchema.index({ supportedModes: 1, isAcceptingRfqs: 1 })
partnerProfileSchema.index({ serviceRegions: 1 })

export const PartnerProfile = mongoose.model('PartnerProfile', partnerProfileSchema)
