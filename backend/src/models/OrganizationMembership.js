import mongoose from 'mongoose'

export const ORG_ROLES = [
  // Platform-level
  'PLATFORM_ADMIN',
  
  // Organization-level
  'ORG_ADMIN',
  'ORG_MEMBER',

  // Stakeholder-specific roles
  'EXPORTER',
  'IMPORTER',
  'FREIGHT_FORWARDER',
  'CUSTOMS_BROKER',
  'TRANSPORTER',
  'DRIVER',
  'WAREHOUSE_OPERATOR',
  'CARRIER_OPERATOR',
  'CONSIGNEE',
  'FLEET_MANAGER',
  'FINANCE_MANAGER',
  'OPERATIONS_MANAGER',
]

export const MEMBERSHIP_STATUS = ['INVITED', 'ACTIVE', 'SUSPENDED', 'REMOVED']

const organizationMembershipSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    orgRole: {
      type: String,
      enum: ORG_ROLES,
      required: true,
      index: true,
    },

    // Invitation
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    invitedAt: { type: Date },
    invitationToken: { type: String, sparse: true },
    invitationExpiresAt: { type: Date },

    // Status
    status: {
      type: String,
      enum: MEMBERSHIP_STATUS,
      default: 'ACTIVE',
      index: true,
    },
    joinedAt: { type: Date, default: Date.now },
    removedAt: { type: Date },
    removedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    suspensionReason: { type: String },

    // Permissions (fine-grained overrides)
    permissions: {
      canManageMembers: { type: Boolean, default: false },
      canManageSettings: { type: Boolean, default: false },
      canCreateShipments: { type: Boolean, default: true },
      canAssignDrivers: { type: Boolean, default: false },
      canManageFleet: { type: Boolean, default: false },
      canViewFinancials: { type: Boolean, default: false },
      canApproveDocuments: { type: Boolean, default: false },
      canManageHandovers: { type: Boolean, default: true },
      canViewAnalytics: { type: Boolean, default: false },
      canManageIntegrations: { type: Boolean, default: false },
    },

    // Department / team within org
    department: { type: String },
    designation: { type: String },
  },
  { timestamps: true }
)

// Ensure a user can only have one active membership per org
organizationMembershipSchema.index(
  { userId: 1, organizationId: 1 },
  { unique: true }
)
organizationMembershipSchema.index({ organizationId: 1, status: 1 })
organizationMembershipSchema.index({ organizationId: 1, orgRole: 1 })

export const OrganizationMembership = mongoose.model(
  'OrganizationMembership',
  organizationMembershipSchema
)
