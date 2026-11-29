import { useQueryClient } from '@tanstack/react-query'
/* eslint-disable react-refresh/only-export-components */

import { createContext, useContext, useEffect, useCallback, useState } from 'react'
import type { ReactNode } from 'react'
import type { Socket } from 'socket.io-client'

import { api } from '../lib/api'
import { connectSocket } from '../lib/socket'

export type Role = 'MANAGER' | 'DRIVER' | 'CUSTOMER' | 'ADMIN'
export type DriverApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED'

export type OrganizationSummary = {
  _id: string
  name: string
  slug?: string
  orgType: string
  verificationStatus?: string
  logo?: string
}

export type OrganizationMembershipSummary = {
  membershipId: string
  orgRole: string
  status: string
  permissions: Record<string, boolean>
  organization: OrganizationSummary
}

export type User = {
  id: string
  _id?: string
  name: string
  email: string
  phone: string
  role: Role
  activeOrganizationId?: string
  driverApprovalStatus?: DriverApprovalStatus
  onboardingStatus?: string
  bankDetails?: {
    accountNumber?: string
    ifscCode?: string
    bankName?: string
    holderName?: string
  }
  performanceRating?: number
  awards?: string[]
  licenseNumber?: string
  createdAt?: string
}

type RegisterPayload = {
  name: string
  email: string
  phone: string
  password: string
  role: Role
}

type AuthContextValue = {
  token: string | null
  user: User | null
  socket: Socket | null
  isLoading: boolean
  organizations: OrganizationMembershipSummary[]
  activeOrganization: OrganizationMembershipSummary | null
  activeOrganizationId: string | null
  switchOrganization: (organizationId: string) => Promise<void>
  refreshOrganizations: () => Promise<void>
  login: (email: string, password: string) => Promise<User>
  register: (payload: RegisterPayload) => Promise<User>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('token'))
  const [user, setUser] = useState<User | null>(() => {
    const raw = localStorage.getItem('user')
    try { return raw ? (JSON.parse(raw) as User) : null } catch { return null }
  })
  const [isLoading, setIsLoading] = useState(true)
  const [socket, setSocket] = useState<Socket | null>(null)

  const [organizations, setOrganizations] = useState<OrganizationMembershipSummary[]>([])
  const [activeOrganizationId, setActiveOrganizationId] = useState<string | null>(
    () => localStorage.getItem('activeOrganizationId')
  )

  const refreshOrganizations = useCallback(async () => {
    try {
      const res = await api.get('/organizations/my')
      const orgs: OrganizationMembershipSummary[] = res.data.organizations || []
      setOrganizations(orgs)
      const serverActive = res.data.activeOrganizationId
      const stored = localStorage.getItem('activeOrganizationId')
      const resolved =
        (stored && orgs.some((o) => o.organization._id === stored) ? stored : null) ||
        serverActive ||
        orgs.find((o) => o.status === 'ACTIVE')?.organization._id ||
        null

      if (resolved) {
        localStorage.setItem('activeOrganizationId', resolved)
        setActiveOrganizationId(resolved)
      }
    } catch {
      // Non-fatal if user has no orgs yet
    }
  }, [])

  const switchOrganization = useCallback(async (organizationId: string) => {
    await api.post('/organizations/switch', { organizationId })
    localStorage.setItem('activeOrganizationId', organizationId)
    setActiveOrganizationId(organizationId)
    queryClient.invalidateQueries()
  }, [queryClient])

  const logout = useCallback(() => {
    queryClient.clear()
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    localStorage.removeItem('activeOrganizationId')
    setToken(null)
    setUser(null)
    setOrganizations([])
    setActiveOrganizationId(null)
  }, [queryClient])

  useEffect(() => {
    async function init() {
      const savedToken = localStorage.getItem('token')
      if (!savedToken) {
        setIsLoading(false)
        return
      }

      try {
        const res = await api.get('/auth/me')
        const { user: u } = res.data
        setUser(u)
        localStorage.setItem('user', JSON.stringify(u))
        await refreshOrganizations()
      } catch (err) {
        console.error('Session verification failed:', err)
        logout()
      } finally {
        setIsLoading(false)
      }
    }
    init()
  }, [logout, refreshOrganizations])

  useEffect(() => {
    if (!token) {
      socket?.disconnect()
      setSocket(null)
      return
    }

    socket?.disconnect()
    const s = connectSocket(token)
    setSocket(s)

    return () => {
      s.disconnect()
      setSocket(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  async function login(email: string, password: string) {
    const res = await api.post('/auth/login', { email: email.trim(), password })
    const { token: t, user: u } = res.data
    if (!u.id && u._id) u.id = u._id

    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(u))
    setToken(t)
    setUser(u)
    await refreshOrganizations()
    return u
  }

  async function register(payload: RegisterPayload) {
    const res = await api.post('/auth/register', { ...payload, email: payload.email.trim(), phone: payload.phone.trim() })
    const { token: t, user: u } = res.data
    if (!u.id && u._id) u.id = u._id

    localStorage.setItem('token', t)
    localStorage.setItem('user', JSON.stringify(u))
    setToken(t)
    setUser(u)
    await refreshOrganizations()
    return u
  }

  const activeOrganization =
    organizations.find((o) => o.organization._id === activeOrganizationId) || null

  const value: AuthContextValue = {
    token,
    user,
    socket,
    isLoading,
    organizations,
    activeOrganization,
    activeOrganizationId,
    switchOrganization,
    refreshOrganizations,
    login,
    register,
    logout,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
