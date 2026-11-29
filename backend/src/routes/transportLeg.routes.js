import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireShipmentAccess } from '../middleware/shipmentAuth.js'
import * as legCtrl from '../controllers/transportLegController.js'

export const transportLegRouter = Router()

transportLegRouter.use(requireAuth)

transportLegRouter.get('/:shipmentId/legs', requireShipmentAccess(), legCtrl.listLegs)
transportLegRouter.post('/:shipmentId/legs', requireShipmentAccess({ permission: 'canManageLegs' }), legCtrl.createLeg)
transportLegRouter.patch('/:shipmentId/legs/reorder', requireShipmentAccess({ permission: 'canManageLegs' }), legCtrl.reorderLegs)
transportLegRouter.patch('/:shipmentId/legs/:legId', requireShipmentAccess({ permission: 'canManageLegs' }), legCtrl.updateLeg)
transportLegRouter.patch('/:shipmentId/legs/:legId/assign', requireShipmentAccess({ permission: 'canManageLegs' }), legCtrl.assignLeg)
transportLegRouter.patch('/:shipmentId/legs/:legId/status', requireShipmentAccess(), legCtrl.updateLegStatus)
transportLegRouter.delete('/:shipmentId/legs/:legId', requireShipmentAccess({ permission: 'canManageLegs' }), legCtrl.deleteLeg)
