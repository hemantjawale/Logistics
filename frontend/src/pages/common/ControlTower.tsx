import { useEffect, useState, useCallback } from 'react'
import { Link } from 'react-router-dom'
import { Radar, AlertTriangle, CheckCircle2, Plug, Package } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'

export default function ControlTower() {
  const [data, setData] = useState<any>(null)
  const [integrations, setIntegrations] = useState<any[]>([])
  const [geoFilter, setGeoFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const loadData = useCallback(async () => {
    try {
      const [ctRes, intRes] = await Promise.all([
        api.get('/operations/control-tower', {
          params: {
            geographicType: geoFilter || undefined,
            status: statusFilter || undefined,
          },
        }),
        api.get('/operations/integrations'),
      ])
      setData(ctRes.data)
      setIntegrations(intRes.data.integrations || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load Control Tower')
    }
  }, [geoFilter, statusFilter])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function handleResolveException(exceptionId: string) {
    const notes = window.prompt('Resolution notes:', 'Coordinated alternative port slot & notified consignee')
    if (!notes) return
    try {
      await api.patch(`/operations/exceptions/${exceptionId}/status`, {
        status: 'RESOLVED',
        resolutionNotes: notes,
      })
      toast.success('Exception resolved')
      loadData()
    } catch (err: any) {
      toast.error(err.message || 'Failed to resolve exception')
    }
  }

  const kpis = data?.kpis || {}

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Radar className="h-6 w-6 text-indigo-600" /> Unified Logistics Control Tower
          </h1>
          <p className="text-xs text-slate-500">Multi-organization operational command, live vs simulated tracking telemetry, and exception resolution</p>
        </div>
        <div className="flex gap-2">
          <select
            value={geoFilter}
            onChange={(e) => setGeoFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
          >
            <option value="">All Geographies</option>
            <option value="DOMESTIC">Domestic</option>
            <option value="INTERNATIONAL">International</option>
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
          >
            <option value="">All Statuses</option>
            <option value="IN_TRANSIT">In Transit</option>
            <option value="DELAYED">Delayed</option>
            <option value="DELIVERED">Delivered</option>
          </select>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Active Shipments', value: kpis.activeShipments ?? 0 },
          { label: 'International', value: kpis.internationalShipments ?? 0 },
          { label: 'Delayed', value: kpis.delayedShipments ?? 0 },
          { label: 'Open Exceptions', value: kpis.openExceptionsCount ?? 0 },
          { label: 'Pending Handovers', value: kpis.pendingHandoversCount ?? 0 },
          { label: 'Fleet Utilization', value: `${kpis.fleetUtilizationPercent ?? 0}%` },
        ].map((k) => (
          <div key={k.label} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10">
            <div className="text-[11px] text-slate-400 font-semibold">{k.label}</div>
            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Active Shipments & Tracking Source Classification */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Package className="h-4 w-4 text-indigo-500" /> Authorized Shipments Overview
          </h2>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {data?.mapItems?.map((item: any) => (
              <div key={item.shipmentId} className="p-3.5 rounded-xl border border-slate-100 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Link to={`/app/passport/${item.shipmentId}`} className="text-xs font-black text-indigo-600 hover:underline">
                      {item.referenceId}
                    </Link>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{item.status}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 dark:bg-blue-500/20 dark:text-blue-300">
                      Tracking: {item.trackingClassification}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    {item.origin?.name} → {item.destination?.name} ({item.progressPercentage}%)
                  </div>
                </div>
                <div className="flex gap-2">
                  <Link to={`/app/passport/${item.shipmentId}`} className="px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-bold">
                    Passport
                  </Link>
                  <Link to={`/app/journey/${item.shipmentId}`} className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                    Journey
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Exception Center */}
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-rose-500" /> Active Exceptions ({data?.openExceptions?.length || 0})
          </h2>
          <div className="space-y-2.5 max-h-96 overflow-y-auto">
            {data?.openExceptions?.length === 0 && (
              <div className="text-xs text-slate-500 py-6 text-center">No active exceptions.</div>
            )}
            {data?.openExceptions?.map((exc: any) => (
              <div key={exc._id} className="p-3 rounded-xl border border-rose-200 dark:border-rose-500/20 bg-rose-50/40 dark:bg-rose-500/5 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-black text-rose-600">{exc.severity} • {exc.referenceCode}</span>
                  <span className="text-[10px] font-bold">{exc.status}</span>
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white">{exc.title}</div>
                <div className="text-[11px] text-slate-500">{exc.description}</div>
                <button
                  type="button"
                  onClick={() => handleResolveException(exc._id)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline pt-1"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* External Integration Readiness Adapters */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Plug className="h-4 w-4 text-indigo-500" /> External Integration Readiness (Sandbox Adapters)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {integrations.map((intg) => (
            <div key={intg.providerKey} className="p-3 rounded-xl border border-slate-100 dark:border-white/10 space-y-1">
              <div className="text-xs font-bold text-slate-900 dark:text-white">{intg.displayName}</div>
              <div className="flex items-center justify-between text-[10px]">
                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">{intg.mode}</span>
                <span className="text-slate-500">{intg.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
