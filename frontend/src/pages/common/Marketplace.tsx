import { useEffect, useState, useCallback } from 'react'
import { Store, FileSpreadsheet, Award, Plus } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'

export default function Marketplace() {
  const [tab, setTab] = useState<'partners' | 'rfqs'>('partners')
  const [partners, setPartners] = useState<any[]>([])
  const [rfqs, setRfqs] = useState<any[]>([])
  const [selectedRfqId, setSelectedRfqId] = useState<string | null>(null)
  const [rankedQuotes, setRankedQuotes] = useState<any[]>([])
  const [preference, setPreference] = useState('BALANCED')
  const [modeFilter, setModeFilter] = useState('')
  const [newRfq, setNewRfq] = useState({ title: '', originName: '', destinationName: '', weightKg: '1000' })

  const loadData = useCallback(async () => {
    try {
      const [pRes, rRes] = await Promise.all([
        api.get('/marketplace/partners', { params: { transportMode: modeFilter || undefined, preference } }),
        api.get('/marketplace/rfqs'),
      ])
      setPartners(pRes.data.partners || [])
      setRfqs(rRes.data.rfqs || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load marketplace')
    }
  }, [modeFilter, preference])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function loadComparison(rfqId: string, pref = preference) {
    setSelectedRfqId(rfqId)
    try {
      const res = await api.get(`/marketplace/rfqs/${rfqId}/compare`, { params: { preference: pref } })
      setRankedQuotes(res.data.ranked || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to compare quotations')
    }
  }

  async function handleCreateRfq(e: React.FormEvent) {
    e.preventDefault()
    if (!newRfq.title || !newRfq.originName || !newRfq.destinationName) return
    try {
      await api.post('/marketplace/rfqs', {
        title: newRfq.title,
        origin: { name: newRfq.originName },
        destination: { name: newRfq.destinationName },
        weightKg: Number(newRfq.weightKg) || 1000,
      })
      toast.success('RFQ published to marketplace')
      setNewRfq({ title: '', originName: '', destinationName: '', weightKg: '1000' })
      loadData()
    } catch (err: any) {
      toast.error(err.message || 'Failed to create RFQ')
    }
  }

  async function handleAcceptQuotation(rfqId: string, quotationId: string) {
    try {
      await api.post(`/marketplace/rfqs/${rfqId}/quotations/${quotationId}/accept`)
      toast.success('Quotation accepted & partner assigned!')
      loadData()
      loadComparison(rfqId)
    } catch (err: any) {
      toast.error(err.message || 'Failed to accept quotation')
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-slate-900 dark:text-white">Logistics Partner Marketplace & RFQs</h1>
          <p className="text-xs text-slate-500">Deterministic rule-based partner discovery, RFQ bidding, and explainable quotation ranking</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('partners')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
              tab === 'partners' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10'
            }`}
          >
            <Store className="h-4 w-4" /> Partner Discovery
          </button>
          <button
            type="button"
            onClick={() => setTab('rfqs')}
            className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
              tab === 'rfqs' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" /> RFQs & Quotations ({rfqs.length})
          </button>
        </div>
      </div>

      {tab === 'partners' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
            >
              <option value="">All Transport Modes</option>
              <option value="ROAD">ROAD</option>
              <option value="SEA">SEA</option>
              <option value="AIR">AIR</option>
              <option value="RAIL">RAIL</option>
            </select>
            <select
              value={preference}
              onChange={(e) => setPreference(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold"
            >
              <option value="BALANCED">Ranking: Balanced</option>
              <option value="LOWEST_COST">Ranking: Lowest Cost</option>
              <option value="FASTEST_DELIVERY">Ranking: Fastest Delivery</option>
              <option value="MAX_RELIABILITY">Ranking: Max Reliability</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {partners.map((item) => {
              const p = item.partner
              const org = p.organizationId
              return (
                <div key={p._id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      RANK #{item.rank} • SCORE {item.score}
                    </span>
                    <span className="text-[10px] font-bold text-emerald-600">{org?.verificationStatus}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">{org?.name}</div>
                  <div className="text-xs text-slate-500">{p.headline || org?.orgType}</div>
                  <div className="flex flex-wrap gap-1">
                    {p.supportedModes?.map((m: string) => (
                      <span key={m} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">{m}</span>
                    ))}
                  </div>
                  <div className="pt-2 border-t border-slate-100 dark:border-white/5 text-[11px] text-slate-500">
                    {item.reasons?.join(' • ')}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {tab === 'rfqs' && (
        <div className="space-y-6">
          <form onSubmit={handleCreateRfq} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-4 grid grid-cols-1 md:grid-cols-5 gap-3">
            <input
              value={newRfq.title}
              onChange={(e) => setNewRfq({ ...newRfq, title: e.target.value })}
              placeholder="RFQ Title"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
            />
            <input
              value={newRfq.originName}
              onChange={(e) => setNewRfq({ ...newRfq, originName: e.target.value })}
              placeholder="Origin City/Port"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
            />
            <input
              value={newRfq.destinationName}
              onChange={(e) => setNewRfq({ ...newRfq, destinationName: e.target.value })}
              placeholder="Destination City/Port"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
            />
            <input
              type="number"
              value={newRfq.weightKg}
              onChange={(e) => setNewRfq({ ...newRfq, weightKg: e.target.value })}
              placeholder="Weight (kg)"
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
            />
            <button type="submit" className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold inline-flex items-center justify-center gap-1">
              <Plus className="h-4 w-4" /> Create RFQ
            </button>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              {rfqs.map((r) => (
                <div
                  key={r._id}
                  onClick={() => loadComparison(r._id)}
                  className={`p-4 rounded-2xl bg-white dark:bg-slate-900 border cursor-pointer transition-colors ${
                    selectedRfqId === r._id ? 'border-indigo-500' : 'border-slate-200 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-600">{r.referenceId}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{r.status}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">{r.title}</div>
                  <div className="text-xs text-slate-500 mt-1">{r.origin?.name} → {r.destination?.name} • {r.weightKg} kg</div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Award className="h-4 w-4 text-indigo-500" /> Deterministic Quotation Ranking
                </h3>
                {selectedRfqId && (
                  <select
                    value={preference}
                    onChange={(e) => { setPreference(e.target.value); loadComparison(selectedRfqId, e.target.value) }}
                    className="px-2.5 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
                  >
                    <option value="BALANCED">Balanced</option>
                    <option value="LOWEST_COST">Lowest Cost</option>
                    <option value="FASTEST_DELIVERY">Fastest Delivery</option>
                    <option value="MAX_RELIABILITY">Max Reliability</option>
                  </select>
                )}
              </div>

              {!selectedRfqId ? (
                <div className="text-xs text-slate-500 py-8 text-center">Select an RFQ on the left to compare partner quotations.</div>
              ) : rankedQuotes.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">No quotations submitted for this RFQ yet.</div>
              ) : (
                <div className="space-y-3">
                  {rankedQuotes.map((rq) => (
                    <div key={rq.quotation._id} className="p-4 rounded-xl border border-slate-100 dark:border-white/10 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-indigo-600">#{rq.rank} • Score {rq.score}/100</span>
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{rq.quotation.status}</span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white">
                        {rq.quotation.partnerOrgId?.name} — {rq.quotation.currency} {rq.quotation.quotedPrice?.toLocaleString()} ({rq.quotation.estimatedTransitDays} days)
                      </div>
                      <div className="text-[11px] text-slate-500">{rq.reasons?.join(' • ')}</div>
                      {rq.quotation.status === 'SUBMITTED' && (
                        <button
                          type="button"
                          onClick={() => handleAcceptQuotation(selectedRfqId, rq.quotation._id)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Accept & Assign Partner
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
