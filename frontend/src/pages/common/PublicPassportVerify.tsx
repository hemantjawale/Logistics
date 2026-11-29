import { useEffect, useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ShieldCheck, Route, AlertCircle } from 'lucide-react'
import { api } from '../../lib/api'

export default function PublicPassportVerify() {
  const { referenceId } = useParams<{ referenceId: string }>()
  const [data, setData] = useState<any>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!referenceId) return
    api
      .get(`/passport/verify/${referenceId}`)
      .then((res) => setData(res.data.verification))
      .catch((err) => setError(err.message || 'Shipment not found'))
  }, [referenceId])

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
      <div className="max-w-xl w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-6 shadow-lg space-y-5">
        {error ? (
          <div className="text-center space-y-2 py-6">
            <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-white">Verification Failed</h1>
            <p className="text-xs text-slate-500">{error}</p>
          </div>
        ) : !data ? (
          <div className="text-center py-8 text-xs text-slate-500">Verifying Digital Shipment Passport…</div>
        ) : (
          <>
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-500/20 flex items-center justify-center">
                <ShieldCheck className="h-6 w-6 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase text-emerald-600 dark:text-emerald-400">
                  Verified Digital Shipment Passport
                </div>
                <h1 className="text-xl font-black text-slate-900 dark:text-white">{data.referenceId}</h1>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-slate-50 dark:bg-slate-800">
              <div><span className="text-slate-400 block">Status</span><strong className="text-slate-900 dark:text-white">{data.status}</strong></div>
              <div><span className="text-slate-400 block">Classification</span><strong className="text-slate-900 dark:text-white">{data.geographicType}</strong></div>
              <div><span className="text-slate-400 block">Origin</span><strong className="text-slate-900 dark:text-white">{data.originName}</strong></div>
              <div><span className="text-slate-400 block">Destination</span><strong className="text-slate-900 dark:text-white">{data.destinationName}</strong></div>
            </div>

            {data.legsSummary?.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <Route className="h-4 w-4 text-indigo-500" />
                  Multimodal Journey ({data.totalLegs} Legs)
                </div>
                {data.legsSummary.map((l: any) => (
                  <div key={l.sequenceNumber} className="flex items-center justify-between text-xs p-2.5 rounded-lg border border-slate-100 dark:border-white/5">
                    <span>Leg #{l.sequenceNumber} ({l.mode}): {l.from} → {l.to}</span>
                    <span className="font-bold text-indigo-600 dark:text-indigo-400">{l.status}</span>
                  </div>
                ))}
              </div>
            )}

            <p className="text-[11px] text-slate-400">{data.notice}</p>
            <Link to="/login" className="block text-center w-full py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700">
              Sign In for Full Authorized Passport
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
