import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { User } from '../models/User.js'
import mongoose from 'mongoose'
import { verifyToken } from '../utils/jwt.js'
import { addLocationPing } from '../services/shipmentService.js'

export function registerSocketHandlers(io) {
  io.use(async (socket, next) => {
    try {
      const decoded = verifyToken(socket.handshake.auth?.token)
      const user = await User.findById(decoded.sub).select('role activeOrganizationId').lean()
      if (!user) return next(new Error('Unauthorized'))
      socket.data.userId = String(user._id)
      socket.data.role = user.role
      socket.data.activeOrganizationId = user.activeOrganizationId ? String(user.activeOrganizationId) : null
      next()
    } catch { next(new Error('Unauthorized')) }
  })

  io.on('connection', (socket) => {
    if (socket.data.role === 'MANAGER') socket.join('role:MANAGER')
    if (socket.data.role === 'ADMIN') socket.join('role:ADMIN')
    if (socket.data.userId) {
      socket.join(`user:${socket.data.userId}`)
    }

    // Join active organization rooms for org-level notifications
    // Register listeners synchronously: clients can emit as soon as connected.
    void OrganizationMembership.find({
        userId: socket.data.userId,
        status: 'ACTIVE',
      }).select('organizationId').lean().then(memberships => {
      if (!socket.connected) return
      for (const m of memberships) {
        socket.join(`org:${String(m.organizationId)}`)
      }
    }).catch(() => { /* non-fatal */ })

    socket.on('join:shipment', async (payload, ack) => {
      try {
        const shipmentId = payload?.shipmentId
        if (!mongoose.isValidObjectId(shipmentId)) throw new Error('Invalid shipment')
        const shipment = await Shipment.findById(shipmentId)
          .select('customerId assignedDriverId createdBy organizationId')
          .lean()
        if (!shipment) throw new Error('Shipment not found')

        const userId = socket.data.userId
        const isDirectAllowed =
          socket.data.role === 'ADMIN' ||
          (socket.data.role === 'MANAGER' && !shipment.organizationId) ||
          String(shipment.customerId) === userId ||
          String(shipment.assignedDriverId) === userId ||
          String(shipment.createdBy) === userId

        let isParticipantAllowed = false
        if (!isDirectAllowed) {
          const memberships = await OrganizationMembership.find({
            userId,
            status: 'ACTIVE',
          }).select('organizationId').lean()
          const orgIds = memberships.map((m) => m.organizationId)

          if (shipment.organizationId && orgIds.map(String).includes(String(shipment.organizationId))) {
            isParticipantAllowed = true
          } else {
            const participant = await ShipmentParticipant.findOne({
              shipmentId,
              status: 'ACTIVE',
              $or: [
                { userId },
                ...(orgIds.length > 0 ? [{ organizationId: { $in: orgIds } }] : []),
              ],
            }).select('_id').lean()
            isParticipantAllowed = Boolean(participant)
          }
        }

        if (!isDirectAllowed && !isParticipantAllowed) throw new Error('Forbidden')
        await socket.join('shipment:' + shipmentId)
        if (typeof ack === 'function') ack({ ok: true })
      } catch (error) {
        if (typeof ack === 'function') ack({ ok: false, error: error.message })
      }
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
