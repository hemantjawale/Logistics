import { randomInt } from 'node:crypto'
import { OtpCode } from '../models/OtpCode.js'
import { hashPassword, verifyPassword } from '../utils/password.js'
import { sendOtpEmail } from './emailService.js'

function generateOtp() {
  return String(randomInt(100000, 1000000))
}

export async function sendOtp({ email, purpose }) {
  email = email.trim().toLowerCase()
  const code = generateOtp()
  const codeHash = await hashPassword(code)

  await OtpCode.create({ email, codeHash, purpose })

  if (email) {
    await sendOtpEmail(email, code, purpose)
  }
}

export async function verifyOtp({ email, purpose, code }) {
  email = email.trim().toLowerCase()
  const record = await OtpCode.findOne({ email, purpose, createdAt: { $gt: new Date(Date.now() - 300000) } }).sort({ createdAt: -1 })
  if (!record) return false
  const ok = await verifyPassword(code, record.codeHash)
  if (!ok) return false

  // Delete after successful verification
  await OtpCode.deleteMany({ email, purpose })
  return true
}