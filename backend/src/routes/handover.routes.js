import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireShipmentAccess } from '../middleware/shipmentAuth.js'
import * as handoverCtrl from '../controllers/handoverController.js'

export const handoverRouter = Router()

handoverRouter.use(requireAuth)

handoverRouter.get('/organization/my', handoverCtrl.listMyOrgHandovers)
handoverRouter.get('/:shipmentId', requireShipmentAccess(), handoverCtrl.listShipmentHandovers)
handoverRouter.post(
  '/:shipmentId',
  requireShipmentAccess({ permission: 'canInitiateHandover' }),
  handoverCtrl.scheduleHandover
)
handoverRouter.patch('/:shipmentId/:handoverId/confirm-sender', requireShipmentAccess(), handoverCtrl.confirmSender)
handoverRouter.patch('/:shipmentId/:handoverId/confirm-receiver', requireShipmentAccess(), handoverCtrl.confirmReceiver)
handoverRouter.patch('/:shipmentId/:handoverId/dispute', requireShipmentAccess(), handoverCtrl.rejectOrDispute)
handoverRouter.patch('/:shipmentId/:handoverId/resolve-dispute', requireShipmentAccess(), handoverCtrl.resolveDispute)
