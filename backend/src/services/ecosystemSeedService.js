import { Organization } from '../models/Organization.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { PartnerProfile } from '../models/PartnerProfile.js'
import { User } from '../models/User.js'

const DEFAULT_PARTNERS = [
  {
    org: {
      name: 'BlueWave Global Forwarding',
      slug: 'bluewave-global-forwarding',
      orgType: 'FREIGHT_FORWARDER',
      description: 'End-to-end multimodal export freight forwarding across Indian ports and global trade corridors.',
      contactEmail: 'ops@bluewavefreight.in',
      contactPhone: '+919820112233',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['Mumbai', 'JNPT', 'Delhi', 'Chennai', 'Europe', 'Middle East', 'USA'],
      supportedModes: ['SEA', 'AIR', 'ROAD'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'HIGH_VALUE'],
      performanceMetrics: { onTimeDeliveryRate: 96, averageRating: 4.8, totalCompletedShipments: 420 },
    },
    profile: {
      headline: 'Global Multimodal Freight Forwarder (FCL / LCL / Air)',
      summary: 'Seamless port-to-port and door-to-door export consolidation with real-time milestone visibility.',
      supportedModes: ['SEA', 'AIR', 'ROAD'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'HIGH_VALUE'],
      serviceRegions: ['Mumbai', 'JNPT', 'Delhi', 'Chennai', 'Dubai', 'Rotterdam', 'Singapore'],
      availableCapacityKg: 250000,
      basePricePerKmInr: 42,
      basePricePerKgInr: 18,
      isAcceptingRfqs: true,
      certifications: ['FIATA', 'IATA', 'ISO 9001'],
    },
  },
  {
    org: {
      name: 'Apex Multimodal Freight',
      slug: 'apex-multimodal-freight',
      orgType: 'FREIGHT_FORWARDER',
      description: 'Specialized rail + sea + road export consolidator for industrial and pharma cargo.',
      contactEmail: 'desk@apexmultimodal.in',
      contactPhone: '+919820445566',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['Ahmedabad', 'Mundra', 'Pune', 'Mumbai', 'Bangalore'],
      supportedModes: ['RAIL', 'SEA', 'ROAD'],
      cargoSpecializations: ['COLD_CHAIN', 'PERISHABLE', 'BULK'],
      performanceMetrics: { onTimeDeliveryRate: 94, averageRating: 4.7, totalCompletedShipments: 315 },
    },
    profile: {
      headline: 'Rail-Sea Export Corridor & Cold-Chain Specialist',
      summary: 'Dedicated container rail rakes to Mundra & JNPT with temperature-controlled reefer support.',
      supportedModes: ['RAIL', 'SEA', 'ROAD'],
      cargoSpecializations: ['COLD_CHAIN', 'PERISHABLE', 'BULK'],
      serviceRegions: ['Ahmedabad', 'Mundra', 'Pune', 'Mumbai', 'Bangalore'],
      availableCapacityKg: 180000,
      basePricePerKmInr: 36,
      basePricePerKgInr: 15,
      isAcceptingRfqs: true,
      certifications: ['GDP Pharma', 'AEO Tier-2'],
    },
  },
  {
    org: {
      name: 'ClearPort Customs & CHA',
      slug: 'clearport-customs-cha',
      orgType: 'CUSTOMS_BROKER',
      description: 'Licensed Customs House Agent (CHA) for fast ICEGATE shipping bill filing, HS classification & port clearance.',
      contactEmail: 'clearance@clearportcha.in',
      contactPhone: '+919811223344',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['JNPT', 'Nhava Sheva', 'Mundra', 'Delhi ICD', 'Chennai'],
      supportedModes: ['SEA', 'AIR', 'ROAD'],
      cargoSpecializations: ['GENERAL', 'HIGH_VALUE', 'COLD_CHAIN'],
      performanceMetrics: { onTimeDeliveryRate: 98, averageRating: 4.9, totalCompletedShipments: 890 },
    },
    profile: {
      headline: '24x7 Digital Customs Clearance & Export Documentation',
      summary: 'Automated Shipping Bill, Certificate of Origin, and Let Export Order (LEO) turnaround under 4 hours.',
      supportedModes: ['SEA', 'AIR', 'ROAD'],
      cargoSpecializations: ['GENERAL', 'HIGH_VALUE', 'COLD_CHAIN'],
      serviceRegions: ['JNPT', 'Nhava Sheva', 'Mundra', 'Delhi ICD', 'Chennai'],
      availableCapacityKg: 500000,
      basePricePerKmInr: 10,
      basePricePerKgInr: 6,
      isAcceptingRfqs: true,
      certifications: ['CBIC Licensed CHA', 'AEO Certified'],
    },
  },
  {
    org: {
      name: 'Meridian Trade Compliance',
      slug: 'meridian-trade-compliance',
      orgType: 'CUSTOMS_BROKER',
      description: 'Cross-border customs brokerage, DGFT licensing, and export incentive compliance.',
      contactEmail: 'trade@meridiancha.in',
      contactPhone: '+919811778899',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['Mumbai', 'Kolkata', 'Hyderabad', 'Bangalore'],
      supportedModes: ['AIR', 'SEA'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'HAZARDOUS'],
      performanceMetrics: { onTimeDeliveryRate: 95, averageRating: 4.6, totalCompletedShipments: 540 },
    },
    profile: {
      headline: 'Air & Sea Customs Broker + Export Compliance Desk',
      summary: 'Zero-demurrage customs clearance with digital document verification.',
      supportedModes: ['AIR', 'SEA'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'HAZARDOUS'],
      serviceRegions: ['Mumbai', 'Kolkata', 'Hyderabad', 'Bangalore'],
      availableCapacityKg: 300000,
      basePricePerKmInr: 12,
      basePricePerKgInr: 8,
      isAcceptingRfqs: true,
      certifications: ['CBIC Licensed', 'ISO 27001'],
    },
  },
  {
    org: {
      name: 'SwiftHaul Roadways',
      slug: 'swifthaul-roadways',
      orgType: 'TRANSPORTER',
      description: 'GPS-tracked FTL & LTL container trailers and express trucks connecting factories to ports.',
      contactEmail: 'dispatch@swifthaul.in',
      contactPhone: '+919845001122',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['Pune', 'Mumbai', 'JNPT', 'Surat', 'Delhi', 'Bangalore'],
      supportedModes: ['ROAD'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'BULK'],
      performanceMetrics: { onTimeDeliveryRate: 93, averageRating: 4.6, totalCompletedShipments: 1240 },
    },
    profile: {
      headline: 'First-Mile Factory-to-Port Container & FTL Transporter',
      summary: 'Live GPS telemetry, e-POD, and dedicated 20ft/40ft skeletal trailers.',
      supportedModes: ['ROAD'],
      cargoSpecializations: ['GENERAL', 'FRAGILE', 'BULK'],
      serviceRegions: ['Pune', 'Mumbai', 'JNPT', 'Surat', 'Delhi', 'Bangalore'],
      availableCapacityKg: 120000,
      basePricePerKmInr: 28,
      basePricePerKgInr: 9,
      isAcceptingRfqs: true,
      certifications: ['IBA Approved'],
    },
  },
  {
    org: {
      name: 'JNPT Port Logistics Hub',
      slug: 'jnpt-port-logistics-hub',
      orgType: 'WAREHOUSE_OPERATOR',
      description: 'Bonded export warehousing, stuffing, palletization, and container yard staging near JNPT.',
      contactEmail: 'cfs@jnptlogistics.in',
      contactPhone: '+919833556677',
      verificationStatus: 'VERIFIED',
      serviceRegions: ['JNPT', 'Navi Mumbai', 'Mumbai'],
      supportedModes: ['ROAD', 'RAIL', 'SEA'],
      cargoSpecializations: ['GENERAL', 'COLD_CHAIN', 'HIGH_VALUE'],
      performanceMetrics: { onTimeDeliveryRate: 97, averageRating: 4.8, totalCompletedShipments: 670 },
    },
    profile: {
      headline: 'Bonded CFS Warehousing & Export Container Stuffing',
      summary: '24/7 CCTV, IoT temperature monitoring, and direct port gate transfer.',
      supportedModes: ['ROAD', 'RAIL', 'SEA'],
      cargoSpecializations: ['GENERAL', 'COLD_CHAIN', 'HIGH_VALUE'],
      serviceRegions: ['JNPT', 'Navi Mumbai', 'Mumbai'],
      availableCapacityKg: 400000,
      basePricePerKmInr: 15,
      basePricePerKgInr: 5,
      isAcceptingRfqs: true,
      certifications: ['C-TPAT', 'ISO 9001'],
    },
  },
]

