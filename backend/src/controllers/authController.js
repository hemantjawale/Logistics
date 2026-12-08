import { z } from 'zod'
import { registerUser, loginUser } from '../services/authService.js'
import { createLoginNotification } from '../services/notificationService.js'
import { randomBytes, createHash } from 'node:crypto'
import { PasswordResetToken } from '../models/PasswordResetToken.js'
import { sendEmail } from '../services/emailService.js'
import { env } from '../config/env.js'

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().min(10).max(15),
  password: z.string().min(6),
  role: z.enum(['DRIVER', 'CUSTOMER']),
})

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
})

const forgotPasswordSchema = z.object({
  email: z.string().email(),
})

const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/),
  newPassword: z.string().min(6),
})

export async function register(req, res) {
  const data = registerSchema.parse(req.body)

  const { user, token } = await registerUser(data)

  res.json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      driverApprovalStatus: user.driverApprovalStatus,
    },
  })
}

export async function login(req, res) {
  const data = loginSchema.parse(req.body)
  const { user, token } = await loginUser(data)

  // Track automated login notification
  createLoginNotification(user).catch(err => console.error('Failed to create login notification:', err))

  res.json({
    token,
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      driverApprovalStatus: user.driverApprovalStatus,
    },
  })
}

export async function forgotPassword(req, res) {
  const { email } = forgotPasswordSchema.parse(req.body)

  // Look up user by email; if not found, return success (do not leak)
  const { User } = await import('../models/User.js')
  const user = await User.findOne({ email: email.trim().toLowerCase() }).lean()

  if (user) {
    const token = randomBytes(32).toString('hex')
    await PasswordResetToken.deleteMany({ userId: user._id })
    await PasswordResetToken.create({ userId: user._id, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + 30 * 60 * 1000) })
    const url = new URL('/forgot-password', env.CORS_ORIGIN)
    url.searchParams.set('token', token)
    await sendEmail({ to: user.email, subject: 'Reset your password', text: 'Open this link to reset your password within 30 minutes: ' + url.href })
  }

  res.json({ success: true })
}

export async function resetPassword(req, res) {
  const { token, newPassword } = resetPasswordSchema.parse(req.body)
  const record = await PasswordResetToken.findOneAndDelete({ tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt: { $gt: new Date() } })
  const { User } = await import('../models/User.js')
  const user = record && await User.findById(record.userId)
  if (!user) return res.status(400).json({ error: { message: 'Invalid or expired reset link' } })

  const { hashPassword } = await import('../utils/password.js')
  user.passwordHash = await hashPassword(newPassword)
  await user.save()

  res.json({ success: true })
}

export async function me(req, res) {
  const u = req.user
  res.json({
    user: {
      id: u._id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      role: u.role,
      driverApprovalStatus: u.driverApprovalStatus,
    },
  })
}

export async function listUsers(req, res) {
  const { User } = await import('../models/User.js')
  const { role } = req.query
  const query = role ? { role } : {}
  const users = await User.find(query).select('name email phone role').lean()
  res.json({ users })
}
