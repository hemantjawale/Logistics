import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ShieldCheck, MapPin, Users, Route, FileText, CheckSquare, ArrowLeftRight,
  DollarSign, History, QrCode, AlertTriangle, MessageSquare, ExternalLink, Copy
} from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'

type TabKey = 'overview' | 'stakeholders' | 'journey' | 'documents' | 'tasks' | 'handovers' | 'financials' | 'audit'

export default function ShipmentPassport() {
  const { id } = useParams<{ id: string }>()
  const [passport, setPassport] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<TabKey>('overview')
  const [showQrModal, setShowQrModal] = useState(false)

  const loadPassport = useCallback(async () => {
    if (!id) return
    try {
      setLoading(true)
      const res = await api.get(`/passport/${id}`)
      setPassport(res.data.passport)
    } catch (err: any) {
      toast.error(err.message || 'Failed to load Digital Shipment Passport')
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => {
    loadPassport()
  }, [loadPassport])

  if (loading) {
    return (
      <div className="p-8 max-w-7xl mx-auto">
        <div className="animate-pulse space-y-4">
          <div className="h-24 rounded-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-96 rounded-2xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    )
  }

  if (!passport) {
    return (
      <div className="p-8 max-w-3xl mx-auto text-center">
        <AlertTriangle className="h-12 w-12 text-amber-500 mx-auto mb-3" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white">Shipment Passport Unavailable</h2>
        <p className="text-sm text-slate-500 mt-1">You may not have access to this shipment or it does not exist.</p>
      </div>
    )
  }

  const { identity, overview, progress, stakeholders, legs, documents, tasks, approvals, handovers, events, auditHistory, financials } = passport
  const verifyUrl = `${window.location.origin}/verify/shipment/${identity.referenceId}`

  const tabs: { key: TabKey; label: string; icon: any; count?: number }[] = [
    { key: 'overview', label: 'Overview', icon: ShieldCheck },
    { key: 'stakeholders', label: 'Stakeholders', icon: Users, count: stakeholders?.length },
    { key: 'journey', label: 'Journey & Legs', icon: Route, count: legs?.length },
    { key: 'documents', label: 'Documents', icon: FileText, count: documents?.length },
    { key: 'tasks', label: 'Tasks & Approvals', icon: CheckSquare, count: (tasks?.length || 0) + (approvals?.length || 0) },
    { key: 'handovers', label: 'Handovers', icon: ArrowLeftRight, count: handovers?.length },
    { key: 'financials', label: 'Financials', icon: DollarSign },
    { key: 'audit', label: 'Event & Audit Log', icon: History, count: events?.length },
  ]

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      {/* Header Banner */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                DIGITAL SHIPMENT PASSPORT
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                {identity.geographicType} • {identity.tradeType}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">
                {identity.status}
              </span>
            </div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white mt-2">
              {identity.referenceId}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
              {overview.origin?.name} → {overview.destination?.name} • {overview.cargoDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/app/collaboration/${identity.shipmentId}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              <MessageSquare className="h-4 w-4" />
              Collaboration Room
            </Link>
            <Link
              to={`/app/journey/${identity.shipmentId}`}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-white text-xs font-semibold transition-colors"
            >
              <Route className="h-4 w-4" />
              Journey Builder
            </Link>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/5 text-slate-700 dark:text-slate-200 text-xs font-semibold"
            >
              <QrCode className="h-4 w-4" />
              QR Verify
            </button>
          </div>
        </div>

        {/* Progress & Current Custody Bar */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6 pt-5 border-t border-slate-100 dark:border-white/10">
          <div>
            <div className="text-xs text-slate-400">Current Responsible Org</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {progress.currentResponsibleOrg?.name || 'Unassigned'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Journey Progress</div>
            <div className="flex items-center gap-2 mt-1">
              <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-indigo-600 rounded-full" style={{ width: `${progress.progressPercentage || 0}%` }} />
              </div>
              <span className="text-xs font-bold text-slate-700 dark:text-slate-300">{progress.progressPercentage || 0}%</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Active Leg</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {progress.currentLeg ? `Leg #${progress.currentLeg.sequenceNumber} (${progress.currentLeg.transportMode})` : 'Single Leg'}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-400">Estimated Delivery</div>
            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
              {overview.estimatedDeliveryDate ? new Date(overview.estimatedDeliveryDate).toLocaleDateString() : 'TBD'}
            </div>
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => {
          const Icon = t.icon
          const active = tab === t.key
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
              {t.count !== undefined && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}>
                  {t.count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 p-6">
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Cargo & Classification</h3>
              <dl className="grid grid-cols-2 gap-3 text-xs">
                <div><dt className="text-slate-400">Business Type</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{identity.businessType}</dd></div>
                <div><dt className="text-slate-400">Freight Type</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{identity.freightType}</dd></div>
                <div><dt className="text-slate-400">Cargo Handling</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{identity.cargoHandling}</dd></div>
                <div><dt className="text-slate-400">Packages / Weight</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{overview.numberOfPackages || '-'} pkgs • {overview.packageDetails?.weight || '-'} kg</dd></div>
                <div><dt className="text-slate-400">Incoterms / HS Code</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{overview.incoterms || '-'} / {overview.hsCode || '-'}</dd></div>
                <div><dt className="text-slate-400">Container</dt><dd className="font-semibold text-slate-800 dark:text-slate-200">{overview.containerInfo?.containerNumber || '-'}</dd></div>
              </dl>
            </div>
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Next Required Action</h3>
              {progress.nextRequiredAction ? (
                <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20">
                  <div className="text-xs font-bold text-amber-800 dark:text-amber-300">{progress.nextRequiredAction.title}</div>
                  {progress.nextRequiredAction.deadline && (
                    <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-1">
                      Deadline: {new Date(progress.nextRequiredAction.deadline).toLocaleString()}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-xs text-slate-500">No pending blocking actions.</div>
              )}
              <div className="pt-2">
                <h4 className="text-xs font-bold text-slate-500 uppercase mb-2">Origin & Destination</h4>
                <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                  <MapPin className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                  <span><strong>Origin:</strong> {overview.origin?.name} ({overview.originCountry || 'Domestic'})</span>
                </div>
                <div className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 mt-2">
                  <MapPin className="h-4 w-4 text-rose-500 shrink-0 mt-0.5" />
                  <span><strong>Destination:</strong> {overview.destination?.name} ({overview.destinationCountry || 'Domestic'})</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'stakeholders' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {stakeholders?.map((s: any) => (
              <div key={s._id} className="p-4 rounded-xl border border-slate-200 dark:border-white/10 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                    {s.role.replace(/_/g, ' ')}
                  </span>
                  {s.isCurrentResponsible && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      CURRENT CUSTODY
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {s.organizationId?.name || s.userId?.name || 'Participant'}
                </div>
                {s.userId && (
                  <div className="text-xs text-slate-500">{s.userId.name} • {s.userId.email}</div>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === 'journey' && (
          <div className="space-y-4">
            {legs?.map((leg: any) => (
              <div key={leg._id} className="p-4 rounded-xl border border-slate-200 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black text-indigo-600 dark:text-indigo-400">LEG #{leg.sequenceNumber}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{leg.transportMode}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{leg.status}</span>
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                    {leg.origin?.name} → {leg.destination?.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Partner: {leg.assignedOrganizationId?.name || leg.carrierName || 'Unassigned'}
                    {leg.vesselName ? ` • Vessel: ${leg.vesselName}` : ''}
                    {leg.trackingSource ? ` • Tracking: ${leg.trackingSource}` : ''}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-500">
                  <div>Est. Arrival: {leg.estimatedArrival ? new Date(leg.estimatedArrival).toLocaleString() : 'TBD'}</div>
                  <div>Cost: {leg.currency || 'INR'} {leg.estimatedCost?.toLocaleString() || '-'}</div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'documents' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 text-xs text-blue-800 dark:text-blue-300">
              System-generated document templates are clearly labeled and do not constitute government-approved or legally validated customs filings.
            </div>
            {documents?.map((doc: any) => (
              <div key={doc._id} className="p-4 rounded-xl border border-slate-200 dark:border-white/10 flex items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">{doc.title || doc.fileName}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 dark:bg-slate-800">{doc.type}</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                      {doc.source === 'GENERATED_TEMPLATE' ? 'GENERATED TEMPLATE' : 'UPLOADED'}
                    </span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300">
                      {doc.status}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    v{doc.currentVersion || 1} • Uploaded by {doc.uploadedById?.name || 'System'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'tasks' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Shipment Tasks ({tasks?.length || 0})</h3>
              <div className="space-y-2">
                {tasks?.map((t: any) => (
                  <div key={t._id} className="p-3 rounded-xl border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{t.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">{t.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Assigned: {t.assignedToOrgId?.name || t.assignedToUserId?.name || 'Unassigned'} • Priority: {t.priority}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Approvals ({approvals?.length || 0})</h3>
              <div className="space-y-2">
                {approvals?.map((a: any) => (
                  <div key={a._id} className="p-3 rounded-xl border border-slate-200 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">{a.title}</span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300">{a.status}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      Approver: {a.approverOrgId?.name || 'Pending'} • Type: {a.approvalType}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === 'handovers' && (
          <div className="space-y-3">
            {handovers?.length === 0 && <div className="text-xs text-slate-500">No handovers scheduled yet.</div>}
            {handovers?.map((h: any) => (
              <div key={h._id} className="p-4 rounded-xl border border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-slate-900 dark:text-white">
                    {h.sendingOrgId?.name} → {h.receivingOrgId?.name}
                  </div>
                  <div className="text-xs text-slate-500 mt-1">
                    Location: {h.handoverLocation?.name || 'TBD'} • Verification: {h.verificationMethod}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                  {h.status}
                </span>
              </div>
            ))}
          </div>
        )}

        {tab === 'financials' && (
          <div>
            {!financials?.visible ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {financials?.message || 'Financial details are restricted to authorized stakeholders.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-xs text-slate-400">Estimated Shipment Cost</div>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {financials.currency} {(financials.estimatedCost || 0).toLocaleString()}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-xs text-slate-400">Payment Status</div>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {financials.paymentStatus || 'PENDING'}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800">
                  <div className="text-xs text-slate-400">Invoices</div>
                  <div className="text-xl font-black text-slate-900 dark:text-white mt-1">
                    {financials.invoices?.length || 0}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'audit' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Chronological Event Timeline</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {events?.map((ev: any) => (
                  <div key={ev._id} className="p-3 rounded-xl border border-slate-100 dark:border-white/5 text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{ev.type}</div>
                    <div className="text-slate-500 mt-0.5">{ev.description}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{new Date(ev.createdAt).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">Append-Only Audit Trail</h3>
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {auditHistory?.map((a: any) => (
                  <div key={a._id} className="p-3 rounded-xl border border-slate-100 dark:border-white/5 text-xs">
                    <div className="font-bold text-slate-800 dark:text-slate-200">{a.action}</div>
                    <div className="text-slate-500 mt-0.5">Actor: {a.actorId?.name || 'System'}</div>
                    <div className="text-[10px] text-slate-400 mt-1">{new Date(a.createdAt).toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* QR Verification Modal */}
      {showQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 border border-slate-200 dark:border-white/10 space-y-4">
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Shipment Passport QR Verification</h3>
            <p className="text-xs text-slate-500">
              Scanning or opening this link displays limited shipment verification status without exposing confidential customer or financial records.
            </p>
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800 text-center">
              <QrCode className="h-24 w-24 mx-auto text-indigo-600 dark:text-indigo-400" />
              <div className="mt-2 font-mono text-xs font-bold text-slate-800 dark:text-slate-200">{identity.referenceId}</div>
            </div>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={verifyUrl}
                className="flex-1 text-xs px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={() => { navigator.clipboard.writeText(verifyUrl); toast.success('Verification URL copied') }}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
              >
                <Copy className="h-4 w-4" />
              </button>
              <a
                href={verifyUrl}
                target="_blank"
                rel="noreferrer"
                className="p-2 rounded-xl bg-indigo-600 text-white hover:bg-indigo-700"
              >
                <ExternalLink className="h-4 w-4" />
              </a>
            </div>
            <button
              type="button"
              onClick={() => setShowQrModal(false)}
              className="w-full py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
