import { Shipment } from '../models/Shipment.js'
import { User } from '../models/User.js'
import mongoose from 'mongoose'
import { verifyToken } from '../utils/jwt.js'
import { addLocationPing } from '../services/shipmentService.js'

export function registerSocketHandlers(io) {
  io.use(async (socket, next) => {
    try {
      const decoded = verifyToken(socket.handshake.auth?.token)
      const user = await User.findById(decoded.sub).select('role').lean()
      if (!user) return next(new Error('Unauthorized'))
      socket.data.userId = String(user._id)
      socket.data.role = user.role
      next()
    } catch { next(new Error('Unauthorized')) }
  })
  io.on('connection', (socket) => {
    if (socket.data.role === 'MANAGER') socket.join('role:MANAGER')
    if (socket.data.userId) {
      console.log(`[SOCKET] User ${socket.data.userId} joined room user:${socket.data.userId} (Role: ${socket.data.role})`)
      socket.join(`user:${socket.data.userId}`)
    } else {
      console.log('[SOCKET] User connected without ID (Guest?)')
    }

    socket.on('join:shipment', async (payload, ack) => {
      try {
        const shipmentId = payload?.shipmentId
        if (!mongoose.isValidObjectId(shipmentId)) throw new Error('Invalid shipment')
        const shipment = await Shipment.findById(shipmentId).select('customerId assignedDriverId').lean()
        const allowed = shipment && (socket.data.role === 'MANAGER' ||
          String(shipment.customerId) === socket.data.userId || String(shipment.assignedDriverId) === socket.data.userId)
        if (!allowed) throw new Error('Forbidden')
        await socket.join('shipment:' + shipmentId)
        if (typeof ack === 'function') ack({ ok: true })
      } catch (error) { if (typeof ack === 'function') ack({ ok: false, error: error.message }) }
    })
    socket.on('leave:shipment', (payload) => {
      if (payload?.shipmentId) socket.leave('shipment:' + payload.shipmentId)
    })

    // driver:locationPing -> persist + broadcast
    socket.on('driver:locationPing', async (payload, ack) => {
      try {
        if (!socket.data.userId || socket.data.role !== 'DRIVER') {
          if (typeof ack === 'function') ack({ ok: false, error: 'Unauthorized' })
          return
        }

        const { shipmentId, lat, lng, speedKmph, heading, ts } = payload ?? {}

        const ping = await addLocationPing({
          shipmentId,
          driverId: socket.data.userId,
          lat,
          lng,
          speedKmph,
          heading,
          ts: ts ? new Date(ts) : new Date(),
        })

        io.to(`shipment:${shipmentId}`).emit('shipment:locationUpdate', {
          shipmentId,
          lat: ping.lat,
          lng: ping.lng,
          speedKmph: ping.speedKmph,
          heading: ping.heading,
          ts: ping.ts,
        })

        if (typeof ack === 'function') ack({ ok: true })
      } catch (e) {
        if (typeof ack === 'function') ack({ ok: false, error: e.message ?? 'Failed' })
      }
    })
  })
}
