import crypto from 'crypto'
import { IntegrationConfig } from '../models/IntegrationConfig.js'
import { LogisticsEvent } from '../models/LogisticsEvent.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { audit } from './auditService.js'

const SANDBOX_CATALOG = [
  { providerKey: 'ULIP_SANDBOX', displayName: 'ULIP (Unified Logistics Interface Platform) — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'ICEGATE_SANDBOX', displayName: 'ICEGATE Customs Gateway — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'PORT_COMMUNITY_SANDBOX', displayName: 'Port Community System (PCS 1x) — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'RAILWAY_FREIGHT_SANDBOX', displayName: 'FOIS Railway Freight — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'SHIPPING_CARRIER_SANDBOX', displayName: 'Ocean Carrier AIS/EDI — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'AIRLINE_CARGO_SANDBOX', displayName: 'Air Cargo e-AWB — Sandbox', mode: 'SANDBOX' },
  { providerKey: 'GPS_TELEMATICS_SANDBOX', displayName: 'External Fleet Telematics — Sandbox', mode: 'SANDBOX' },
]

export async function listIntegrations(organizationId) {
  const configs = await IntegrationConfig.find(organizationId ? { organizationId } : {}).lean()
  const existingKeys = new Set(configs.map((c) => c.providerKey))

  const merged = [...configs]
  for (const item of SANDBOX_CATALOG) {
    if (!existingKeys.has(item.providerKey)) {
      merged.push({
        ...item,
        organizationId,
        isEnabled: false,
        status: 'SANDBOX_READY',
        disclaimer: 'Sandbox adapter for demonstration; requires authorized credentials for live production connectivity.',
      })
    }
  }
  return merged
}

export async function upsertIntegrationConfig({ organizationId, actorId, providerKey, data }) {
  const catalogEntry = SANDBOX_CATALOG.find((c) => c.providerKey === providerKey)
  const config = await IntegrationConfig.findOneAndUpdate(
    { organizationId, providerKey },
    {
      $set: {
        organizationId,
        providerKey,
        displayName: data.displayName || catalogEntry?.displayName || providerKey,
        mode: data.mode || 'SANDBOX',
        isEnabled: data.isEnabled ?? true,
        endpointUrl: data.endpointUrl,
        authType: data.authType || 'NONE',
        status: data.isEnabled === false ? 'DISCONNECTED' : 'SANDBOX_READY',
        lastSyncAt: new Date(),
        config: data.config,
      },
    },
    { new: true, upsert: true }
  ).lean()

  await audit({
    actorId,
    organizationId,
    action: 'INTEGRATION_CONFIG_UPDATED',
    entityType: 'IntegrationConfig',
    entityId: config._id,
    metadata: { providerKey, mode: config.mode },
  })

  return config
}

/**
 * Idempotent Unified Logistics Event ingestion.
 * Deduplicates on `eventId` so replayed webhooks/events never cause duplicate processing.
 */
export async function ingestUnifiedLogisticsEvent({
  eventId,
  shipmentId,
  transportLegId,
  eventSource = 'INTERNAL',
  eventCategory,
  eventTimestamp,
  organizationId,
  externalReference,
  payload,
  actorId,
}) {
  const id = eventId || `EVT-${crypto.randomUUID()}`

  const existing = await LogisticsEvent.findOne({ eventId: id }).lean()
  if (existing) {
    return { deduplicated: true, event: existing }
  }

  const event = await LogisticsEvent.create({
    eventId: id,
    shipmentId,
    transportLegId,
    eventSource,
    eventCategory,
    eventTimestamp: eventTimestamp ? new Date(eventTimestamp) : new Date(),
    organizationId,
    externalReference,
    payload,
    processingStatus: 'PROCESSED',
  })

  if (shipmentId) {
    await ShipmentEvent.create({
      shipmentId,
      transportLegId,
      organizationId,
      type: eventCategory,
      description: `[${eventSource}] ${eventCategory}${externalReference ? ` (${externalReference})` : ''}`,
      actorId,
      metadata: { unifiedEventId: id, externalReference, payload },
    })
  }

  return { deduplicated: false, event }
}
