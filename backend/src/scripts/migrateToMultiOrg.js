import { User } from '../models/User.js'
import { Organization } from '../models/Organization.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { Shipment } from '../models/Shipment.js'

/**
 * Backward-compatible migration:
 * Ensures all legacy users and shipments have a default Organization & OrganizationMembership.
 */
export async function runMultiOrgMigration() {
  const defaultOrgName = process.env.DEFAULT_ORG_NAME || 'JSHS Default Logistics Organization'

  let defaultOrg = await Organization.findOne({ slug: 'jshs-default-org' })
  const adminUser = await User.findOne({ role: { $in: ['ADMIN', 'MANAGER'] } }).sort({ createdAt: 1 })

  if (!defaultOrg && adminUser) {
    defaultOrg = await Organization.create({
      name: defaultOrgName,
      slug: 'jshs-default-org',
      orgType: 'LOGISTICS_SERVICE_PROVIDER',
      verificationStatus: 'VERIFIED',
      verifiedAt: new Date(),
      ownerId: adminUser._id,
      supportedTransportModes: ['ROAD', 'RAIL', 'SEA'],
      serviceRegions: ['India'],
    })
  }

  if (!defaultOrg) return { migratedUsers: 0, migratedShipments: 0 }

  const usersWithoutOrg = await User.find({ activeOrganizationId: { $exists: false } })
  let migratedUsers = 0

  for (const u of usersWithoutOrg) {
    const roleMap = {
      ADMIN: 'PLATFORM_ADMIN',
      MANAGER: 'ORG_ADMIN',
      DRIVER: 'DRIVER',
      CUSTOMER: 'EXPORTER',
    }
    const existingMem = await OrganizationMembership.findOne({
      userId: u._id,
      organizationId: defaultOrg._id,
    })
    if (!existingMem) {
      await OrganizationMembership.create({
        userId: u._id,
        organizationId: defaultOrg._id,
        orgRole: roleMap[u.role] || 'ORG_MEMBER',
        status: 'ACTIVE',
      })
    }
    u.activeOrganizationId = defaultOrg._id
    u.defaultOrganizationId = defaultOrg._id
    await u.save()
    migratedUsers++
  }

  const shipRes = await Shipment.updateMany(
    { organizationId: { $exists: false } },
    { $set: { organizationId: defaultOrg._id, geographicType: 'DOMESTIC', tradeType: 'DOMESTIC_ONLY' } }
  )

  return { migratedUsers, migratedShipments: shipRes.modifiedCount || 0 }
}
