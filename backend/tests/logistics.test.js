import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceRoute } from '../src/utils/routeProgress.js'
import { haversineKm } from '../src/utils/geo.js'
import { customerBookingSchema } from '../src/validation/customerBooking.js'
import { Shipment } from '../src/models/Shipment.js'
import { prepareCustomerShipment, assignShipment } from '../src/services/shipmentService.js'

const booking = {
  origin: { name: 'Mumbai', lat: 19.07, lng: 72.87 },
  destination: { name: 'Chennai', lat: 13.08, lng: 80.27 },
  packageDetails: { weight: 10, dimensions: '30x20x10' },
  consigneeName: 'Test Recipient', consigneeContact: '+919876543210',
}

test('all transport and business combinations survive validation and model persistence', () => {
  for (const transportMode of ['ROAD', 'RAIL', 'SEA']) for (const businessType of ['B2B', 'B2C', 'C2C']) {
    const data = customerBookingSchema.parse({ ...booking, transportMode, businessType })
    const shipment = new Shipment({ ...data, referenceId: 'TEST', createdBy: '507f1f77bcf86cd799439011' })
    assert.equal(shipment.validateSync(), undefined)
    assert.equal(shipment.toObject().transportMode, transportMode)
    assert.equal(shipment.toObject().businessType, businessType)
  }
})
test('legacy road booking gets compatible defaults', () => {
  const data = customerBookingSchema.parse(booking)
  assert.equal(data.transportMode, 'ROAD')
  assert.equal(data.businessType, 'B2C')
})
test('malformed coordinates, weight, mode and recipient fail before pricing or payment', () => {
  for (const patch of [{ origin: null }, { origin: { ...booking.origin, lat: 91 } }, { destination: { ...booking.destination, lng: Infinity } }, { packageDetails: { weight: -1, dimensions: '' } }, { transportMode: 'PLANE' }, { businessType: 'ANY' }, { consigneeContact: '123' }, { consigneeName: ' ' }, { pricingMode: 'CUSTOM' }]) {
    assert.equal(customerBookingSchema.safeParse({ ...booking, ...patch }).success, false)
  }
})
test('sparse route moves gradually instead of teleporting to its endpoint', () => {
  const result = advanceRoute([[0, 0], [1, 0]], 0, 1)
  assert.ok(result.lng > 0 && result.lng < 0.02)
  assert.ok(Math.abs(haversineKm({ lat: 0, lng: 0 }, result) - 1) < 0.001)
})
test('speed does not depend on route point density', () => {
  const sparse = advanceRoute([[0, 0], [1, 0]], 0, 10)
  const dense = advanceRoute([[0, 0], [0.01, 0], [0.02, 0], [1, 0]], 0, 10)
  assert.ok(Math.abs(sparse.lng - dense.lng) < 0.000001)
})
test('successive ticks preserve fractional progress', () => {
  const route = [[0, 0], [1, 0]]
  const first = advanceRoute(route, 0, 1)
  const second = advanceRoute(route, first.index, 1)
  assert.ok(Math.abs(second.lng - first.lng * 2) < 0.000001)
})
test('duplicate route points do not hang and arrival reaches 100 percent', () => {
  const result = advanceRoute([[0, 0], [0, 0], [0.01, 0]], 0, 10)
  assert.equal(result.progress, 100)
  assert.equal(result.index, 2)
  assert.equal(result.lng, 0.01)
})
test('stationary and completed routes remain stable', () => {
  assert.equal(advanceRoute([[0, 0], [1, 0]], 0, 0).lng, 0)
  assert.equal(advanceRoute([[0, 0], [1, 0]], 1, 1).lng, 1)
  assert.throws(() => advanceRoute([], 0, 1))
})

test('rail and sea requests do not invoke road pricing, payment or resource assignment', async () => {
  for (const transportMode of ['RAIL', 'SEA']) {
    const draft = await prepareCustomerShipment({ customerId: '507f1f77bcf86cd799439011', data: { ...booking, transportMode, businessType: 'B2B' } })
    assert.equal(draft.paymentOption, 'PAY_LATER')
    assert.equal(draft.approvalStatus, 'PENDING_APPROVAL')
    assert.equal(draft.price, undefined)
    assert.equal(draft.assignedVehicleId, undefined)
    assert.equal(draft.transportMode, transportMode)
  }
})

test('road assignment rejects rail bookings before any mutation or vehicle lookup', async () => {
  const originalFind = Shipment.findById
  let saved = false
  const shipment = { transportMode: 'RAIL', status: 'CREATED', save: async () => { saved = true } }
  Shipment.findById = async () => shipment
  try {
    await assert.rejects(assignShipment({ shipmentId: 'test' }), { statusCode: 400 })
    assert.equal(saved, false)
    assert.equal(shipment.status, 'CREATED')
  } finally { Shipment.findById = originalFind }
})


import { validShipmentOtp, generateOtp } from '../src/utils/otp.js'
test('shipment codes expire, cannot use missing timestamps, and require exact six digits', () => {
  const now = Date.now()
  assert.equal(validShipmentOtp('123456', '123456', new Date(now - 1000), now), true)
  for (const timestamp of [undefined, 'invalid', new Date(now - 600000), new Date(now + 1000)]) assert.equal(validShipmentOtp('123456', '123456', timestamp, now), false)
  assert.equal(validShipmentOtp('123456', '000000', new Date(now), now), false)
  assert.match(generateOtp(), /^\d{6}$/)
})
