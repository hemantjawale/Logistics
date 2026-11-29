import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext'

type Location = { shipmentId: string; lat: number; lng: number; progressPercentage?: number; ts?: string }

export function useLiveShipmentLocation(shipmentId: string | null | undefined) {
  const { socket } = useAuth()
  const [location, setLocation] = useState<Location | null>(null)
  useEffect(() => {
    if (!socket || !shipmentId) return
    const join = () => socket.emit('join:shipment', { shipmentId })
    const receive = (message: Location) => {
      if (String(message?.shipmentId) !== String(shipmentId) || !Number.isFinite(message.lat) || !Number.isFinite(message.lng)) return
      setLocation(previous => {
        if (String(previous?.shipmentId) === String(shipmentId) && previous?.ts && message.ts && Date.parse(message.ts) < Date.parse(previous.ts)) return previous
        return message
      })
    }
    join()
    socket.on('connect', join)
    socket.on('shipment:locationUpdate', receive)
    return () => {
      socket.off('connect', join)
      socket.off('shipment:locationUpdate', receive)
      socket.emit('leave:shipment', { shipmentId })
    }
  }, [socket, shipmentId])
  return location?.shipmentId === shipmentId ? location : null
}
