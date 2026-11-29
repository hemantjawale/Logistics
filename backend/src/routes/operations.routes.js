import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireShipmentAccess } from '../middleware/shipmentAuth.js'
import * as opsCtrl from '../controllers/operationsController.js'

export const operationsRouter = Router()

operationsRouter.use(requireAuth)

// Control Tower
operationsRouter.get('/control-tower', opsCtrl.getControlTower)

// Exceptions
operationsRouter.get('/exceptions', opsCtrl.listExceptions)
operationsRouter.post('/shipments/:shipmentId/exceptions', requireShipmentAccess(), opsCtrl.createException)
operationsRouter.patch('/exceptions/:exceptionId/status', opsCtrl.updateExceptionStatus)

// Cascading Delay Management Engine
operationsRouter.post('/shipments/:shipmentId/propagate-delay', requireShipmentAccess(), opsCtrl.propagateDelay)

// Integrations & Unified Events
operationsRouter.get('/integrations', opsCtrl.listIntegrations)
operationsRouter.put('/integrations/:providerKey', opsCtrl.upsertIntegration)
operationsRouter.post('/events', opsCtrl.ingestEvent)
