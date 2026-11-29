import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { connectDb } from '../config/db.js'
import { User } from '../models/User.js'
import { Organization } from '../models/Organization.js'
import { OrganizationMembership } from '../models/OrganizationMembership.js'
import { PartnerProfile } from '../models/PartnerProfile.js'
import { Shipment } from '../models/Shipment.js'
import { ShipmentParticipant } from '../models/ShipmentParticipant.js'
import { TransportLeg } from '../models/TransportLeg.js'
import { ShipmentTask } from '../models/ShipmentTask.js'
import { ShipmentApproval } from '../models/ShipmentApproval.js'
import { ShipmentHandover } from '../models/ShipmentHandover.js'
import { ShipmentMessage } from '../models/ShipmentMessage.js'
import { ShipmentEvent } from '../models/ShipmentEvent.js'
import { Document } from '../models/Document.js'
import { RFQ } from '../models/RFQ.js'
import { PartnerQuotation } from '../models/PartnerQuotation.js'
import { Vehicle } from '../models/Vehicle.js'

const DEMO_PASSWORD = 'DemoPassword@2026'

async function upsertDemoUser({ name, email, phone, role, driverApprovalStatus = 'APPROVED' }) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10)
  return User.findOneAndUpdate(
    { email: email.toLowerCase() },
    {
      $setOnInsert: {
        name,
        email: email.toLowerCase(),
        phone,
        passwordHash,
        role,
        driverApprovalStatus,
        onboardingStatus: 'VERIFIED',
        bgVerificationStatus: 'VERIFIED',
        otpVerified: true,
        performanceRating: 4.8,
      },
    },
    { new: true, upsert: true }
  )
}

async function upsertDemoOrg({ name, slug, orgType, ownerId, serviceRegions, supportedTransportModes, cargoSpecializations, metrics }) {
  const org = await Organization.findOneAndUpdate(
    { slug },
    {
      $setOnInsert: {
        name,
        slug,
        orgType,
        ownerId,
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
        contactEmail: `ops@${slug}.example.com`,
        contactPhone: '+91-9000000000',
        serviceRegions,
        supportedTransportModes,
        cargoSpecializations,
        performanceMetrics: metrics || {
          totalShipments: 120,
          completedShipments: 114,
          onTimeDeliveryRate: 95,
          avgRating: 4.7,
          totalRatings: 42,
          handoverAcceptanceRate: 98,
          lastUpdatedAt: new Date(),
        },
        isActive: true,
      },
    },
    { new: true, upsert: true }
  )

  await OrganizationMembership.findOneAndUpdate(
    { userId: ownerId, organizationId: org._id },
    {
      $setOnInsert: {
        userId: ownerId,
        organizationId: org._id,
        orgRole: 'ORG_ADMIN',
        status: 'ACTIVE',
        permissions: {
          canManageMembers: true,
          canManageSettings: true,
          canCreateShipments: true,
          canAssignDrivers: true,
          canManageFleet: true,
          canViewFinancials: true,
          canApproveDocuments: true,
          canManageHandovers: true,
          canViewAnalytics: true,
          canManageIntegrations: true,
        },
      },
    },
    { upsert: true }
  )

  await User.findByIdAndUpdate(ownerId, { activeOrganizationId: org._id, defaultOrganizationId: org._id })
  return org
}

