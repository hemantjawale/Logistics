import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api } from '../../lib/api'

export default function ForgotPassword() {
  const [params] = useSearchParams()
  const token = params.get('token')
  const [email, setEmail] = useState('')
  const [newPassword, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      await api.post(token ? '/auth/reset-password' : '/auth/forgot-password', token ? { token, newPassword } : { email: email.trim() })
      setMessage(token ? 'Password updated. You can now sign in.' : 'If an account exists, a password reset link has been sent to its email address.')
      setDone(true)
    } catch {
      setMessage(token ? 'This link is invalid or expired. Request a new password reset link.' : 'Could not request a reset link. Please try again.')
    } finally { setBusy(false) }
  }
  return <main className="min-h-screen grid place-items-center bg-slate-100 dark:bg-slate-950 p-6">
    <form onSubmit={submit} className="w-full max-w-md space-y-5 rounded-2xl bg-white dark:bg-slate-900 p-8 shadow">
      <h1 className="text-2xl font-bold">Reset your password</h1>
      {!done && <>
        <label className="block">{token ? 'New password' : 'Email address'}
          <input className="mt-2 block w-full rounded border p-3 text-slate-900" required type={token ? 'password' : 'email'} autoComplete={token ? 'new-password' : 'email'} minLength={token ? 6 : undefined} value={token ? newPassword : email} onChange={e => token ? setPassword(e.target.value) : setEmail(e.target.value)} />
        </label>
        <button disabled={busy} className="rounded bg-blue-600 p-3 text-white disabled:opacity-50">{busy ? 'Please wait…' : token ? 'Save new password' : 'Send reset link'}</button>
      </>}
      {message && <p role="status">{message}</p>}
      <Link className="block text-blue-600" to={`/login?app=${params.get('app') || 'customer'}`}>Back to sign in</Link>
      {token && <a className="block text-blue-600" href="/forgot-password">Request a new reset link</a>}
    </form>
  </main>
}
