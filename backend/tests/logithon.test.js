import test from 'node:test'
import assert from 'node:assert/strict'
import { rankQuotations, rankPartners } from '../src/services/rankingService.js'

test('rankQuotations deterministically ranks lowest cost first under LOWEST_COST preset', () => {
  const quotations = [
    {
      _id: 'q1',
      quotedPrice: 300000,
      estimatedTransitDays: 5,
      partnerOrgId: {
        name: 'Fast Expensive Co',
        verificationStatus: 'VERIFIED',
        performanceMetrics: { onTimeDeliveryRate: 95, completedShipments: 50, avgRating: 4.8, totalRatings: 20 },
      },
    },
    {
      _id: 'q2',
      quotedPrice: 200000,
      estimatedTransitDays: 8,
      partnerOrgId: {
        name: 'Budget Carrier Co',
        verificationStatus: 'VERIFIED',
        performanceMetrics: { onTimeDeliveryRate: 90, completedShipments: 40, avgRating: 4.5, totalRatings: 15 },
      },
    },
  ]

  const ranked = rankQuotations(quotations, { preference: 'LOWEST_COST' })
  assert.equal(ranked.length, 2)
  assert.equal(ranked[0].quotation._id, 'q2')
  assert.equal(ranked[0].rank, 1)
  assert.ok(ranked[0].reasons.includes('Lowest quoted price'))
})

test('rankQuotations handles missing historical metrics without inventing ratings', () => {
  const quotations = [
    {
      _id: 'q-new',
      quotedPrice: 250000,
      estimatedTransitDays: 6,
      partnerOrgId: {
        name: 'New Partner Org',
        verificationStatus: 'PENDING',
        performanceMetrics: {},
      },
    },
  ]

  const ranked = rankQuotations(quotations, { preference: 'BALANCED' })
  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].breakdown.onTimeScore, null)
  assert.equal(ranked[0].breakdown.ratingScore, null)
  assert.ok(ranked[0].reasons.some((r) => r.includes('No historical on-time data yet')))
})

test('rankPartners filters out partners with insufficient capacity', () => {
  const partners = [
    {
      _id: 'p1',
      availableCapacityKg: 5000,
      organizationId: { name: 'Small Fleet', verificationStatus: 'VERIFIED' },
    },
    {
      _id: 'p2',
      availableCapacityKg: 25000,
      organizationId: { name: 'Heavy Fleet', verificationStatus: 'VERIFIED' },
    },
  ]

  const ranked = rankPartners(partners, { requiredWeightKg: 15000 })
  assert.equal(ranked.length, 1)
  assert.equal(ranked[0].partner._id, 'p2')
})
