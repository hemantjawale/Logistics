import { Router } from 'express'
import { requireAuth } from '../middleware/auth.js'
import * as marketplaceCtrl from '../controllers/marketplaceController.js'

export const marketplaceRouter = Router()

marketplaceRouter.use(requireAuth)

marketplaceRouter.get('/partners', marketplaceCtrl.discoverPartners)
marketplaceRouter.put('/partners/profile', marketplaceCtrl.upsertMyPartnerProfile)

marketplaceRouter.get('/rfqs', marketplaceCtrl.listRFQs)
marketplaceRouter.post('/rfqs', marketplaceCtrl.createRFQ)
marketplaceRouter.get('/rfqs/:rfqId', marketplaceCtrl.getRFQ)
marketplaceRouter.post('/rfqs/:rfqId/quotations', marketplaceCtrl.submitQuotation)
marketplaceRouter.get('/rfqs/:rfqId/compare', marketplaceCtrl.compareQuotations)
marketplaceRouter.post('/rfqs/:rfqId/quotations/:quotationId/accept', marketplaceCtrl.acceptQuotation)
marketplaceRouter.post('/rfqs/:rfqId/quotations/:quotationId/counter-offer', marketplaceCtrl.counterOfferQuotation)