export async function seedLogithonDemo() {
  console.log('Seeding LogiTHON 2026 Mumbai -> Dubai Multimodal Demonstration...')

  // 1. Create synthetic demonstration users
  const exporterUser = await upsertDemoUser({
    name: 'Aarav Mehta (Exporter)',
    email: 'exporter@logithon.demo',
    phone: '+919820000001',
    role: 'CUSTOMER',
  })
  const forwarderUser = await upsertDemoUser({
    name: 'Priya Nair (Freight Forwarder)',
    email: 'forwarder@logithon.demo',
    phone: '+919820000002',
    role: 'MANAGER',
  })
  const customsUser = await upsertDemoUser({
    name: 'Vikram Deshmukh (Customs Broker)',
    email: 'customs@logithon.demo',
    phone: '+919820000003',
    role: 'MANAGER',
  })
  const transporterUser = await upsertDemoUser({
    name: 'Suresh Kulkarni (Transporter)',
    email: 'transporter@logithon.demo',
    phone: '+919820000004',
    role: 'MANAGER',
  })
  const driverUser = await upsertDemoUser({
    name: 'Ramesh Patil (Driver)',
    email: 'driver@logithon.demo',
    phone: '+919820000005',
    role: 'DRIVER',
  })
  const carrierUser = await upsertDemoUser({
    name: 'Capt. Tariq Al-Mansoor (Carrier)',
    email: 'carrier@logithon.demo',
    phone: '+971500000006',
    role: 'MANAGER',
  })
  const warehouseUser = await upsertDemoUser({
    name: 'Fatima Hassan (Warehouse)',
    email: 'warehouse@logithon.demo',
    phone: '+971500000007',
    role: 'MANAGER',
  })
  const consigneeUser = await upsertDemoUser({
    name: 'Zaid Al-Noor (Consignee)',
    email: 'consignee@logithon.demo',
    phone: '+971500000008',
    role: 'CUSTOMER',
  })
  const adminUser = await upsertDemoUser({
    name: 'LogiOS Platform Admin',
    email: 'admin@logithon.demo',
    phone: '+919820000009',
    role: 'ADMIN',
  })

  // 2. Create independent demonstration organizations
  const exporterOrg = await upsertDemoOrg({
    name: 'Bhiwandi Textile Exports Pvt Ltd',
    slug: 'bhiwandi-textile-exports',
    orgType: 'EXPORTER',
    ownerId: exporterUser._id,
    serviceRegions: ['Maharashtra', 'India', 'UAE'],
    supportedTransportModes: ['ROAD', 'SEA'],
    cargoSpecializations: ['GENERAL'],
  })
  const forwarderOrg = await upsertDemoOrg({
    name: 'Apex Global Forwarding Ltd',
    slug: 'apex-global-forwarding',
    orgType: 'FREIGHT_FORWARDER',
    ownerId: forwarderUser._id,
    serviceRegions: ['India', 'Middle East', 'UAE'],
    supportedTransportModes: ['ROAD', 'RAIL', 'SEA', 'AIR'],
    cargoSpecializations: ['GENERAL', 'HIGH_VALUE'],
  })
  const forwarderAltOrg = await upsertDemoOrg({
    name: 'Meridian Sea-Air Logistics',
    slug: 'meridian-sea-air',
    orgType: 'FREIGHT_FORWARDER',
    ownerId: adminUser._id,
    serviceRegions: ['India', 'UAE'],
    supportedTransportModes: ['ROAD', 'SEA', 'AIR'],
    cargoSpecializations: ['GENERAL'],
    metrics: {
      totalShipments: 85,
      completedShipments: 76,
      onTimeDeliveryRate: 88,
      avgRating: 4.3,
      totalRatings: 28,
      handoverAcceptanceRate: 92,
      lastUpdatedAt: new Date(),
    },
  })
  const customsOrg = await upsertDemoOrg({
    name: 'ClearPort Customs Solutions',
    slug: 'clearport-customs',
    orgType: 'CUSTOMS_BROKER',
    ownerId: customsUser._id,
    serviceRegions: ['JNPA', 'Mumbai', 'Dubai'],
    supportedTransportModes: ['SEA', 'AIR'],
    cargoSpecializations: ['GENERAL'],
  })
  const transporterOrg = await upsertDemoOrg({
    name: 'Sahyadri Roadways Pvt Ltd',
    slug: 'sahyadri-roadways',
    orgType: 'TRANSPORTER',
    ownerId: transporterUser._id,
    serviceRegions: ['Mumbai', 'Bhiwandi', 'JNPA', 'Pune'],
    supportedTransportModes: ['ROAD'],
    cargoSpecializations: ['GENERAL', 'BULK'],
  })
  const carrierOrg = await upsertDemoOrg({
    name: 'Arabian Sea Container Lines',
    slug: 'arabian-sea-lines',
    orgType: 'SHIPPING_LINE',
    ownerId: carrierUser._id,
    serviceRegions: ['JNPA', 'Jebel Ali', 'Dubai'],
    supportedTransportModes: ['SEA'],
    cargoSpecializations: ['GENERAL', 'COLD_CHAIN'],
  })
  const warehouseOrg = await upsertDemoOrg({
    name: 'Jebel Ali Logistics Hub',
    slug: 'jebel-ali-hub',
    orgType: 'WAREHOUSE_OPERATOR',
    ownerId: warehouseUser._id,
    serviceRegions: ['Dubai', 'Jebel Ali', 'UAE'],
    supportedTransportModes: ['ROAD'],
    cargoSpecializations: ['GENERAL'],
  })
  const consigneeOrg = await upsertDemoOrg({
    name: 'Al-Noor Textiles LLC',
    slug: 'al-noor-textiles-dubai',
    orgType: 'IMPORTER',
    ownerId: consigneeUser._id,
    serviceRegions: ['Dubai', 'UAE'],
    supportedTransportModes: ['ROAD'],
    cargoSpecializations: ['GENERAL'],
  })

  // Link driver to transporter org
  await OrganizationMembership.findOneAndUpdate(
    { userId: driverUser._id, organizationId: transporterOrg._id },
    {
      $setOnInsert: {
        userId: driverUser._id,
        organizationId: transporterOrg._id,
        orgRole: 'DRIVER',
        status: 'ACTIVE',
      },
    },
    { upsert: true }
  )
  await User.findByIdAndUpdate(driverUser._id, { activeOrganizationId: transporterOrg._id })

  // 3. Create Partner Profiles for Marketplace Discovery
  for (const org of [forwarderOrg, forwarderAltOrg, customsOrg, transporterOrg, carrierOrg, warehouseOrg]) {
    await PartnerProfile.findOneAndUpdate(
      { organizationId: org._id },
      {
        $setOnInsert: {
          organizationId: org._id,
          headline: `${org.name} — Verified ${org.orgType.replace(/_/g, ' ')}`,
          supportedModes: org.supportedTransportModes,
          cargoSpecializations: org.cargoSpecializations,
          serviceRegions: org.serviceRegions,
          availableCapacityKg: 80000,
          basePricePerKgInr: 45,
          isAcceptingRfqs: true,
        },
      },
      { upsert: true }
    )
  }

  // 4. Create Demo Vehicle for Leg 1
  const demoVehicle = await Vehicle.findOneAndUpdate(
    { plateNumber: 'MH-04-LG-2026' },
    {
      $setOnInsert: {
        plateNumber: 'MH-04-LG-2026',
        model: 'Tata Prima 4028.S',
        type: 'TRUCK_LG',
        capacityKg: 25000,
        fuelType: 'DIESEL',
        status: 'IN_USE',
        assignedDriverId: driverUser._id,
      },
    },
    { new: true, upsert: true }
  )

  // 5. Create Mumbai -> Dubai Multimodal Shipment
  const existingShipment = await Shipment.findOne({ referenceId: 'EXP-MUM-DXB-2026' })
  if (existingShipment) {
    console.log('Demo shipment EXP-MUM-DXB-2026 already exists. Skipping duplicate creation.')
    return { shipment: existingShipment }
  }

  const now = Date.now()
  const hour = 3600 * 1000
  const day = 24 * hour

  const shipment = await Shipment.create({
    referenceId: 'EXP-MUM-DXB-2026',
    organizationId: exporterOrg._id,
    currentResponsibleOrgId: transporterOrg._id,
    createdBy: exporterUser._id,
    createdByRole: 'CUSTOMER',
    customerId: exporterUser._id,
    assignedDriverId: driverUser._id,
    assignedVehicleId: demoVehicle._id,

    geographicType: 'INTERNATIONAL',
    tradeType: 'EXPORT',
    businessType: 'B2B',
    transportMode: 'SEA',
    deliveryClassification: 'STANDARD',
    freightType: 'FCL',
    cargoHandling: 'GENERAL',
    shipmentType: 'KAPDA',
    cargoDescription: '420 Bales of Dyed Cotton & Linen Textile Fabrics',
    cargoCategory: 'TEXTILES',
    numberOfPackages: 420,
    shipmentPriority: 'HIGH',

    origin: { name: 'Bhiwandi Textile Park, Mumbai', lat: 19.2813, lng: 73.0483 },
    destination: { name: 'Al-Noor Textiles Warehouse, Al Quoz, Dubai', lat: 25.1372, lng: 55.2286 },
    originCountry: 'India',
    destinationCountry: 'United Arab Emirates',
    hsCode: '5208.32',
    incoterms: 'CIF',
    declaredValue: 4850000,
    declaredValueCurrency: 'INR',
    packageDetails: { weight: 18500, dimensions: '40ft High Cube Container' },
    containerInfo: { containerNumber: 'ASCU-482910-4', containerType: '40HC', sealNumber: 'IN-JNPA-9921' },

    status: 'IN_TRANSIT',
    isMultiLeg: true,
    totalLegs: 4,
    currentLegNumber: 1,
    totalEstimatedCost: 285000,
    price: 285000,
    paymentOption: 'PAY_LATER',
    paymentStatus: 'PENDING',
    progressPercentage: 22,
    currentLocation: { lat: 19.0760, lng: 72.9500, updatedAt: new Date() },
    eta: new Date(now + 7 * day),
    predictedEta: new Date(now + 7 * day),
    estimatedDeliveryDate: new Date(now + 7 * day),
  })

  // 6. Add all 8 Stakeholder Participants
  const participantConfigs = [
    { organizationId: exporterOrg._id, userId: exporterUser._id, role: 'EXPORTER', isCurrentResponsible: false },
    { organizationId: forwarderOrg._id, userId: forwarderUser._id, role: 'FREIGHT_FORWARDER', isCurrentResponsible: false },
    { organizationId: customsOrg._id, userId: customsUser._id, role: 'CUSTOMS_BROKER', isCurrentResponsible: false },
    { organizationId: transporterOrg._id, userId: transporterUser._id, role: 'TRANSPORTER', isCurrentResponsible: true },
    { userId: driverUser._id, role: 'DRIVER', isCurrentResponsible: false },
    { organizationId: carrierOrg._id, userId: carrierUser._id, role: 'CARRIER_OPERATOR', isCurrentResponsible: false },
    { organizationId: warehouseOrg._id, userId: warehouseUser._id, role: 'WAREHOUSE_OPERATOR', isCurrentResponsible: false },
    { organizationId: consigneeOrg._id, userId: consigneeUser._id, role: 'CONSIGNEE', isCurrentResponsible: false },
  ]

  for (const p of participantConfigs) {
    await ShipmentParticipant.create({
      shipmentId: shipment._id,
      ...p,
      status: 'ACTIVE',
      invitedBy: exporterUser._id,
      joinedAt: new Date(),
      permissions: {
        canEditShipment: ['EXPORTER', 'FREIGHT_FORWARDER'].includes(p.role),
        canUploadDocuments: p.role !== 'CONSIGNEE',
        canApproveDocuments: ['EXPORTER', 'FREIGHT_FORWARDER', 'CUSTOMS_BROKER'].includes(p.role),
        canCreateTasks: p.role !== 'DRIVER' && p.role !== 'CONSIGNEE',
        canAssignTasks: ['EXPORTER', 'FREIGHT_FORWARDER'].includes(p.role),
        canViewFinancials: ['EXPORTER', 'FREIGHT_FORWARDER'].includes(p.role),
        canManageLegs: p.role === 'FREIGHT_FORWARDER',
        canInitiateHandover: ['TRANSPORTER', 'WAREHOUSE_OPERATOR', 'CARRIER_OPERATOR', 'FREIGHT_FORWARDER'].includes(p.role),
        canSendMessages: true,
      },
    })
  }

  // 7. Create 4 Multimodal Transport Legs
  const leg1 = await TransportLeg.create({
    shipmentId: shipment._id,
    sequenceNumber: 1,
    transportMode: 'ROAD',
    origin: { name: 'Bhiwandi Textile Park, Mumbai', lat: 19.2813, lng: 73.0483, city: 'Mumbai', country: 'India' },
    destination: { name: 'JNPA Nhava Sheva Port Terminal', lat: 18.9499, lng: 72.9512, city: 'Navi Mumbai', country: 'India', portCode: 'INNSA' },
    assignedOrganizationId: transporterOrg._id,
    assignedVehicleId: demoVehicle._id,
    assignedDriverId: driverUser._id,
    plannedDeparture: new Date(now - 2 * hour),
    actualDeparture: new Date(now - 2 * hour),
    plannedArrival: new Date(now + 1 * hour),
    estimatedArrival: new Date(now + 1 * hour),
    distanceKm: 58,
    estimatedDurationHrs: 3,
    estimatedCost: 18000,
    requiredDocuments: ['E_WAY_BILL', 'TRIP_SHEET', 'PACKING_LIST'],
    status: 'IN_TRANSIT',
    trackingSource: 'SIMULATED',
    currentLocation: { lat: 19.0760, lng: 72.9500, updatedAt: new Date() },
  })

  const leg2 = await TransportLeg.create({
    shipmentId: shipment._id,
    sequenceNumber: 2,
    transportMode: 'SEA',
    origin: { name: 'JNPA Nhava Sheva Port Terminal', lat: 18.9499, lng: 72.9512, portCode: 'INNSA', country: 'India' },
    destination: { name: 'Jebel Ali Port, Dubai', lat: 24.9857, lng: 55.0273, portCode: 'AEJEA', country: 'UAE' },
    assignedOrganizationId: carrierOrg._id,
    carrierName: 'Arabian Sea Container Lines',
    vesselName: 'MV Arabian Pearl',
    voyageNumber: 'V-2026-114',
    containerNumber: 'ASCU-482910-4',
    plannedDeparture: new Date(now + 3 * hour),
    cutoffTime: new Date(now + 2 * hour),
    plannedArrival: new Date(now + 5 * day),
    estimatedArrival: new Date(now + 5 * day),
    distanceKm: 1930,
    estimatedDurationHrs: 117,
    estimatedCost: 215000,
    requiredDocuments: ['BILL_OF_LADING', 'COMMERCIAL_INVOICE', 'SHIPPING_BILL', 'CERTIFICATE_OF_ORIGIN'],
    status: 'ASSIGNED',
    previousLegId: leg1._id,
    dependsOnLegIds: [leg1._id],
    trackingSource: 'CARRIER_API',
  })

  const leg3 = await TransportLeg.create({
    shipmentId: shipment._id,
    sequenceNumber: 3,
    transportMode: 'ROAD',
    origin: { name: 'Jebel Ali Port, Dubai', lat: 24.9857, lng: 55.0273, portCode: 'AEJEA', country: 'UAE' },
    destination: { name: 'Jebel Ali Logistics Hub Warehouse', lat: 24.9600, lng: 55.0800, country: 'UAE' },
    assignedOrganizationId: warehouseOrg._id,
    plannedDeparture: new Date(now + 5.5 * day),
    plannedArrival: new Date(now + 5.7 * day),
    estimatedArrival: new Date(now + 5.7 * day),
    distanceKm: 18,
    estimatedDurationHrs: 1.5,
    estimatedCost: 22000,
    requiredDocuments: ['BILL_OF_ENTRY', 'WAREHOUSE_RECEIPT'],
    status: 'PLANNED',
    previousLegId: leg2._id,
    dependsOnLegIds: [leg2._id],
  })

  const leg4 = await TransportLeg.create({
    shipmentId: shipment._id,
    sequenceNumber: 4,
    transportMode: 'ROAD',
    origin: { name: 'Jebel Ali Logistics Hub Warehouse', lat: 24.9600, lng: 55.0800, country: 'UAE' },
    destination: { name: 'Al-Noor Textiles Warehouse, Al Quoz, Dubai', lat: 25.1372, lng: 55.2286, country: 'UAE' },
    assignedOrganizationId: warehouseOrg._id,
    plannedDeparture: new Date(now + 6.2 * day),
    plannedArrival: new Date(now + 6.5 * day),
    estimatedArrival: new Date(now + 6.5 * day),
    distanceKm: 28,
    estimatedDurationHrs: 1.5,
    estimatedCost: 30000,
    requiredDocuments: ['POD', 'DELIVERY_RECEIPT'],
    status: 'PLANNED',
    previousLegId: leg3._id,
    dependsOnLegIds: [leg3._id],
  })

  // 8. Create RFQ & Quotations (demonstrating Marketplace comparison)
  const rfq = await RFQ.create({
    referenceId: 'RFQ-MUM-DXB-01',
    shipmentId: shipment._id,
    requesterOrgId: exporterOrg._id,
    requesterUserId: exporterUser._id,
    title: 'Mumbai (Bhiwandi) to Dubai (Jebel Ali / Al Quoz) — 40HC Textile Container',
    origin: { name: 'Bhiwandi, Mumbai', city: 'Mumbai', country: 'India' },
    destination: { name: 'Al Quoz, Dubai', city: 'Dubai', country: 'UAE' },
    cargoCategory: 'KAPDA',
    weightKg: 18500,
    numberOfPackages: 420,
    transportModes: ['ROAD', 'SEA'],
    submissionDeadline: new Date(now + 2 * day),
    status: 'AWARDED',
    awardedPartnerOrgId: forwarderOrg._id,
    awardedAt: new Date(),
  })

  const winningQuote = await PartnerQuotation.create({
    rfqId: rfq._id,
    partnerOrgId: forwarderOrg._id,
    submittedByUserId: forwarderUser._id,
    quotedPrice: 285000,
    currency: 'INR',
    estimatedTransitDays: 7,
    availableCapacityKg: 25000,
    includedServices: ['First-mile Road', 'JNPA Export Customs', 'Ocean Freight 40HC', 'Dubai Last-mile'],
    validUntil: new Date(now + 10 * day),
    status: 'ACCEPTED',
    decidedByUserId: exporterUser._id,
    decidedAt: new Date(),
  })
  rfq.awardedQuotationId = winningQuote._id
  await rfq.save()

  await PartnerQuotation.create({
    rfqId: rfq._id,
    partnerOrgId: forwarderAltOrg._id,
    submittedByUserId: adminUser._id,
    quotedPrice: 312000,
    currency: 'INR',
    estimatedTransitDays: 8.5,
    availableCapacityKg: 25000,
    includedServices: ['First-mile Road', 'Ocean Freight 40HC'],
    validUntil: new Date(now + 10 * day),
    status: 'REJECTED',
    rejectionReason: 'Higher cost and longer transit time',
  })

  // 9. Create Tasks, Approvals, Documents, Scheduled Handover, and Collaboration Messages
  const docTask = await ShipmentTask.create({
    shipmentId: shipment._id,
    transportLegId: leg2._id,
    title: 'Verify Export Shipping Bill & Commercial Invoice for JNPA Gate-In',
    description: 'Customs broker must verify HS Code 5208.32 and export invoice before vessel cutoff.',
    category: 'CUSTOMS_CLEARANCE',
    priority: 'HIGH',
    createdByUserId: forwarderUser._id,
    createdByOrgId: forwarderOrg._id,
    assignedToUserId: customsUser._id,
    assignedToOrgId: customsOrg._id,
    status: 'IN_PROGRESS',
    deadline: new Date(now + 1.5 * hour),
    isBlocking: true,
  })

  await ShipmentTask.create({
    shipmentId: shipment._id,
    transportLegId: leg2._id,
    title: 'Confirm JNPA Port Gate-In & Container Handover',
    description: 'Receive container ASCU-482910-4 from Sahyadri Roadways at JNPA terminal.',
    category: 'HANDOVER',
    priority: 'HIGH',
    createdByUserId: forwarderUser._id,
    createdByOrgId: forwarderOrg._id,
    assignedToUserId: carrierUser._id,
    assignedToOrgId: carrierOrg._id,
    status: 'PENDING',
    deadline: new Date(now + 2 * hour),
    dependsOnTaskIds: [docTask._id],
    isBlocking: true,
  })

  await ShipmentApproval.create({
    shipmentId: shipment._id,
    transportLegId: leg2._id,
    approvalType: 'CUSTOMS_READINESS',
    title: 'Export Customs Readiness Sign-off (JNPA)',
    description: 'Approve export customs dossier prior to vessel loading.',
    requestedByUserId: forwarderUser._id,
    requestedByOrgId: forwarderOrg._id,
    approverUserId: customsUser._id,
    approverOrgId: customsOrg._id,
    deadline: new Date(now + 2 * hour),
    status: 'PENDING',
    relatedTaskId: docTask._id,
  })

  await ShipmentHandover.create({
    shipmentId: shipment._id,
    fromLegId: leg1._id,
    toLegId: leg2._id,
    sendingOrgId: transporterOrg._id,
    receivingOrgId: carrierOrg._id,
    sendingRepUserId: driverUser._id,
    receivingRepUserId: carrierUser._id,
    handoverLocation: { name: 'JNPA Nhava Sheva Port Gate 3', lat: 18.9499, lng: 72.9512 },
    scheduledAt: new Date(now + 1 * hour),
    expectedPackageCount: 420,
    expectedWeight: 18500,
    verificationMethod: 'QR',
    verificationCode: 'QR-JNPA-482910',
    status: 'AWAITING_SENDER_CONFIRMATION',
  })

  await Document.create([
    {
      shipmentId: shipment._id,
      organizationId: exporterOrg._id,
      type: 'COMMERCIAL_INVOICE',
      title: 'Commercial Invoice #CI-2026-8841',
      fileName: 'commercial_invoice_mumbai_dubai.pdf',
      filePath: '/uploads/demo/commercial_invoice_mumbai_dubai.pdf',
      source: 'UPLOADED',
      status: 'APPROVED',
      uploadedById: exporterUser._id,
      uploadedByOrgId: exporterOrg._id,
      verified: true,
      verifiedById: customsUser._id,
      verifiedAt: new Date(),
    },
    {
      shipmentId: shipment._id,
      organizationId: exporterOrg._id,
      type: 'PACKING_LIST',
      title: 'Packing List — 420 Textile Bales',
      fileName: 'packing_list_420_bales.pdf',
      filePath: '/uploads/demo/packing_list_420_bales.pdf',
      source: 'UPLOADED',
      status: 'UNDER_REVIEW',
      uploadedById: exporterUser._id,
      uploadedByOrgId: exporterOrg._id,
    },
    {
      shipmentId: shipment._id,
      organizationId: forwarderOrg._id,
      type: 'BILL_OF_LADING',
      title: 'Draft Master Bill of Lading (System Template)',
      fileName: 'draft_bol_exp_mum_dxb.pdf',
      filePath: '/uploads/demo/draft_bol_exp_mum_dxb.pdf',
      source: 'GENERATED_TEMPLATE',
      status: 'GENERATED_TEMPLATE',
      uploadedById: forwarderUser._id,
      uploadedByOrgId: forwarderOrg._id,
    },
  ])

  await ShipmentMessage.create([
    {
      shipmentId: shipment._id,
      senderUserId: exporterUser._id,
      senderOrgId: exporterOrg._id,
      messageType: 'TEXT',
      content: 'Shipment EXP-MUM-DXB-2026 created. Commercial Invoice uploaded. Please expedite JNPA customs clearance.',
      isPinned: true,
    },
    {
      shipmentId: shipment._id,
      senderUserId: forwarderUser._id,
      senderOrgId: forwarderOrg._id,
      messageType: 'TEXT',
      content: '4-leg multimodal journey configured. Leg 1 truck MH-04-LG-2026 has departed Bhiwandi for JNPA.',
    },
    {
      shipmentId: shipment._id,
      senderUserId: customsUser._id,
      senderOrgId: customsOrg._id,
      messageType: 'TEXT',
      content: 'Commercial Invoice verified. Reviewing Packing List now before issuing LEO at JNPA.',
    },
  ])

  await ShipmentEvent.create({
    shipmentId: shipment._id,
    organizationId: exporterOrg._id,
    type: 'PASSPORT_INITIALIZED',
    description: 'Digital Shipment Passport EXP-MUM-DXB-2026 initialized for Mumbai -> Dubai multimodal export',
    actorId: exporterUser._id,
  })

  console.log('LogiTHON 2026 demo seed complete! Password for all demo accounts:', DEMO_PASSWORD)
  return { shipment, legs: [leg1, leg2, leg3, leg4] }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  connectDb()
    .then(() => seedLogithonDemo())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err)
      process.exit(1)
    })
}