export async function ensureEcosystemSeeded() {
  try {
    const existingProfiles = await PartnerProfile.countDocuments()
    if (existingProfiles >= 4) return

    let owner = await User.findOne({ role: 'MANAGER' }).select('_id').lean()
    if (!owner) {
      owner = await User.findOne({}).select('_id').lean()
    }
    if (!owner) return

    for (const item of DEFAULT_PARTNERS) {
      let org = await Organization.findOne({ slug: item.org.slug })
      if (!org) {
        org = await Organization.create({ ...item.org, ownerId: owner._id })
      }
      const existingProfile = await PartnerProfile.findOne({ organizationId: org._id })
      if (!existingProfile) {
        await PartnerProfile.create({
          organizationId: org._id,
          ...item.profile,
        })
      }
    }
    // eslint-disable-next-line no-console
    console.log('[ECOSYSTEM] Verified logistics partner directory seeded.')
  } catch (err) {
    // eslint-disable-next-line no-console
    console.warn('[ECOSYSTEM] Seeding skipped/failed:', err.message)
  }
}

export async function ensureUserOrganization(user) {
  if (!user?._id) return null
  if (user.activeOrganizationId) return user.activeOrganizationId

  const existingMembership = await OrganizationMembership.findOne({
    userId: user._id,
    status: 'ACTIVE',
  }).lean()

  if (existingMembership?.organizationId) {
    await User.updateOne(
      { _id: user._id },
      { $set: { activeOrganizationId: existingMembership.organizationId, defaultOrganizationId: existingMembership.organizationId } }
    )
    user.activeOrganizationId = existingMembership.organizationId
    return existingMembership.organizationId
  }

  const orgType = user.role === 'MANAGER' ? 'LOGISTICS_SERVICE_PROVIDER' : 'EXPORTER'
  const slugBase = `${user.name || 'org'}-${String(user._id).slice(-6)}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

  const org = await Organization.create({
    name: user.legalName || `${user.name} ${user.role === 'MANAGER' ? 'Logistics' : 'Exports'}`,
    slug: slugBase,
    orgType,
    ownerId: user._id,
    contactEmail: user.email,
    contactPhone: user.phone,
    verificationStatus: 'VERIFIED',
  })

  await OrganizationMembership.create({
    organizationId: org._id,
    userId: user._id,
    orgRole: 'ORG_ADMIN',
    status: 'ACTIVE',
  })

  await User.updateOne(
    { _id: user._id },
    { $set: { activeOrganizationId: org._id, defaultOrganizationId: org._id } }
  )
  user.activeOrganizationId = org._id
  return org._id
}
