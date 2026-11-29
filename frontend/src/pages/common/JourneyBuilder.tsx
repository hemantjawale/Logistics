import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Plus, Trash2, AlertTriangle, Truck, Ship, Plane, Train } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'

const MODE_ICONS: Record<string, any> = { ROAD: Truck, SEA: Ship, AIR: Plane, RAIL: Train }

export default function JourneyBuilder() {
  const { id: shipmentId } = useParams<{ id: string }>()
  const [legs, setLegs] = useState<any[]>([])
  const [delayResult, setDelayResult] = useState<any>(null)
  const [form, setForm] = useState({
    transportMode: 'ROAD',
    originName: '',
    destinationName: '',
    estimatedCost: '',
    carrierName: '',
  })

  const loadLegs = useCallback(async () => {
    if (!shipmentId) return
    try {
      const res = await api.get(`/transport/${shipmentId}/legs`)
      setLegs(res.data.legs || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load transport legs')
    }
  }, [shipmentId])

  useEffect(() => {
    loadLegs()
  }, [loadLegs])

  async function handleAddLeg(e: React.FormEvent) {
    e.preventDefault()
    if (!form.originName || !form.destinationName) return
    try {
      await api.post(`/transport/${shipmentId}/legs`, {
        transportMode: form.transportMode,
        origin: { name: form.originName },
        destination: { name: form.destinationName },
        estimatedCost: form.estimatedCost ? Number(form.estimatedCost) : undefined,
        carrierName: form.carrierName || undefined,
      })
      setForm({ transportMode: 'ROAD', originName: '', destinationName: '', estimatedCost: '', carrierName: '' })
      toast.success('Transportation leg added')
      loadLegs()
    } catch (err: any) {
      toast.error(err.message || 'Failed to add leg')
    }
  }

  async function handleDeleteLeg(legId: string) {
    try {
      await api.delete(`/transport/${shipmentId}/legs/${legId}`)
      toast.success('Leg removed')
      loadLegs()
    } catch (err: any) {
      toast.error(err.message || 'Cannot remove started/completed leg')
    }
  }

  async function handleSimulateCascadingDelay(legId: string) {
    const minutes = Number(window.prompt('Enter delay in minutes to propagate (e.g. 180):', '180'))
    if (!minutes || minutes <= 0) return
    try {
      const res = await api.post(`/operations/shipments/${shipmentId}/propagate-delay`, {
        delayedLegId: legId,
        delayMinutes: minutes,
        reason: 'Simulated highway congestion / port gate delay',
      })
      setDelayResult(res.data)
      toast.success(`Cascading delay propagated: ${res.data.missedConnectionsCount} connection(s) at risk`)
      loadLegs()
    } catch (err: any) {
      toast.error(err.message || 'Failed to propagate delay')
    }
  }

  const totalEstimatedCost = legs.reduce((acc, l) => acc + (Number(l.estimatedCost) || 0), 0)
  const totalEstimatedHours = legs.reduce((acc, l) => acc + (Number(l.estimatedDurationHrs) || 0), 0)

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Multimodal Journey Builder</h1>
          <p className="text-xs text-slate-500">
            {legs.length} Legs • Est. Total Cost: INR {totalEstimatedCost.toLocaleString()} • Est. Transit: {totalEstimatedHours} hrs
          </p>
        </div>
        <Link to={`/app/passport/${shipmentId}`} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
          Back to Digital Passport
        </Link>
      </div>

      {/* Add Leg Form */}
      <form onSubmit={handleAddLeg} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 grid grid-cols-1 md:grid-cols-6 gap-3">
        <select
          value={form.transportMode}
          onChange={(e) => setForm({ ...form, transportMode: e.target.value })}
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
        >
          <option value="ROAD">ROAD</option>
          <option value="RAIL">RAIL</option>
          <option value="SEA">SEA</option>
          <option value="AIR">AIR</option>
        </select>
        <input
          value={form.originName}
          onChange={(e) => setForm({ ...form, originName: e.target.value })}
          placeholder="Origin location"
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
        />
        <input
          value={form.destinationName}
          onChange={(e) => setForm({ ...form, destinationName: e.target.value })}
          placeholder="Destination location"
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
        />
        <input
          value={form.carrierName}
          onChange={(e) => setForm({ ...form, carrierName: e.target.value })}
          placeholder="Carrier / Partner (optional)"
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
        />
        <input
          type="number"
          value={form.estimatedCost}
          onChange={(e) => setForm({ ...form, estimatedCost: e.target.value })}
          placeholder="Est. Cost (INR)"
          className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
        />
        <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5">
          <Plus className="h-4 w-4" /> Add Leg
        </button>
      </form>

      {/* Legs List */}
      <div className="space-y-3">
        {legs.map((leg) => {
          const ModeIcon = MODE_ICONS[leg.transportMode] || Truck
          return (
            <div key={leg._id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="h-10 w-10 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 flex items-center justify-center shrink-0">
                  <ModeIcon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-indigo-600">LEG #{leg.sequenceNumber}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{leg.transportMode}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">{leg.status}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                    {leg.origin?.name} → {leg.destination?.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Assigned: {leg.assignedOrganizationId?.name || leg.carrierName || 'Unassigned'}
                    {leg.cutoffTime ? ` • Cutoff: ${new Date(leg.cutoffTime).toLocaleString()}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSimulateCascadingDelay(leg._id)}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold inline-flex items-center gap-1"
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Propagate Delay
                </button>
                {!['IN_TRANSIT', 'AWAITING_HANDOVER', 'COMPLETED'].includes(leg.status) && (
                  <button
                    type="button"
                    onClick={() => handleDeleteLeg(leg._id)}
                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                    title="Remove unstarted leg"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {/* Cascading Delay Engine Output */}
      {delayResult && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 p-5 space-y-3">
          <div className="flex items-center gap-2 text-rose-800 dark:text-rose-300 font-bold text-sm">
            <AlertTriangle className="h-5 w-5" />
            Cascading Delay Impact Report ({delayResult.missedConnectionsCount} Connection(s) At Risk)
          </div>
          <div className="text-xs text-rose-700 dark:text-rose-200">
            Updated Final ETA: {delayResult.updatedFinalEta ? new Date(delayResult.updatedFinalEta).toLocaleString() : 'N/A'} • Exception Created: {delayResult.exception?.referenceCode}
          </div>
          <div className="space-y-1.5">
            {delayResult.affectedLegs?.map((al: any) => (
              <div key={al.legId} className="text-xs p-2.5 rounded-xl bg-white/70 dark:bg-slate-900/70 flex items-center justify-between">
                <span>Leg #{al.sequenceNumber} ({al.transportMode}): {al.origin} → {al.destination}</span>
                <span className={`font-bold ${al.connectionAtRisk ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {al.connectionAtRisk ? `AT RISK (+${al.downstreamShiftMinutes} min shift)` : 'ON SCHEDULE'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
