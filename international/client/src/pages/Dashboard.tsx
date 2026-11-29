import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { internationalApi } from '../api'
type Quote = { _id: string; origin: string; destination: string; type: string; businessType: string; status: string; weight: number }
export default function Dashboard() {
  const navigate = useNavigate()
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    let active = true
    internationalApi.get<Quote[]>('/quotes').then(response => { if (active) setQuotes(response.data) }).catch(() => { if (active) setError('Unable to load quotes. Please sign in again or retry later.') }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return <main className="min-h-screen bg-slate-50 p-4 sm:p-8 dark:bg-slate-950 dark:text-white">
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4"><h1 className="text-3xl font-bold">Your freight quotes</h1><button onClick={() => { localStorage.removeItem('international_token'); localStorage.removeItem('international_user'); navigate('/login') }} className="rounded-lg border px-4 py-2">Sign out</button></header>
      <button className="btn-primary" onClick={() => navigate('/quote')}>Request a shipment quote</button>
      {loading ? <p>Loading quotes…</p> : error ? <p role="alert">{error}</p> : quotes.length === 0 ? <p>No quote requests yet.</p> : <div className="grid gap-4 md:grid-cols-2">{quotes.map(quote => <article key={quote._id} className="glass-card space-y-3"><h2 className="font-bold">{quote.origin} → {quote.destination}</h2><p>{quote.type} · {quote.businessType || 'B2B'} · {quote.weight} kg</p><p className="text-sm">Status: {quote.status}</p></article>)}</div>}
    </div>
  </main>
}
