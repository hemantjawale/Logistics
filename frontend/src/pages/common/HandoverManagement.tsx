import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { api } from '../../lib/api'
import { useAuth } from '../../auth/AuthContext'
import toast from 'react-hot-toast'
import { isAxiosError } from 'axios'

type Ref = string | { _id: string; name?: string; referenceId?: string }
type Handover = { _id: string; shipmentId: Ref; sendingOrgId: Ref; receivingOrgId: Ref; status: string; expectedPackageCount?: number; expectedWeight?: number; senderConfirmed: boolean; receiverConfirmed: boolean; sendingRepUserId?: Ref; receivingRepUserId?: Ref; handoverLocation?: { name: string }; disputeReason?: string }
type Participant = { _id: string; organizationId?: { _id: string; name: string }; status: string }
const refId = (ref?: Ref) => typeof ref === 'string' ? ref : ref?._id
const label = (ref: Ref) => typeof ref === 'string' ? ref : ref.name || ref.referenceId || ref._id
const errorText = (error: unknown) => isAxiosError(error) ? error.response?.data?.error?.message || error.message : 'Could not complete this action'

export default function HandoverManagement() {
  const { id: shipmentId } = useParams<{ id?: string }>()
  const { activeOrganizationId, activeOrganization, user } = useAuth()
  const [handovers, setHandovers] = useState<Handover[]>([])
  const [participants, setParticipants] = useState<Participant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [receiver, setReceiver] = useState('')
  const [location, setLocation] = useState('')
  const [evidence, setEvidence] = useState<Record<string, { count?: string; weight?: string; condition?: string; notes?: string; photo?: string }>>({})
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get(shipmentId ? `/handovers/${shipmentId}` : '/handovers/organization/my', { headers: activeOrganizationId ? { 'x-organization-id': activeOrganizationId } : {} })
      setHandovers(data.handovers)
      if (shipmentId) {
        const result = await api.get(`/collaboration/${shipmentId}/participants`)
        setParticipants(result.data.participants)
      }
    } catch (err) { setError(errorText(err)) } finally { setLoading(false) }
  }, [shipmentId, activeOrganizationId])
  useEffect(() => { setHandovers([]); setParticipants([]); setReceiver(''); void load() }, [load])
  async function act(h: Handover, action: string) {
    const values = evidence[h._id] || {}
    const reason = action === 'dispute' ? window.prompt('Describe the discrepancy. Cargo remains with the sender until resolved.') : action === 'resolve-dispute' ? window.prompt('Describe the resolution. This closes the disputed handover without transferring custody; schedule a corrected handover next.') : undefined
    if (['dispute', 'resolve-dispute'].includes(action) && !reason?.trim()) return
    setBusy(true)
    try {
      await api.patch(`/handovers/${refId(h.shipmentId)}/${h._id}/${action}`, {
        cargoCondition: values.condition || 'GOOD', notes: values.notes,
        photos: values.photo?.trim() ? [values.photo.trim()] : [],
        actualPackageCount: values.count !== undefined && values.count !== '' ? Number(values.count) : undefined,
        actualWeight: values.weight !== undefined && values.weight !== '' ? Number(values.weight) : undefined,
        ...(action === 'dispute' ? { action: 'DISPUTED', reason } : {}),
        ...(action === 'resolve-dispute' ? { resolution: reason } : {}),
      })
      toast.success(action === 'confirm-receiver' ? 'Receipt recorded and custody transferred' : 'Acknowledgement recorded')
      await load()
    } catch (err) { toast.error(errorText(err)) } finally { setBusy(false) }
  }
  async function schedule(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      await api.post(`/handovers/${shipmentId}`, { sendingOrgId: activeOrganizationId, receivingOrgId: receiver, handoverLocation: { name: location } })
      toast.success('Handover scheduled')
      await load()
    } catch (err) { toast.error(errorText(err)) } finally { setBusy(false) }
  }
  const field = 'rounded border border-slate-300 bg-white p-2 text-sm text-slate-900'
  const button = 'rounded bg-indigo-600 px-4 py-2 text-sm text-white disabled:opacity-50'
  return <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
    <header><h1 className="text-2xl font-bold">Digital cargo handovers</h1><p className="text-sm text-slate-500">Two authorized representatives acknowledge the cargo. Custody transfers only after receipt checks pass.</p></header>
    {!activeOrganizationId && <p role="alert">Select an organization to manage handovers.</p>}
    {shipmentId && activeOrganizationId && <form onSubmit={schedule} className="flex flex-wrap gap-3 rounded-xl border p-4">
      <h2 className="w-full font-semibold">Schedule a handover from your organization</h2>
      <select aria-label="Receiving organization" className={field} required value={receiver} onChange={e => setReceiver(e.target.value)}><option value="">Select receiver</option>{Array.from(new Map(participants.filter(p => p.status === 'ACTIVE' && p.organizationId && p.organizationId._id !== activeOrganizationId).map(p => [p.organizationId!._id, p.organizationId!])).values()).map(org => <option key={org._id} value={org._id}>{org.name}</option>)}</select>
      <input aria-label="Handover location" className={field} required placeholder="Handover location" value={location} onChange={e => setLocation(e.target.value)} />
      <button className={button} disabled={busy}>Schedule handover</button>
    </form>}
    {loading && <p role="status">Loading handovers…</p>}
    {error && <p role="alert" className="text-red-600">{error} <button onClick={() => void load()}>Retry</button></p>}
    {!loading && !error && handovers.length === 0 && <p>No handovers found.</p>}
    {!error && handovers.map(h => {
      const sender = refId(h.sendingOrgId) === activeOrganizationId && (!h.sendingRepUserId || refId(h.sendingRepUserId) === user?.id)
      const receiverCanAct = refId(h.receivingOrgId) === activeOrganizationId && (!h.receivingRepUserId || refId(h.receivingRepUserId) === user?.id)
      const open = ['AWAITING_SENDER_CONFIRMATION', 'AWAITING_RECEIVER_CONFIRMATION'].includes(h.status)
      const values = evidence[h._id] || {}
      const update = (key: string, value: string) => setEvidence(old => ({ ...old, [h._id]: { ...old[h._id], [key]: value } }))
      return <section key={h._id} className="space-y-4 rounded-xl border bg-white p-5 dark:bg-slate-900">
        <h2 className="font-semibold">{label(h.sendingOrgId)} → {label(h.receivingOrgId)}</h2>
        <p className="text-sm">{h.status.replaceAll('_', ' ')} · {h.handoverLocation?.name || 'Location pending'}</p>
        <p className="text-sm">Expected packages: {h.expectedPackageCount ?? 'Not specified'} · Weight: {h.expectedWeight ?? 'Not specified'} kg</p>
        {h.disputeReason && <p className="text-red-600">{h.disputeReason}</p>}
        {h.status === 'DISPUTED' && refId(h.sendingOrgId) === activeOrganizationId && activeOrganization?.orgRole === 'ORG_ADMIN' && <button disabled={busy} className={button} onClick={() => void act(h, 'resolve-dispute')}>Resolve and close dispute</button>}
        {open && (sender || receiverCanAct) && <div className="flex flex-wrap gap-3">
          <select aria-label="Cargo condition" className={field} value={values.condition || 'GOOD'} onChange={e => update('condition', e.target.value)}>{['GOOD', 'MINOR_DAMAGE', 'MAJOR_DAMAGE', 'MISSING_ITEMS'].map(c => <option key={c}>{c}</option>)}</select>
          {receiverCanAct && <><input aria-label="Counted packages" className={field} type="number" min="0" step="1" placeholder="Counted packages" value={values.count || ''} onChange={e => update('count', e.target.value)} /><input aria-label="Measured weight in kilograms" className={field} type="number" min="0" step="any" placeholder="Measured weight (kg)" value={values.weight || ''} onChange={e => update('weight', e.target.value)} /></>}
          <input aria-label="Inspection notes" className={field} placeholder="Inspection notes" value={values.notes || ''} onChange={e => update('notes', e.target.value)} />
          <input aria-label="Evidence image URL" className={field} type="url" placeholder="Evidence image URL (https://…)" value={values.photo || ''} onChange={e => update('photo', e.target.value)} />
          {sender && h.status === 'AWAITING_SENDER_CONFIRMATION' && <button disabled={busy} className={button} onClick={() => void act(h, 'confirm-sender')}>Acknowledge release</button>}
          {receiverCanAct && h.status === 'AWAITING_RECEIVER_CONFIRMATION' && <button disabled={busy} className={button} onClick={() => void act(h, 'confirm-receiver')}>Accept receipt and custody</button>}
          <button disabled={busy} className="rounded border border-red-500 p-2 text-red-600" onClick={() => void act(h, 'dispute')}>Report discrepancy</button>
        </div>}
      </section>
    })}
  </main>
}
