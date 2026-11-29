import { useEffect, useState } from 'react'
import { Building2, Plus, UserPlus, CheckCircle2 } from 'lucide-react'
import { api } from '../../lib/api'
import { useAuth } from '../../auth/AuthContext'
import toast from 'react-hot-toast'

const ORG_TYPES = [
  'EXPORTER', 'IMPORTER', 'FREIGHT_FORWARDER', 'CUSTOMS_BROKER', 'TRANSPORTER',
  'WAREHOUSE_OPERATOR', 'SHIPPING_LINE', 'AIRLINE_CARGO', 'RAILWAY_OPERATOR',
  'TERMINAL_OPERATOR', 'LOGISTICS_SERVICE_PROVIDER',
]

export default function Organizations() {
  const { organizations, activeOrganizationId, switchOrganization, refreshOrganizations, user } = useAuth()
  const [directory, setDirectory] = useState<any[]>([])
  const [members, setMembers] = useState<any[]>([])
  const [newOrg, setNewOrg] = useState({ name: '', orgType: 'EXPORTER', gstNumber: '', contactEmail: '' })
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState('ORG_MEMBER')

  async function loadDirectory() {
    try {
      const res = await api.get('/organizations')
      setDirectory(res.data.organizations || [])
    } catch { /* ignore */ }
  }

  async function loadMembers() {
    if (!activeOrganizationId) return
    try {
      const res = await api.get(`/organizations/${activeOrganizationId}/members`)
      setMembers(res.data.members || [])
    } catch { /* ignore */ }
  }

  useEffect(() => {
    loadDirectory()
  }, [])

  useEffect(() => {
    loadMembers()
  }, [activeOrganizationId])

  async function handleCreateOrg(e: React.FormEvent) {
    e.preventDefault()
    if (!newOrg.name.trim()) return
    try {
      await api.post('/organizations', newOrg)
      toast.success('Organization registered!')
      setNewOrg({ name: '', orgType: 'EXPORTER', gstNumber: '', contactEmail: '' })
      await refreshOrganizations()
      loadDirectory()
    } catch (err: any) {
      toast.error(err.message || 'Failed to register organization')
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    if (!activeOrganizationId || !inviteEmail.trim()) return
    try {
      await api.post(`/organizations/${activeOrganizationId}/members/invite`, {
        email: inviteEmail,
        orgRole: inviteRole,
      })
      toast.success('Invitation sent')
      setInviteEmail('')
      loadMembers()
    } catch (err: any) {
      toast.error(err.message || 'Failed to invite member')
    }
  }

  async function handleVerifyOrg(orgId: string, status: 'VERIFIED' | 'REJECTED') {
    try {
      await api.patch(`/organizations/${orgId}/verify`, { status })
      toast.success(`Organization ${status.toLowerCase()}`)
      loadDirectory()
    } catch (err: any) {
      toast.error(err.message || 'Verification failed')
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Organization Management</h1>
        <p className="text-xs text-slate-500">Multi-organization workspaces, stakeholder onboarding, member permissions, and verification</p>
      </div>

      {/* Register New Organization */}
      <form onSubmit={handleCreateOrg} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
        <div className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plus className="h-4 w-4 text-indigo-500" /> Register New Logistics Organization
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          <input
            value={newOrg.name}
            onChange={(e) => setNewOrg({ ...newOrg, name: e.target.value })}
            placeholder="Organization Legal Name"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
          />
          <select
            value={newOrg.orgType}
            onChange={(e) => setNewOrg({ ...newOrg, orgType: e.target.value })}
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
          >
            {ORG_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
          </select>
          <input
            value={newOrg.gstNumber}
            onChange={(e) => setNewOrg({ ...newOrg, gstNumber: e.target.value })}
            placeholder="GST / IEC (optional)"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
          />
          <input
            value={newOrg.contactEmail}
            onChange={(e) => setNewOrg({ ...newOrg, contactEmail: e.target.value })}
            placeholder="Contact Email"
            className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
          />
          <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold">
            Create Organization
          </button>
        </div>
      </form>

      {/* My Organizations & Members */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">My Memberships ({organizations.length})</h2>
          <div className="space-y-2">
            {organizations.map((m) => (
              <div key={m.membershipId} className="p-3 rounded-xl border border-slate-100 dark:border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">{m.organization.name}</div>
                  <div className="text-[11px] text-slate-500">{m.organization.orgType} • Role: {m.orgRole}</div>
                </div>
                {m.organization._id === activeOrganizationId ? (
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-700 text-[10px] font-bold">ACTIVE</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchOrganization(m.organization._id)}
                    className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold hover:bg-indigo-600 hover:text-white transition-colors"
                  >
                    Switch
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-indigo-500" /> Active Organization Members ({members.length})
          </h2>
          {activeOrganizationId && (
            <form onSubmit={handleInvite} className="flex gap-2">
              <input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Member email..."
                className="flex-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
              />
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
                className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
              >
                <option value="ORG_MEMBER">ORG_MEMBER</option>
                <option value="ORG_ADMIN">ORG_ADMIN</option>
                <option value="OPERATIONS_MANAGER">OPERATIONS_MANAGER</option>
                <option value="FINANCE_MANAGER">FINANCE_MANAGER</option>
              </select>
              <button type="submit" className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">Invite</button>
            </form>
          )}
          <div className="space-y-2 max-h-60 overflow-y-auto">
            {members.map((mem) => (
              <div key={mem._id} className="p-2.5 rounded-xl border border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">{mem.userId?.name}</div>
                  <div className="text-slate-500">{mem.userId?.email} • {mem.orgRole}</div>
                </div>
                <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">{mem.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Ecosystem Directory */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Building2 className="h-4 w-4 text-indigo-500" /> Connected Ecosystem Organizations ({directory.length})
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {directory.map((org) => (
            <div key={org._id} className="p-3.5 rounded-xl border border-slate-100 dark:border-white/10 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{org.name}</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  org.verificationStatus === 'VERIFIED' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'
                }`}>
                  {org.verificationStatus}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">{org.orgType?.replace(/_/g, ' ')}</div>
              {user?.role === 'ADMIN' && org.verificationStatus !== 'VERIFIED' && (
                <button
                  type="button"
                  onClick={() => handleVerifyOrg(org._id, 'VERIFIED')}
                  className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-indigo-600 hover:underline"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Verify Organization
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
