import * as controlTowerService from '../services/controlTowerService.js'
import * as exceptionService from '../services/exceptionService.js'
import * as delayPropagationService from '../services/delayPropagationService.js'
import * as integrationService from '../services/integrationService.js'

// Control Tower
export async function getControlTower(req, res) {
  const data = await controlTowerService.getControlTowerOverview({
    user: req.user,
    activeOrganizationId: req.activeOrganizationId,
    filters: req.query,
  })
  res.json(data)
}

// Exceptions
export async function listExceptions(req, res) {
  const exceptions = await exceptionService.listExceptions({
    ...req.query,
    organizationId: req.query.organizationId || (req.user.role === 'ADMIN' ? undefined : req.activeOrganizationId),
  })
  res.json({ exceptions })
}

export async function createException(req, res) {
  const exception = await exceptionService.createException({
    shipmentId: req.params.shipmentId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    data: req.body,
  })
  res.status(201).json({ exception })
}

export async function updateExceptionStatus(req, res) {
  const exception = await exceptionService.updateExceptionStatus({
    exceptionId: req.params.exceptionId,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
    ...req.body,
  })
  res.json({ exception })
}

// Cascading Delay Engine
export async function propagateDelay(req, res) {
  const { delayedLegId, delayMinutes, reason } = req.body
  const result = await delayPropagationService.propagateLegDelay({
    shipmentId: req.params.shipmentId,
    delayedLegId,
    delayMinutes,
    reason,
    actorId: req.user._id,
    organizationId: req.activeOrganizationId,
  })
  res.json(result)
}

// Integrations & Unified Logistics Events
export async function listIntegrations(req, res) {
  const integrations = await integrationService.listIntegrations(req.activeOrganizationId)
  res.json({ integrations })
}

export async function upsertIntegration(req, res) {
  if (!req.activeOrganizationId) {
    return res.status(400).json({ error: { message: 'Active organization required' } })
  }
  const config = await integrationService.upsertIntegrationConfig({
    organizationId: req.activeOrganizationId,
    actorId: req.user._id,
    providerKey: req.params.providerKey,
    data: req.body,
  })
  res.json({ config })
}

export async function ingestEvent(req, res) {
  const result = await integrationService.ingestUnifiedLogisticsEvent({
    ...req.body,
    organizationId: req.body.organizationId || req.activeOrganizationId,
    actorId: req.user._id,
  })
  res.status(result.deduplicated ? 200 : 201).json(result)
}
