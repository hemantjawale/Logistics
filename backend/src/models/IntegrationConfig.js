import mongoose from 'mongoose'

const integrationConfigSchema = new mongoose.Schema(
  {
    organizationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Organization', index: true },
    providerKey: {
      type: String,
      enum: [
        'ULIP_SANDBOX',
        'ICEGATE_SANDBOX',
        'PORT_COMMUNITY_SANDBOX',
        'RAILWAY_FREIGHT_SANDBOX',
        'SHIPPING_CARRIER_SANDBOX',
        'AIRLINE_CARGO_SANDBOX',
        'WMS_SANDBOX',
        'GPS_TELEMATICS_SANDBOX',
        'WEATHER_TRAFFIC',
        'ERP_WEBHOOK',
      ],
      required: true,
    },
    displayName: { type: String, required: true },
    mode: { type: String, enum: ['SANDBOX', 'LIVE'], default: 'SANDBOX' },
    isEnabled: { type: Boolean, default: true },
    endpointUrl: { type: String },
    authType: { type: String, enum: ['API_KEY', 'OAUTH2', 'BEARER', 'NONE'], default: 'NONE' },
    status: { type: String, enum: ['CONNECTED', 'DISCONNECTED', 'ERROR', 'SANDBOX_READY'], default: 'SANDBOX_READY' },
    lastSyncAt: { type: Date },
    lastError: { type: String },
    rateLimitPerMin: { type: Number, default: 60 },
    retryCount: { type: Number, default: 3 },
    config: { type: mongoose.Schema.Types.Mixed },
  },
  { timestamps: true }
)

integrationConfigSchema.index({ organizationId: 1, providerKey: 1 }, { unique: true })

export const IntegrationConfig = mongoose.model('IntegrationConfig', integrationConfigSchema)
