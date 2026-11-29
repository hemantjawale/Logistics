// Opt-in: npm -w backend run test:integration. Uses only a new, disposable database.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import dns from 'node:dns'
import { randomUUID, randomBytes, createHash } from 'node:crypto'
import mongoose from 'mongoose'
import { once } from 'node:events'
import { readdir, unlink } from 'node:fs/promises'
import { Server } from 'socket.io'
import { io as connectSocket } from 'socket.io-client'

for (const key of ['SMTP_USER', 'SMTP_PASS', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'GEMINI_API_KEY']) process.env[key] = ''
const { env } = await import('../src/config/env.js')
dns.setServers(['8.8.8.8', '1.1.1.1'])
const dbName = `ngtest_${randomUUID().replaceAll('-', '').slice(0, 24)}`
await mongoose.connect(env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 20000 })
const { default: app } = await import('../src/app.js')
const { User } = await import('../src/models/User.js')
const { Shipment } = await import('../src/models/Shipment.js')
const { hashPassword } = await import('../src/utils/password.js')
const { signToken } = await import('../src/utils/jwt.js')
const server = app.listen(process.argv.includes('--ui') ? 4000 : 0, '127.0.0.1')
await once(server, 'listening')
const { registerSocketHandlers } = await import('../src/sockets/index.js')
const io = new Server(server)
registerSocketHandlers(io)
const clients = []
const base = `http://127.0.0.1:${server.address().port}/api`
let internationalServer
let internationalMongoose
let checks = 0
async function request(method, route, token, body, status = 200) {
  const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) })
  const data = await response.json()
  assert.equal(response.status, status, `${method} ${route}: ${JSON.stringify(data)}`)
  checks++
  return data
}
try {
  const password = 'Synthetic-flow-test-123!'
  const passwordHash = await hashPassword(password)
  const manager = await User.create({ name: 'Test Manager', email: 'manager@example.invalid', phone: '9000000001', role: 'MANAGER', passwordHash })
  const managerToken = signToken({ sub: String(manager._id), role: 'MANAGER' })
  const tokens = {}
  const users = {}
  for (const [name, role] of [['customer', 'CUSTOMER'], ['other', 'CUSTOMER'], ['driver', 'DRIVER']]) {
    const email = `${name}@example.invalid`
    const registered = await request('POST', '/auth/register', null, { name, email, phone: '9000000002', password, role })
    users[name] = registered.user
    tokens[name] = registered.token
    await request('POST', '/auth/login', null, { email, password })
    await request('GET', '/auth/me', tokens[name])
  }
  const { PasswordResetToken } = await import('../src/models/PasswordResetToken.js')
  const resetToken = randomBytes(32).toString('hex')
  await PasswordResetToken.create({ userId: users.other.id, tokenHash: createHash('sha256').update(resetToken).digest('hex'), expiresAt: new Date(Date.now() + 60000) })
  await request('POST', '/auth/reset-password', null, { token: resetToken, newPassword: password + 'new' })
  await request('POST', '/auth/reset-password', null, { token: resetToken, newPassword: password }, 400)
  await request('POST', '/auth/login', null, { email: 'other@example.invalid', password: password + 'new' })
  await request('POST', '/auth/reset-password', null, { email: 'other@example.invalid', newPassword: password }, 400)
  const expiredToken = randomBytes(32).toString('hex')
  await PasswordResetToken.create({ userId: users.other.id, tokenHash: createHash('sha256').update(expiredToken).digest('hex'), expiresAt: new Date(Date.now() - 60000) })
  await request('POST', '/auth/reset-password', null, { token: expiredToken, newPassword: password }, 400)
  await request('GET', '/shipments', null, undefined, 401)
  await request('GET', '/auth/users', tokens.customer, undefined, 403)
  await request('GET', '/auth/users', managerToken)
  await request('GET', '/shipments/driver-compliance', tokens.driver)
  await request('POST', `/fleet/drivers/${users.driver.id}/approve`, managerToken, {})
  await request('POST', '/fleet/vehicles', managerToken, { plateNumber: 'FLOW-INVALID', capacityKg: -1 }, 400)
  const { vehicle } = await request('POST', '/fleet/vehicles', managerToken, { plateNumber: 'FLOW-TEST-01', capacityKg: 500, type: 'VAN' }, 201)
  await request('PATCH', `/fleet/vehicles/${vehicle._id}`, managerToken, { status: 'BROKEN_ENUM' }, 400)
  const booking = { origin: { name: 'Mumbai', lat: 19.07, lng: 72.87 }, destination: { name: 'Chennai', lat: 13.08, lng: 80.27 }, packageDetails: { weight: 10, dimensions: '30x20x10' }, consigneeName: 'Synthetic Recipient', consigneeContact: '+919000000003', paymentOption: 'PAY_LATER' }
  for (const transportMode of ['ROAD', 'RAIL', 'SEA']) for (const businessType of ['B2B', 'B2C', 'C2C']) {
    const { shipment } = await request('POST', '/customer/shipments', tokens.customer, { ...booking, transportMode, businessType }, 201)
    assert.equal(shipment.transportMode, transportMode)
    assert.equal(shipment.businessType, businessType)
    if (transportMode === 'ROAD') assert.ok(shipment.price > 0); else assert.equal(shipment.price, undefined)
    await request('GET', `/shipments/${shipment._id}`, tokens.other, undefined, 403)
    const approved = await request('POST', `/customer/approvals/${shipment._id}/approve`, managerToken, {})
    await request('POST', `/customer/approvals/${shipment._id}/approve`, managerToken, {}, 409)
    await request('POST', `/shipments/${shipment._id}/dispatch`, tokens.customer, {}, 403)
    await request('POST', `/shipments/${shipment._id}/mark-loaded`, managerToken, {}, approved.shipment.status === 'ASSIGNED' ? 200 : 400)
    await request('POST', `/shipments/${shipment._id}/verify-pod`, managerToken, {}, 400)
  }
  // A deterministic assigned road fixture avoids external routing and payment calls.
  const road = await Shipment.create({ ...booking, referenceId: 'FLOW-ROAD', createdBy: manager._id, customerId: users.customer.id, status: 'ASSIGNED', approvalStatus: 'APPROVED', assignedDriverId: users.driver.id, assignedVehicleId: vehicle._id, price: 1000 })
  await request('GET', `/shipments/${road._id}`, tokens.driver)
  await request('GET', `/shipments/${road._id}/events`, tokens.other, undefined, 403)
  await request('POST', '/drivers/earnings/withdraw', tokens.driver, { amount: -100, upiId: 'test@bank' }, 400)
  await request('POST', `/shipments/${road._id}/deliver`, tokens.driver, {}, 400)
  await request('POST', `/shipments/${road._id}/pickup`, tokens.driver, {})
  await request('POST', `/shipments/${road._id}/pickup`, tokens.driver, {}, 400)
  await request('POST', `/shipments/${road._id}/start`, tokens.other, {}, 403)
  await request('POST', `/shipments/${road._id}/start`, managerToken, {})
  await request('GET', `/shipments/${road._id}/locations`, tokens.customer)
  await request('GET', `/shipments/${road._id}/events`, tokens.customer)
  for (const name of ['customer', 'other']) {
    const socket = connectSocket(base.replace('/api', ''), { auth: { token: tokens[name] }, transports: ['websocket'], reconnection: false });
    clients.push(socket);
    await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
    const joined = await socket.timeout(5000).emitWithAck('join:shipment', { shipmentId: String(road._id) });
    assert.equal(joined.ok, name === 'customer');
  }
  const received = once(clients[0], 'shipment:locationUpdate', { signal: AbortSignal.timeout(5000) });
  io.to('shipment:' + road._id).emit('shipment:locationUpdate', { shipmentId: String(road._id), lat: 19.08, lng: 72.88 });
  assert.equal((await received)[0].lat, 19.08);
  await request('POST', `/shipments/${road._id}/deliver`, tokens.driver, {});
  await request('POST', `/shipments/${road._id}/deliver`, tokens.driver, {}, 400);
  await request('POST', `/shipments/${road._id}/pickup`, tokens.driver, {}, 400);
  const invoiceList = await request('GET', `/payments/invoices?shipmentId=${road._id}`, tokens.customer);
  assert.equal(invoiceList.invoices.length, 1);
  const invoiceId = invoiceList.invoices[0]._id;
  await request('POST', '/payments/razorpay/order', tokens.other, { invoiceId }, 403);
  await request('POST', '/payments/razorpay/order', tokens.customer, { invoiceId }, 503);
  await request('POST', '/payments/razorpay/verify', tokens.other, { invoiceId }, 403);
  await request('POST', '/payments/webhook', null, { event: 'payment.captured', payload: { invoiceId, amount: 1000 } }, 503);
  for (const route of ['/analytics/overview', '/analytics/predictive-insights', '/fleet/vehicles', '/fleet/drivers', '/shipments/fleet/positions', '/fleet-performance/fuel/analytics', '/fleet-performance/fuel/trends', '/fleet-performance/fuel/alerts', '/fleet-performance/maintenance/overview', '/fleet-performance/drivers/leaderboard', '/customer/approvals/pending', '/payments/invoices', '/payments/payouts', '/notifications', '/audit']) await request('GET', route, managerToken)
  const { notifications } = await request('GET', '/notifications', tokens.customer)
  assert.ok(notifications.length)
  await request('PATCH', `/notifications/${notifications[0]._id}/read`, tokens.other, {}, 404)
  await request('PATCH', `/notifications/${notifications[0]._id}/read`, tokens.customer, {})
  await request('POST', '/customer/payments/verify', tokens.customer, { razorpayOrderId: 'fake', razorpayPaymentId: 'fake', razorpaySignature: 'fake' }, 400)
  // Exercise the separate international service against the same disposable database.
  const internationalRequire = createRequire(new URL('../../international/server/package.json', import.meta.url))
  internationalMongoose = internationalRequire('mongoose')
  if (internationalMongoose !== mongoose) await internationalMongoose.connect(env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 15000 })
  const { default: internationalApp } = await import('../../international/server/src/app.js')
  internationalServer = internationalApp.listen(0, '127.0.0.1')
  await once(internationalServer, 'listening')
  const internationalBase = 'http://127.0.0.1:' + internationalServer.address().port + '/api'
  async function internationalRequest(method, route, token, body, status = 200) {
    const result = await fetch(internationalBase + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined })
    const data = await result.json()
    assert.equal(result.status, status, method + ' international ' + route + ': ' + JSON.stringify(data))
    checks++
    return data
  }
  const internationalUser = await internationalRequest('POST', '/auth/register', null, { name: 'Quote Tester', email: 'quote@example.invalid', password }, 201)
  await internationalRequest('POST', '/auth/login', null, { email: 'quote@example.invalid', password })
  await internationalRequest('GET', '/quotes', null, undefined, 401)
  for (const type of ['AIR', 'OCEAN', 'ROAD', 'RAIL']) {
    const quote = await internationalRequest('POST', '/quotes', internationalUser.token, { origin: 'Mumbai', destination: 'Singapore', weight: 100, type, businessType: 'B2B' }, 201)
    await internationalRequest('PATCH', '/quotes/' + quote._id, internationalUser.token, { status: 'APPROVED' }, 403)
  }
  const quoteList = await internationalRequest('GET', '/quotes', internationalUser.token)
  assert.equal(quoteList.length, 4)
  const stranger = await internationalRequest('POST', '/auth/register', null, { name: 'Other Tester', email: 'quote-other@example.invalid', password }, 201)
  assert.equal((await internationalRequest('GET', '/quotes', stranger.token)).length, 0)
  if (process.argv.includes('--ui')) { console.log('UI test server ready on port 4000; press Enter to clean up.'); process.stdin.resume(); await once(process.stdin, 'data'); process.stdin.pause(); }
  console.log(`PASS: ${checks} HTTP checks plus ownership and persistence assertions. No external messages or payments sent.`)
} finally {
  if (internationalServer) await new Promise(resolve => internationalServer.close(resolve))
  if (internationalMongoose && internationalMongoose !== mongoose) await internationalMongoose.disconnect()
  for (const socket of clients) socket.disconnect()
  await new Promise(resolve => io.close(resolve))
  const uploads = new URL('../uploads/', import.meta.url)
  for (const name of await readdir(uploads)) if (/^gen_.*_FLOW-ROAD_\d+\.pdf$/.test(name)) await unlink(new URL(name, uploads))
  assert.equal(mongoose.connection.name, dbName)
  assert.match(dbName, /^ngtest_[a-f0-9]{24}$/)
  await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
  console.log('Disposable test database removed.')
}
