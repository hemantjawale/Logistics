import { useEffect, useRef, useState } from 'react'
import { Marker, type MarkerProps } from 'react-leaflet'
import L from 'leaflet'

// Move the Leaflet marker directly: React and the tile layer do not render per frame.
export default function AnimatedVehicleMarker({ position, ...props }: MarkerProps) {
  const marker = useRef<L.Marker>(null)
  const [initialPosition] = useState(position)
  const lastUpdate = useRef<number | null>(null)
  const target = L.latLng(position)
  const lat = target.lat
  const lng = target.lng

  useEffect(() => {
    const instance = marker.current
    if (!instance || !Number.isFinite(lat) || !Number.isFinite(lng)) return
    const now = performance.now()
    const duration = lastUpdate.current === null ? 0 : Math.min(2000, Math.max(200, now - lastUpdate.current))
    lastUpdate.current = now
    const start = instance.getLatLng()
    if (!duration || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      instance.setLatLng([lat, lng])
      return
    }
    let frame = 0
    const animate = (time: number) => {
      const progress = Math.min(1, (time - now) / duration)
      instance.setLatLng([start.lat + (lat - start.lat) * progress, start.lng + (lng - start.lng) * progress])
      if (progress < 1) frame = requestAnimationFrame(animate)
    }
    frame = requestAnimationFrame(animate)
    return () => cancelAnimationFrame(frame)
  }, [lat, lng])

  return <Marker {...props} ref={marker} position={initialPosition} />
}
