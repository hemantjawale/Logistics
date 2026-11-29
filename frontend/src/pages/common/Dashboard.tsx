import { useAuth } from '../../auth/AuthContext'
import ManagerDashboard from '../manager/ManagerDashboard.tsx'
import DriverDashboard from '../driver/DriverDashboard.tsx'
import CustomerDashboard from '../customer/CustomerDashboard.tsx'

export default function Dashboard() {
  const { user } = useAuth()
  if (user?.role === 'MANAGER') return <ManagerDashboard />
  if (user?.role === 'DRIVER') return <DriverDashboard />
  if (user?.role === 'CUSTOMER') return <CustomerDashboard />

  return (
    <div className="flex items-center justify-center min-h-[60vh] text-slate-500 font-bold">
      Unauthorized Access or Unknown Role
    </div>
  )
}
