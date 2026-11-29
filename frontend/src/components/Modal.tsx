import { Dialog, DialogPanel, DialogTitle } from '@headlessui/react'
import { X } from 'lucide-react'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}

export default function Modal({ isOpen, onClose, title, children }: ModalProps) {
  return <Dialog open={isOpen} onClose={onClose} className="relative z-[5000]">
    <div className="fixed inset-0 bg-slate-950/40 backdrop-blur-sm" aria-hidden="true" />
    <div className="fixed inset-0 overflow-y-auto p-4">
      <div className="flex min-h-full items-center justify-center">
        <DialogPanel className="relative w-full max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-white/10 dark:bg-slate-900">
          <div className="mb-6 flex items-center justify-between gap-4">
            <DialogTitle className="text-xl font-bold text-slate-900 dark:text-white">{title}</DialogTitle>
            <button type="button" aria-label="Close dialog" onClick={onClose} className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-white/10"><X className="h-5 w-5" /></button>
          </div>
          {children}
        </DialogPanel>
      </div>
    </div>
  </Dialog>
}
