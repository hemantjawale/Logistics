/**
 * Deterministic, explainable Partner & Quotation Ranking Engine.
 * Uses min-max normalization and configurable weighted scoring.
 * Never invents missing historical metrics.
 */

export const RANKING_PRESETS = {
  BALANCED: {
    price: 0.30,
    transitTime: 0.25,
    onTimeRate: 0.20,
    rating: 0.15,
    verified: 0.10,
  },
  LOWEST_COST: {
    price: 0.60,
    transitTime: 0.15,
    onTimeRate: 0.10,
    rating: 0.10,
    verified: 0.05,
  },
  FASTEST_DELIVERY: {
    price: 0.15,
    transitTime: 0.55,
    onTimeRate: 0.15,
    rating: 0.10,
    verified: 0.05,
  },
  MAX_RELIABILITY: {
    price: 0.10,
    transitTime: 0.15,
    onTimeRate: 0.40,
    rating: 0.20,
    verified: 0.15,
  },
}

function normalizeLowerBetter(value, min, max) {
  if (value == null || !Number.isFinite(value)) return 0.5
  if (max === min) return 1
  return Math.max(0, Math.min(1, (max - value) / (max - min)))
}

function normalizeHigherBetter(value, min, max) {
  if (value == null || !Number.isFinite(value)) return null // Missing data handled explicitly
  if (max === min) return 1
  return Math.max(0, Math.min(1, (value - min) / (max - min)))
}

/**
 * Ranks quotations for an RFQ deterministically with full score breakdown.
 */
export function rankQuotations(quotations, { preference = 'BALANCED', customWeights = null } = {}) {
  if (!Array.isArray(quotations) || quotations.length === 0) return []

  const weights = customWeights || RANKING_PRESETS[preference] || RANKING_PRESETS.BALANCED

  const prices = quotations.map((q) => q.quotedPrice).filter(Number.isFinite)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)

  const transits = quotations.map((q) => q.estimatedTransitDays).filter(Number.isFinite)
  const minTransit = Math.min(...transits)
  const maxTransit = Math.max(...transits)

  const scored = quotations.map((q) => {
    const org = q.partnerOrgId || {}
    const metrics = org.performanceMetrics || {}

    const priceScore = normalizeLowerBetter(q.quotedPrice, minPrice, maxPrice)
    const transitScore = normalizeLowerBetter(q.estimatedTransitDays, minTransit, maxTransit)

    // Handle missing historical data transparently without inventing values
    const hasOnTimeData = typeof metrics.onTimeDeliveryRate === 'number' && metrics.completedShipments > 0
    const onTimeScore = hasOnTimeData ? Math.max(0, Math.min(1, metrics.onTimeDeliveryRate / 100)) : null

    const hasRatingData = typeof metrics.avgRating === 'number' && metrics.totalRatings > 0
    const ratingScore = hasRatingData ? Math.max(0, Math.min(1, metrics.avgRating / 5)) : null

    const verifiedScore = org.verificationStatus === 'VERIFIED' ? 1 : 0

    // Redistribute weight proportionally if historical metrics are missing
    const activeComponents = [
      { key: 'price', weight: weights.price || 0, score: priceScore },
      { key: 'transitTime', weight: weights.transitTime || 0, score: transitScore },
      { key: 'verified', weight: weights.verified || 0, score: verifiedScore },
    ]
    if (onTimeScore !== null) activeComponents.push({ key: 'onTimeRate', weight: weights.onTimeRate || 0, score: onTimeScore })
    if (ratingScore !== null) activeComponents.push({ key: 'rating', weight: weights.rating || 0, score: ratingScore })

    const totalActiveWeight = activeComponents.reduce((acc, c) => acc + c.weight, 0) || 1
    const finalScore = activeComponents.reduce((acc, c) => acc + (c.score * (c.weight / totalActiveWeight)), 0)

    const reasons = []
    if (q.quotedPrice === minPrice) reasons.push('Lowest quoted price')
    if (q.estimatedTransitDays === minTransit) reasons.push('Fastest estimated transit')
    if (org.verificationStatus === 'VERIFIED') reasons.push('Verified organization')
    if (hasOnTimeData) reasons.push(`On-time rate: ${metrics.onTimeDeliveryRate}%`)
    else reasons.push('No historical on-time data yet (neutralized in weight)')
    if (hasRatingData) reasons.push(`Rating: ${metrics.avgRating}/5 (${metrics.totalRatings} reviews)`)

    return {
      quotation: q,
      score: Math.round(finalScore * 1000) / 10, // 0-100 scale
      preferenceUsed: preference,
      breakdown: {
        priceScore: Math.round(priceScore * 100),
        transitScore: Math.round(transitScore * 100),
        onTimeScore: onTimeScore !== null ? Math.round(onTimeScore * 100) : null,
        ratingScore: ratingScore !== null ? Math.round(ratingScore * 100) : null,
        verifiedScore: verifiedScore * 100,
      },
      reasons,
    }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored.map((item, idx) => ({ rank: idx + 1, ...item }))
}

/**
 * Ranks marketplace partner profiles against search criteria.
 */
export function rankPartners(partners, { preference = 'BALANCED', requiredWeightKg = 0 } = {}) {
  const weights = RANKING_PRESETS[preference] || RANKING_PRESETS.BALANCED

  const eligible = partners.filter((p) => {
    if (requiredWeightKg > 0 && p.availableCapacityKg < requiredWeightKg) return false
    return true
  })

  const scored = eligible.map((p) => {
    const org = p.organizationId || {}
    const metrics = org.performanceMetrics || {}

    const rateVal = p.basePricePerKgInr || p.basePricePerKmInr || null
    const hasRate = typeof rateVal === 'number' && rateVal > 0
    const hasOnTime = typeof metrics.onTimeDeliveryRate === 'number' && metrics.completedShipments > 0
    const hasRating = typeof metrics.avgRating === 'number' && metrics.totalRatings > 0
    const verifiedScore = org.verificationStatus === 'VERIFIED' ? 1 : 0

    let score = verifiedScore * (weights.verified || 0.1)
    let activeWeight = weights.verified || 0.1

    if (hasOnTime) {
      score += (metrics.onTimeDeliveryRate / 100) * (weights.onTimeRate || 0.2)
      activeWeight += weights.onTimeRate || 0.2
    }
    if (hasRating) {
      score += (metrics.avgRating / 5) * (weights.rating || 0.15)
      activeWeight += weights.rating || 0.15
    }
    if (hasRate) {
      score += 0.7 * (weights.price || 0.3)
      activeWeight += weights.price || 0.3
    }

    const normalized = activeWeight > 0 ? Math.round((score / activeWeight) * 1000) / 10 : 50

    return {
      partner: p,
      score: normalized,
      reasons: [
        org.verificationStatus === 'VERIFIED' ? 'Verified partner' : 'Unverified partner',
        hasOnTime ? `On-time: ${metrics.onTimeDeliveryRate}%` : 'No historical delivery record',
        hasRating ? `Rating: ${metrics.avgRating}/5` : 'No ratings yet',
      ],
    }
  })

  scored.sort((a, b) => b.score - a.score)
  return scored.map((item, idx) => ({ rank: idx + 1, ...item }))
}
