import { Link } from 'react-router-dom'
import { Truck, TrainFront, Ship, Building2, Store, Users, ArrowRight } from 'lucide-react'
import { useAuth } from '../../auth/AuthContext'

export default function LogisticsServices() {
  const { user } = useAuth()
  const bookingLink = (query: string) => user?.role === 'CUSTOMER' ? `/app/create-shipment?${query}` : user ? '/app/shipments' : '/register'
  return <div className="mx-auto max-w-6xl space-y-10 py-6">
    <header className="max-w-2xl space-y-3">
      <p className="text-sm font-semibold uppercase tracking-widest text-indigo-600 dark:text-indigo-400">Logistics services</p>
      <h1 className="text-3xl font-bold sm:text-4xl">Every route. Every kind of delivery.</h1>
      <p className="text-slate-600 dark:text-slate-400">Choose road, railway, or sea transport and the service that fits your sender and recipient.</p>
    </header>
    <section aria-labelledby="transport-heading">
      <h2 id="transport-heading" className="mb-4 text-xl font-bold">Transport networks</h2>
      <div className="grid gap-5 md:grid-cols-3">
        {[
          { mode: 'ROAD', title: 'Road logistics', icon: Truck, description: 'Door-to-door deliveries, regional distribution, and last-mile transport.', detail: 'Request a booking with a road cost estimate.' },
          { mode: 'RAIL', title: 'Railway logistics', icon: TrainFront, description: 'Station-to-station freight requests for bulk goods and long-distance distribution.', detail: 'Our team confirms terminal access, capacity, carrier rates, and schedules.' },
          { mode: 'SEA', title: 'Ship logistics', icon: Ship, description: 'Port-to-port cargo requests for container loads and consolidated freight.', detail: 'Our team confirms ports, vessel capacity, documentation, and sailing dates.' },
        ].map(service => <article key={service.mode} className="glass-card flex flex-col gap-4 p-6">
          <service.icon className="h-9 w-9 text-indigo-500" />
          <h3 className="text-lg font-bold">{service.title}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{service.description}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{service.detail}</p>
          <Link to={bookingLink(`mode=${service.mode}`)} className="mt-auto inline-flex items-center gap-2 font-semibold text-indigo-600 dark:text-indigo-400">{user?.role === 'MANAGER' || user?.role === 'DRIVER' ? 'View shipments' : 'Request shipment'} <ArrowRight size={16} /></Link>
        </article>)}
      </div>
    </section>
    <section aria-labelledby="business-heading">
      <h2 id="business-heading" className="mb-4 text-xl font-bold">Built around your customers</h2>
      <div className="grid gap-5 md:grid-cols-3">
        {[
          { type: 'B2B', title: 'Business to business', icon: Building2, description: 'Supplier shipments, wholesale orders, and inventory transfers between businesses.' },
          { type: 'B2C', title: 'Business to consumer', icon: Store, description: 'Retail and online orders delivered from your business to your customers.' },
          { type: 'C2C', title: 'Consumer to consumer', icon: Users, description: 'Personal parcels, gifts, and marketplace deliveries between individuals.' },
        ].map(service => <article key={service.type} className="glass-card flex flex-col gap-3 p-6">
          <service.icon className="h-8 w-8 text-cyan-600" />
          <h3 className="font-bold">{service.type} · {service.title}</h3>
          <p className="text-sm text-slate-600 dark:text-slate-300">{service.description}</p>
          <Link to={bookingLink(`business=${service.type}`)} className="mt-auto text-sm font-semibold text-indigo-600 dark:text-indigo-400">Explore {service.type} shipping →</Link>
        </article>)}
      </div>
    </section>
  </div>
}
