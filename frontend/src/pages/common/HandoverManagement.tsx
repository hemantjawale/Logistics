import { useEffect, useState, useCallback } from 'react'
import { useParams } from 'react-router-dom'
import { ArrowLeftRight, CheckCircle2, AlertOctagon } from 'lucide-react'
import { api } from '../../lib/api'
import toast from 'react-hot-toast'

export default function HandoverManagement() {
  const { id: shipmentId } = useParams<{ id?: string }>()
  const [handovers, setHandovers] = useState<any[]>([])
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({})

  const loadHandovers = useCallback(async () => {
    try {
      const endpoint = shipmentId ? `/handovers/${shipmentId}` : '/handovers/organization/my'
      const res = await api.get(endpoint)
      setHandovers(res.data.handovers || [])
    } catch (err: any) {
      toast.error(err.message || 'Failed to load handovers')
    }
  }, [shipmentId])

  useEffect(() => {
    loadHandovers()
  }, [loadHandovers])

  async function handleSenderConfirm(h: any) {
    const sid = h.shipmentId?._id || h.shipmentId || shipmentId
    try {
      await api.patch(`/handovers/${sid}/${h._id}/confirm-sender`, { cargoCondition: 'GOOD' })
      toast.success('Sender confirmation recorded')
      loadHandovers()
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm sender handover')
    }
  }

  async function handleReceiverConfirm(h: any) {
    const sid = h.shipmentId?._id || h.shipmentId || shipmentId
    try {
      await api.patch(`/handovers/${sid}/${h._id}/confirm-receiver`, {
        verificationCode: otpInputs[h._id] || undefined,
        cargoCondition: 'GOOD',
      })
      toast.success('Receiver accepted handover & cargo responsibility transferred!')
      loadHandovers()
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm receiver handover')
    }
  }

  async function handleDispute(h: any) {
    const sid = h.shipmentId?._id || h.shipmentId || shipmentId
    const reason = window.prompt('Enter dispute / exception reason:')
    if (!reason) return
    try {
      await api.patch(`/handovers/${sid}/${h._id}/dispute`, {
        action: 'DISPUTED',
        reason,
        exceptionType: 'DAMAGED_CARGO',
      })
      toast.success('Handover disputed & exception logged')
      loadHandovers()
    } catch (err: any) {
      toast.error(err.message || 'Failed to dispute handover')
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black text-slate-900 dark:text-white">Digital Cargo Handovers</h1>
        <p className="text-xs text-slate-500">Dual-organization verification, OTP/QR confirmation, and chain-of-custody transfers</p>
      </div>

      <div className="space-y-4">
        {handovers.length === 0 && (
          <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-center text-xs text-slate-500">
            No handovers found for your active organization.
          </div>
        )}
        {handovers.map((h) => (
          <div key={h._id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ArrowLeftRight className="h-4 w-4 text-indigo-500" />
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  {h.sendingOrgId?.name || 'Sender'} → {h.receivingOrgId?.name || 'Receiver'}
                </span>
                {h.shipmentId?.referenceId && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 dark:bg-slate-800">
                    {h.shipmentId.referenceId}
                  </span>
                )}
              </div>
              <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300">
                {h.status}
              </span>
            </div>

            <div className="text-xs text-slate-500">
              Location: {h.handoverLocation?.name || 'TBD'} • Packages: {h.expectedPackageCount ?? '-'} • Method: {h.verificationMethod}
              {h.verificationCode && !h.receiverConfirmed && ` • Demo OTP: ${h.verificationCode}`}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {!h.senderConfirmed && h.status !== 'DISPUTED' && (
                <button
                  type="button"
                  onClick={() => handleSenderConfirm(h)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" /> Confirm as Sender
                </button>
              )}

              {h.senderConfirmed && !h.receiverConfirmed && h.status !== 'DISPUTED' && (
                <>
                  {(h.verificationMethod === 'OTP' || h.verificationMethod === 'QR') && (
                    <input
                      value={otpInputs[h._id] || ''}
                      onChange={(e) => setOtpInputs({ ...otpInputs, [h._id]: e.target.value })}
                      placeholder="Enter OTP / QR code"
                      className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs border border-slate-200 dark:border-white/10"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => handleReceiverConfirm(h)}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="h-4 w-4" /> Accept & Transfer Custody
                  </button>
                </>
              )}

              {h.status !== 'COMPLETED' && h.status !== 'DISPUTED' && (
                <button
                  type="button"
                  onClick={() => handleDispute(h)}
                  className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <AlertOctagon className="h-4 w-4" /> Report Discrepancy / Dispute
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
