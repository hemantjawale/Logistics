import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import { Organization } from '../src/models/Organization.js'
import { OrganizationMembership } from '../src/models/OrganizationMembership.js'
import { ShipmentParticipant } from '../src/models/ShipmentParticipant.js'
import { Shipment } from '../src/models/Shipment.js'
import { ShipmentEvent } from '../src/models/ShipmentEvent.js'
import { Document } from '../src/models/Document.js'
import { User } from '../src/models/User.js'
import { PasswordResetToken } from '../src/models/PasswordResetToken.js'
import { ShipmentTask } from '../src/models/ShipmentTask.js'

export async function testCollaborationFlows(request, { users, tokens, booking }) {
  const resetToken = randomBytes(32).toString('hex')
  await PasswordResetToken.create({ userId: users.other.id, tokenHash: createHash('sha256').update(resetToken).digest('hex'), expiresAt: new Date(Date.now() + 60000) })
  await request('POST', '/auth/reset-password', null, { email: users.other.email, newPassword: 'changed-password' }, 400)
  await request('POST', '/auth/reset-password', null, { token: resetToken, newPassword: 'changed-password' })
  await request('POST', '/auth/reset-password', null, { token: resetToken, newPassword: 'changed-password' }, 400)
  await request('POST', '/auth/login', null, { email: users.other.email, password: 'changed-password' })
  const expired = randomBytes(32).toString('hex')
  await PasswordResetToken.create({ userId: users.other.id, tokenHash: createHash('sha256').update(expired).digest('hex'), expiresAt: new Date(Date.now() - 1000) })
  await request('POST', '/auth/reset-password', null, { token: expired, newPassword: 'changed-password' }, 400)

  const sender = await Organization.create({ name: 'Synthetic exporter', orgType: 'EXPORTER', ownerId: users.customer.id })
  const receiver = await Organization.create({ name: 'Synthetic carrier', orgType: 'SHIPPING_LINE', ownerId: users.other.id })
  for (const [org, user] of [[sender, users.customer], [receiver, users.other]]) {
    await OrganizationMembership.create({ organizationId: org._id, userId: user.id, orgRole: 'ORG_ADMIN' })
    await User.updateOne({ _id: user.id }, { $set: { activeOrganizationId: org._id } })
  }
  const shipment = await Shipment.create({ ...booking, referenceId: 'CUSTODY-TEST', customerId: users.customer.id, createdBy: users.customer.id, organizationId: sender._id, currentResponsibleOrgId: sender._id, numberOfPackages: 2, status: 'IN_TRANSIT' })
  for (const [org, role] of [[sender, 'EXPORTER'], [receiver, 'CARRIER_OPERATOR']]) {
    await ShipmentParticipant.create({ shipmentId: shipment._id, organizationId: org._id, role, permissions: { canInitiateHandover: true }, isCurrentResponsible: org === sender })
  }
  const base = `/handovers/${shipment._id}`
  const taskBase = `/collaboration/${shipment._id}/tasks`
  const firstTask = await request('POST', taskBase, tokens.customer, { title: 'Inspect packaging' }, 201)
  const dependentTask = await request('POST', taskBase, tokens.customer, { title: 'Release cargo', dependsOnTaskIds: [firstTask.task._id] }, 201)
  await request('PATCH', `${taskBase}/${dependentTask.task._id}/status`, tokens.customer, { status: 'COMPLETED' }, 400)
  await request('PATCH', `${taskBase}/${firstTask.task._id}/dependencies`, tokens.customer, { dependsOnTaskIds: [dependentTask.task._id] }, 400)
  const otherShipment = await Shipment.findOne({ referenceId: 'FLOW-ROAD' })
  const foreignTask = await ShipmentTask.create({ shipmentId: otherShipment._id, createdByUserId: users.customer.id, title: 'Unrelated cargo' })
  await request('POST', taskBase, tokens.customer, { title: 'Invalid dependency', dependsOnTaskIds: [String(foreignTask._id)] }, 400)
  await request('POST', taskBase, tokens.customer, { title: 'Missing dependency', dependsOnTaskIds: ['000000000000000000000001'] }, 400)
  await request('PATCH', `${taskBase}/${firstTask.task._id}/status`, tokens.customer, { status: 'COMPLETED' })
  await request('PATCH', `${taskBase}/${dependentTask.task._id}/status`, tokens.customer, { status: 'COMPLETED' })
  await request('PATCH', `${taskBase}/${dependentTask.task._id}/dependencies`, tokens.customer, { dependsOnTaskIds: [] }, 409)
  const a = (await request('POST', taskBase, tokens.customer, { title: 'Concurrent dependency A' }, 201)).task
  const b = (await request('POST', taskBase, tokens.customer, { title: 'Concurrent dependency B' }, 201)).task
  const edits = await Promise.allSettled([
    request('PATCH', `${taskBase}/${a._id}/dependencies`, tokens.customer, { dependsOnTaskIds: [b._id] }),
    request('PATCH', `${taskBase}/${b._id}/dependencies`, tokens.customer, { dependsOnTaskIds: [a._id] }),
  ])
  assert.equal(edits.filter(result => result.status === 'fulfilled').length, 1)
  assert.match(edits.find(result => result.status === 'rejected').reason.message, /400/)
  const payload = { sendingOrgId: String(sender._id), receivingOrgId: String(receiver._id), handoverLocation: { name: 'Synthetic terminal' }, requiredDocuments: ['PACKING_LIST'] }
  await request('POST', base, tokens.other, payload, 403)
  await request('POST', base, tokens.customer, { ...payload, receivingOrgId: String(sender._id) }, 400)
  const { handover } = await request('POST', base, tokens.customer, payload, 201)
  assert.equal(handover.verificationMethod, 'AUTHENTICATED_ACKNOWLEDGEMENT')
  assert.equal(handover.verificationCode, undefined)
  await request('POST', base, tokens.customer, payload, 409)
  const route = `${base}/${handover._id}`
  const cargo = { cargoCondition: 'GOOD', actualPackageCount: 2, actualWeight: 10 }
  await request('PATCH', route + '/confirm-receiver', tokens.other, cargo, 409)
  // Body-supplied actor/organization must never override the authenticated identity.
  await request('PATCH', route + '/confirm-sender', tokens.other, { ...cargo, organizationId: sender._id, actorId: users.customer.id }, 403)
  await request('PATCH', route + '/confirm-sender', tokens.customer, cargo)
  await request('PATCH', route + '/confirm-sender', tokens.customer, cargo, 409)
  await request('PATCH', route + '/confirm-receiver', tokens.customer, cargo, 403)
  await request('PATCH', route + '/confirm-receiver', tokens.other, { ...cargo, actualPackageCount: 1 }, 409)
  await request('PATCH', route + '/confirm-receiver', tokens.other, { ...cargo, cargoCondition: 'MAJOR_DAMAGE' }, 409)
  await request('PATCH', route + '/confirm-receiver', tokens.other, cargo, 409)
  assert.equal(String((await Shipment.findById(shipment._id)).currentResponsibleOrgId), String(sender._id))
  const doc = await Document.create({ shipmentId: shipment._id, type: 'PACKING_LIST', fileName: 'synthetic.pdf', filePath: '/synthetic.pdf', status: 'VERIFIED' })
  // Concurrent receipt attempts produce one transfer and one conflict.
  const results = await Promise.allSettled([
    request('PATCH', route + '/confirm-receiver', tokens.other, cargo),
    request('PATCH', route + '/confirm-receiver', tokens.other, cargo),
  ])
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  assert.equal(results.filter(r => r.status === 'rejected').length, 1)
  assert.match(results.find(r => r.status === 'rejected').reason.message, /409/)
  assert.equal(String((await Shipment.findById(shipment._id)).currentResponsibleOrgId), String(receiver._id))
  assert.equal(await ShipmentEvent.countDocuments({ shipmentId: shipment._id, type: 'HANDOVER_COMPLETED' }), 1)
  assert.equal(await ShipmentParticipant.countDocuments({ shipmentId: shipment._id, isCurrentResponsible: true }), 1)
  await request('PATCH', route + '/dispute', tokens.other, { reason: 'late mutation' }, 409)
  await request('GET', base, tokens.driver, undefined, 403)
  const { handovers } = await request('GET', base, tokens.other)
  assert.equal(handovers[0].documentsVerified, true)
  assert.deepEqual(handovers[0].providedDocuments, [String(doc._id)])

  const reverse = { sendingOrgId: String(receiver._id), receivingOrgId: String(sender._id), handoverLocation: { name: 'Return terminal' } }
  const second = await request('POST', base, tokens.other, reverse, 201)
  const secondRoute = `${base}/${second.handover._id}`
  await request('PATCH', secondRoute + '/dispute', tokens.customer, { action: 'REJECTED', reason: 'Cargo cannot be accepted' })
  await request('PATCH', secondRoute + '/confirm-sender', tokens.other, cargo, 409)
  assert.equal(String((await Shipment.findById(shipment._id)).currentResponsibleOrgId), String(receiver._id))
  const third = await request('POST', base, tokens.other, reverse, 201)
  const thirdRoute = `${base}/${third.handover._id}`
  await request('PATCH', thirdRoute + '/dispute', tokens.customer, { action: 'DISPUTED', reason: 'Packaging requires inspection' })
  await request('PATCH', thirdRoute + '/confirm-sender', tokens.other, cargo, 409)
  await request('PATCH', thirdRoute + '/resolve-dispute', tokens.customer, { resolution: 'Attempted by receiver' }, 403)
  await request('PATCH', thirdRoute + '/resolve-dispute', tokens.other, { resolution: 'Repack cargo and schedule a new handover' })
  await request('PATCH', thirdRoute + '/resolve-dispute', tokens.other, { resolution: 'Duplicate' }, 409)
  assert.equal(String((await Shipment.findById(shipment._id)).currentResponsibleOrgId), String(receiver._id))
}
