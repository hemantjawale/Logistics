import { haversineKm } from './geo.js'

// A fractional segment index preserves progress on sparse as well as dense routes.
export function advanceRoute(coordinates, index, distanceKm) {
  if (!Array.isArray(coordinates) || coordinates.length < 2) throw new Error('A route needs at least two points')
  const last = coordinates.length - 1
  let cursor = Math.max(0, Math.min(last, Number(index) || 0))
  let remaining = Math.max(0, distanceKm)
  while (cursor < last && remaining > 0) {
    const segment = Math.floor(cursor)
    const fraction = cursor - segment
    const [lng, lat] = coordinates[segment]
    const [nextLng, nextLat] = coordinates[segment + 1]
    const length = haversineKm({ lat, lng }, { lat: nextLat, lng: nextLng })
    const available = length * (1 - fraction)
    if (length === 0 || remaining >= available) {
      remaining -= available
      cursor = segment + 1
    } else {
      cursor += remaining / length
      remaining = 0
    }
  }
  const segment = Math.min(Math.floor(cursor), last - 1)
  const fraction = cursor - segment
  const start = coordinates[segment]
  const end = coordinates[segment + 1]
  return { index: cursor, lat: start[1] + (end[1] - start[1]) * fraction, lng: start[0] + (end[0] - start[0]) * fraction, progress: cursor === last ? 100 : Math.min(99, Math.round(cursor / last * 100)) }
}
