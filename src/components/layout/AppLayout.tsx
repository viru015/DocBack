import { useState } from 'react'
import { Navigate, Outlet, useNavigate } from 'react-router-dom'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { useAppState } from '@/context/AppStateContext'
import { storageService } from '@/services/storageService'
import { getReminderStatus } from '@/utils/formatters'
import { AppHeader } from './AppHeader'
import { AppSidebar } from './AppSidebar'

export function AppLayout() {
  const navigate = useNavigate()
  const { isAuthenticated, documents, reminders, logoutDemo } = useAppState()
  const [collapsed, setCollapsed] = useState(() => storageService.getSidebarCollapsed())
  const [mobileOpen, setMobileOpen] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev
      storageService.setSidebarCollapsed(next)
      return next
    })
  }

  const usedStorageBytes = documents.reduce((sum, doc) => sum + doc.fileSizeBytes, 0)
  const overdueRemindersCount = reminders.filter(
    (rem) => getReminderStatus(rem) === 'overdue',
  ).length

  const handleConfirmLogout = () => {
    logoutDemo()
    navigate('/login')
  }

  return (
    <div className="flex min-h-screen w-full bg-background text-foreground">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onRequestLogout={() => setLogoutDialogOpen(true)}
        usedStorageBytes={usedStorageBytes}
        overdueRemindersCount={overdueRemindersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          onOpenMobileMenu={() => setMobileOpen(true)}
          onRequestLogout={() => setLogoutDialogOpen(true)}
        />

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>

      <ConfirmationDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        title="Sign out of DocBack?"
        description="Your local demo documents and preferences will remain saved in this browser until you sign back in."
        confirmLabel="Logout"
        variant="destructive"
        onConfirm={handleConfirmLogout}
      />
    </div>
  )
}
