import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import { requireShipmentAccess } from '../middleware/shipmentAuth.js'
import * as passportCtrl from '../controllers/passportController.js'

export const passportRouter = Router()

// Public limited QR verification (no auth required, exposes no confidential data)
passportRouter.get('/verify/:referenceId', passportCtrl.verifyPublicPassport)

// Authenticated full Digital Shipment Passport
passportRouter.get('/:shipmentId', requireAuth, requireShipmentAccess(), passportCtrl.getShipmentPassport)
