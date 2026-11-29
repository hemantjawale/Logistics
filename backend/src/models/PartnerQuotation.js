import mongoose from 'mongoose'

export const QUOTATION_STATUS = [
  'SUBMITTED',
  'SHORTLISTED',
  'COUNTER_OFFERED',
  'ACCEPTED',
  'REJECTED',
  'EXPIRED',
  'WITHDRAWN',
]

const partnerQuotationSchema = new mongoose.Schema(
  {
    rfqId: { type: mongoose.Schema.Types.ObjectId, ref: 'RFQ', required: true, index: true },
    partnerOrgId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', required: true, index: true },
    submittedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },

    quotedPrice: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    estimatedTransitDays: { type: Number, required: true, min: 0.5 },
    availableCapacityKg: { type: Number },
    availabilityDate: { type: Date },

    additionalCharges: [{
      label: { type: String },
      amount: { type: Number },
    }],
    includedServices: [{ type: String }],
    excludedServices: [{ type: String }],
    termsAndConditions: { type: String },
    validUntil: { type: Date, required: true },

    status: { type: String, enum: QUOTATION_STATUS, default: 'SUBMITTED', index: true },

    counterOffer: {
      proposedPrice: { type: Number },
      proposedTransitDays: { type: Number },
      notes: { type: String },
      proposedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      proposedAt: { type: Date },
    },

    decidedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    decidedAt: { type: Date },
    rejectionReason: { type: String },
  },
  { timestamps: true }
)

partnerQuotationSchema.index({ rfqId: 1, partnerOrgId: 1 }, { unique: true })
partnerQuotationSchema.index({ rfqId: 1, status: 1 })

export const PartnerQuotation = mongoose.model('PartnerQuotation', partnerQuotationSchema)
