import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { api } from '../../lib/api'
import type { FuelAnalytics, MaintenanceOverview } from '../../types'
import ErrorDisplay from '../../components/ErrorDisplay'
import Skeleton from '../../components/Skeleton'
import { getErrorMessage } from '../../utils/errorHandler'

type DriverRank = { driverId: string; name: string; score: number; speedingCount: number; harshTurnCount: number; harshBrakeCount: number; idlingCount: number }
type FuelAlert = { vehicleId: string; plateNumber: string; message: string; actualEfficiency: number }
type FuelTrend = { date: string; totalCost: number; totalLiters: number; fillCount: number }

export default function FleetPerformance() {
    const [days, setDays] = useState(30)
    const report = useQuery({
        queryKey: ['fleetPerformanceReport', days],
        queryFn: async () => {
            const startDate = new Date(Date.now() - days * 86400000).toISOString()
            const [fuel, maintenance, drivers, alerts, trends] = await Promise.all([
                api.get<FuelAnalytics>('/fleet-performance/fuel/analytics', { params: { startDate } }),
                api.get<MaintenanceOverview>('/fleet-performance/maintenance/overview'),
                api.get<{ leaderboard: DriverRank[] }>('/fleet-performance/drivers/leaderboard', { params: { startDate, limit: 50 } }),
                api.get<{ alerts: FuelAlert[] }>('/fleet-performance/fuel/alerts'),
                api.get<{ trends: FuelTrend[] }>('/fleet-performance/fuel/trends', { params: { days } }),
            ])
            return { fuel: fuel.data, maintenance: maintenance.data, drivers: drivers.data.leaderboard, alerts: alerts.data.alerts, trends: trends.data.trends }
        },
    })
    if (report.isPending) return <Skeleton className="h-96 w-full rounded-3xl" />
    if (report.isError) return <ErrorDisplay message={getErrorMessage(report.error)} onRetry={() => { void report.refetch() }} />
    const { fuel, maintenance, drivers, alerts, trends } = report.data
    const averageScore = drivers.length ? `${Math.round(drivers.reduce((sum, d) => sum + d.score, 0) / drivers.length)}%` : 'No events'
    const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount || 0)
    function downloadSafetyReport() {
        const escape = (value: string | number) => `"${String(value).replace(/^[=+@-]/, "'$&").replaceAll('"', '""')}"`
        const rows = [['Driver', 'Safety score', 'Speeding', 'Harsh turns', 'Harsh braking', 'Idling'], ...drivers.map(d => [d.name, d.score, d.speedingCount, d.harshTurnCount, d.harshBrakeCount, d.idlingCount])]
        const url = URL.createObjectURL(new Blob([rows.map(row => row.map(escape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
        const link = document.createElement('a')
        link.href = url
        link.download = `fleet-safety-${days}-days.csv`
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
    }
    return <div className="space-y-6 pb-12">
        <header className="rounded-3xl bg-slate-900 p-6 sm:p-10 text-white">
            <div className="flex flex-wrap items-center justify-between gap-5">
                <div><h1 className="text-3xl font-bold">Fleet performance</h1><p className="mt-2 text-slate-300">Fuel spending, driver safety and maintenance from recorded activity.</p></div>
                <label className="flex flex-col gap-2 text-sm">Reporting period<select className="rounded-lg bg-slate-800 p-3" value={days} onChange={e => setDays(Number(e.target.value))}><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
            </div>
            <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[['Fuel cost', money(fuel.summary.totalCost)], ['Fuel purchased', `${(fuel.summary.totalFuelConsumed || 0).toFixed(1)} L`], ['Average safety score', averageScore], ['Overdue services', maintenance.stats.overdue]].map(([label, value]) => <div key={label} className="rounded-2xl bg-white/10 p-4"><p className="text-sm text-slate-300">{label}</p><p className="mt-2 text-2xl font-bold break-words">{value}</p></div>)}
            </div>
        </header>
        {alerts.length > 0 && <section className="glass-card p-6"><h2 className="text-xl font-bold">Fuel alerts · last 7 days</h2><div className="mt-4 grid gap-3 md:grid-cols-2">{alerts.map(alert => <div key={alert.vehicleId} className="rounded-xl bg-amber-500/10 p-4"><strong>{alert.plateNumber}</strong><p className="mt-1 text-sm">{alert.message}</p></div>)}</div></section>}
        <section className="glass-card p-5 sm:p-8"><h2 className="text-xl font-bold">Daily fuel spending</h2><p className="mt-1 text-sm text-slate-500">Recorded refuelling costs in INR.</p>
            {trends.length ? <div className="mt-5 h-72 min-w-0"><ResponsiveContainer width="100%" height="100%"><AreaChart data={trends}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="date" /><YAxis /><Tooltip /><Area type="monotone" dataKey="totalCost" name="Fuel cost (INR)" stroke="#2563eb" fill="#bfdbfe" /></AreaChart></ResponsiveContainer></div> : <p className="py-12 text-center text-slate-500">No fuel transactions recorded for this period.</p>}
        </section>
        <div className="grid gap-6 lg:grid-cols-2">
            <section className="glass-card p-6"><h2 className="text-xl font-bold">Upcoming maintenance</h2><div className="mt-4 space-y-4">{maintenance.upcoming.slice(0, 10).map(record => <div key={record._id} className="flex flex-wrap justify-between gap-3 border-b border-slate-200/30 pb-3"><div><strong>{typeof record.vehicleId === 'object' ? record.vehicleId.plateNumber : record.vehicleId}</strong><p className="text-sm">{record.type.replaceAll('_', ' ')}</p></div><div className="text-sm">{new Date(record.scheduledDate).toLocaleDateString()}<p>{record.priority}</p></div></div>)}{!maintenance.upcoming.length && <p className="text-slate-500">No upcoming maintenance scheduled.</p>}</div><Link className="mt-6 inline-block text-blue-600 underline" to="/app/fleet">Manage fleet</Link></section>
            <section className="glass-card p-6"><div className="flex flex-wrap justify-between gap-4"><h2 className="text-xl font-bold">Driver safety</h2><button disabled={!drivers.length} onClick={downloadSafetyReport} className="text-blue-600 underline disabled:opacity-50">Download safety report</button></div><p className="mt-2 text-sm text-slate-500">Drivers with recorded events in the selected period.</p><ol className="mt-4 space-y-3">{drivers.map(d => <li key={d.driverId} className="flex justify-between gap-4"><Link className="text-blue-600" to={`/app/driver/${d.driverId}`}>{d.name}</Link><span>{d.score}%</span></li>)}</ol>{!drivers.length && <p className="mt-6 text-slate-500">No driver events recorded for this period.</p>}</section>
        </div>
    </div>
}
