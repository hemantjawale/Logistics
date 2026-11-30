import { useState } from 'react'
import { Building2, ChevronDown, Check } from 'lucide-react'
import { useAuth } from '../auth/AuthContext'
import toast from 'react-hot-toast'

export function OrgSwitcher() {
  const { organizations, activeOrganization, activeOrganizationId, switchOrganization } = useAuth()
  const [open, setOpen] = useState(false)

  const activeOrgs = organizations.filter((m) => m.status === 'ACTIVE')
  if (activeOrgs.length === 0) return null

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="h-10 flex items-center gap-2 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/80 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors shrink-0"
      >
        <Building2 className="h-4 w-4 text-indigo-500 shrink-0" />
        <span className="max-w-[130px] truncate hidden sm:inline">
          {activeOrganization?.organization.name || 'Select Organization'}
        </span>
        <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 shadow-xl z-50 p-2">
            <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Switch Organization Workspace
            </div>
            <div className="space-y-1 mt-1 max-h-64 overflow-y-auto">
              {activeOrgs.map((m) => {
                const isSelected = m.organization._id === activeOrganizationId
                return (
                  <button
                    key={m.organization._id}
                    type="button"
                    onClick={async () => {
                      try {
                        await switchOrganization(m.organization._id)
                        toast.success(`Switched to ${m.organization.name}`)
                        setOpen(false)
                      } catch {
                        toast.error('Failed to switch organization')
                      }
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-left text-xs transition-colors ${
                      isSelected
                        ? 'bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 font-semibold'
                        : 'hover:bg-slate-100 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold">{m.organization.name}</div>
                      <div className="text-[10px] text-slate-400">
                        {m.organization.orgType.replace(/_/g, ' ')} • {m.orgRole}
                      </div>
                    </div>
                    {isSelected && <Check className="h-4 w-4 text-indigo-500 shrink-0" />}
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
