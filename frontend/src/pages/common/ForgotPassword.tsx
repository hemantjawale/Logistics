import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../lib/api'
import { TopNav } from '../../components/TopNav'
import { getErrorMessage } from '../../utils/errorHandler'
import { getAppType } from '../../utils/subdomainUtils'

export default function ForgotPassword() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const [email, setEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (token) await api.post('/auth/reset-password', { token, newPassword })
      else await api.post('/auth/forgot-password', { email: email.trim(), app: getAppType().toLowerCase() })
      setDone(true)
    } catch (error) { setError(getErrorMessage(error)) }
    finally { setBusy(false) }
  }
  return <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
    <TopNav />
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-3xl font-bold">{token ? 'Choose a new password' : 'Reset your password'}</h1>
      {done ? <p role="status" className="my-6">{token ? 'Your password has been updated. You can now sign in.' : 'If this email is registered, a password reset link has been sent. Check your inbox.'}</p> : <form onSubmit={submit} className="mt-6 space-y-5">
        <p className="text-slate-500">{token ? 'This reset link expires after 30 minutes.' : 'Enter your email to receive a password reset link.'}</p>
        {error && <p role="alert" className="text-red-600">{error}</p>}
        {token ? <label className="block">New password<input type="password" autoComplete="new-password" minLength={6} required value={newPassword} onChange={e => setNewPassword(e.target.value)} className="input-glass mt-2 w-full" /></label> : <label className="block">Email<input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} className="input-glass mt-2 w-full" /></label>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : token ? 'Update password' : 'Send reset link'}</button>
      </form>}
      <Link className="mt-6 inline-block text-blue-600 underline" to={`/login?app=${getAppType().toLowerCase()}`}>Back to sign in</Link>
    </main>
  </div>
}
