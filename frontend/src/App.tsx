import { lazy, Suspense } from 'react'
const LogisticsServices = lazy(() => import('./pages/common/LogisticsServices'))
import { Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'

import { ProtectedRoute } from './auth/ProtectedRoute'
import { Layout } from './components/Layout'

const Landing = lazy(() => import('./pages/common/Landing'))
const Login = lazy(() => import('./pages/common/Login'))
const Register = lazy(() => import('./pages/common/Register'))
const ForgotPassword = lazy(() => import('./pages/common/ForgotPassword'))
const Dashboard = lazy(() => import('./pages/common/Dashboard'))
const Shipments = lazy(() => import('./pages/common/Shipments'))
const ShipmentDetail = lazy(() => import('./pages/common/ShipmentDetail'))
const Fleet = lazy(() => import('./pages/manager/Fleet'))
const FleetPerformance = lazy(() => import('./pages/manager/FleetPerformance'))
const Payments = lazy(() => import('./pages/common/Payments'))
const Analytics = lazy(() => import('./pages/manager/Analytics'))
const Driver = lazy(() => import('./pages/driver/Driver'))
const Drivers = lazy(() => import('./pages/manager/Drivers'))
const DriverDetail = lazy(() => import('./pages/manager/DriverDetail'))
const Notifications = lazy(() => import('./pages/common/Notifications'))
const AuditLogs = lazy(() => import('./pages/manager/AuditLogs'))
const DriverEarnings = lazy(() => import('./pages/driver/DriverEarnings'))
const CustomerCreateShipment = lazy(() => import('./pages/customer/CustomerCreateShipment'))
const PendingApprovals = lazy(() => import('./pages/manager/PendingApprovals'))
const Documents = lazy(() => import('./pages/manager/Documents'))
const IotMonitor = lazy(() => import('./pages/manager/IotMonitor'))
const Profile = lazy(() => import('./pages/common/Profile'))
const OnboardingHub = lazy(() => import('./pages/manager/onboarding/OnboardingHub'))
const VehicleOnboarding = lazy(() => import('./pages/manager/onboarding/VehicleOnboarding'))
const DriverOnboarding = lazy(() => import('./pages/manager/onboarding/DriverOnboarding'))
const ShipmentPassport = lazy(() => import('./pages/common/ShipmentPassport'))
const PublicPassportVerify = lazy(() => import('./pages/common/PublicPassportVerify'))
const CollaborationRoom = lazy(() => import('./pages/common/CollaborationRoom'))
const JourneyBuilder = lazy(() => import('./pages/common/JourneyBuilder'))
const HandoverManagement = lazy(() => import('./pages/common/HandoverManagement'))
const Organizations = lazy(() => import('./pages/common/Organizations'))
const Marketplace = lazy(() => import('./pages/common/Marketplace'))
const ControlTower = lazy(() => import('./pages/common/ControlTower'))
import { getAppType } from './utils/subdomainUtils'
import VapiWidget from './components/VapiWidget'

export default function App() {
  const appType = getAppType()
  const isCustomer = appType === 'CUSTOMER'
  const isManager = appType === 'MANAGER'

  const vapiApiKey = import.meta.env.VITE_VAPI_PUBLIC_API_KEY
  const vapiAssistantId = import.meta.env.VITE_VAPI_ASSISTANT_ID

  return (
    <>
      <Toaster />
      {vapiApiKey && vapiAssistantId && (
        <VapiWidget apiKey={vapiApiKey} assistantId={vapiAssistantId} />
      )}
      <Suspense fallback={<div role="status" className="p-8 text-center">Loading…</div>}>
      <Routes>
        <Route
          path="/"
          element={isCustomer ? <Landing /> : <Navigate to="/app/dashboard" replace />}
        />
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/verify/shipment/:referenceId" element={<PublicPassportVerify />} />
        {/* Managers cannot register; they must be seeded/created by admins */}
        <Route
          path="/register"
          element={!isManager ? <Register /> : <Navigate to="/login" replace />}
        />

        <Route
          path="/app"
          element={
            <ProtectedRoute>
              <Layout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/app/dashboard" replace />} />
          <Route path="services" element={<LogisticsServices />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="shipments" element={<Shipments />} />
          <Route path="shipment/:id" element={<ShipmentDetail />} />

          {/* Customer Specific */}
          <Route
            path="create-shipment"
            element={
              <ProtectedRoute roles={['CUSTOMER']}>
                <CustomerCreateShipment />
              </ProtectedRoute>
            }
          />

          <Route
            path="fleet"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <Fleet />
              </ProtectedRoute>
            }
          />
          <Route
            path="fleet-performance"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <FleetPerformance />
              </ProtectedRoute>
            }
          />
          <Route
            path="iot-monitor"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <IotMonitor />
              </ProtectedRoute>
            }
          />
          <Route
            path="drivers"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <Drivers />
              </ProtectedRoute>
            }
          />

          {/* Onboarding */}
          <Route
            path="onboarding"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <OnboardingHub />
              </ProtectedRoute>
            }
          />
          <Route
            path="onboarding/vehicle"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <VehicleOnboarding />
              </ProtectedRoute>
            }
          />
          <Route
            path="onboarding/driver"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <DriverOnboarding />
              </ProtectedRoute>
            }
          />

          {/* Manager Approvals & Documents */}
          <Route
            path="approvals"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <PendingApprovals />
              </ProtectedRoute>
            }
          />
          <Route
            path="documents"
            element={
              <ProtectedRoute roles={['MANAGER', 'DRIVER', 'CUSTOMER']}>
                <Documents />
              </ProtectedRoute>
            }
          />
          <Route
            path="documents/:category"
            element={
              <ProtectedRoute roles={['MANAGER', 'DRIVER', 'CUSTOMER']}>
                <Documents />
              </ProtectedRoute>
            }
          />

          <Route path="payments" element={<Payments />} />

          {/* Driver Earnings */}
          <Route
            path="earnings"
            element={
              <ProtectedRoute roles={['DRIVER']}>
                <DriverEarnings />
              </ProtectedRoute>
            }
          />

          <Route
            path="analytics"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <Analytics />
              </ProtectedRoute>
            }
          />
          <Route
            path="audit"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <AuditLogs />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver"
            element={
              <ProtectedRoute roles={['DRIVER']}>
                <Driver />
              </ProtectedRoute>
            }
          />
          <Route
            path="driver/:id"
            element={
              <ProtectedRoute roles={['MANAGER']}>
                <DriverDetail />
              </ProtectedRoute>
            }
          />
          <Route path="profile" element={<Profile />} />
          <Route path="notifications" element={<Notifications />} />

          {/* LogiTHON 2026 Enterprise Ecosystem Routes */}
          <Route path="passport/:id" element={<ShipmentPassport />} />
          <Route path="collaboration/:id" element={<CollaborationRoom />} />
          <Route path="journey/:id" element={<JourneyBuilder />} />
          <Route path="handovers" element={<HandoverManagement />} />
          <Route path="handovers/:id" element={<HandoverManagement />} />
          <Route path="organizations" element={<Organizations />} />
          <Route path="marketplace" element={<Marketplace />} />
          <Route path="control-tower" element={<ControlTower />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </>
  )
}
