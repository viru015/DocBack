import { useState } from 'react'
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { ErrorBoundary } from '@/components/common/ErrorBoundary'
import { Button } from '@/components/ui/button'
import { useAppState } from '@/hooks/useAppState'
import { storageService } from '@/services/storageService'
import { getReminderStatus } from '@/utils/formatters'
import { AppHeader } from './AppHeader'
import { AppSidebar } from './AppSidebar'

export function AppLayout() {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    dataMode,
    isAuthenticated,
    isLoadingData,
    isWakingBackend,
    dataError,
    profile,
    documents,
    reminders,
    refreshWorkspaceData,
    logoutDemo,
  } = useAppState()
  const isApiMode = dataMode === 'api'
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
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-foreground"
      >
        Skip to main content
      </a>

      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={toggleCollapse}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onRequestLogout={() => setLogoutDialogOpen(true)}
        usedStorageBytes={usedStorageBytes}
        quotaBytes={profile.storageQuotaBytes}
        overdueRemindersCount={overdueRemindersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppHeader
          onOpenMobileMenu={() => setMobileOpen(true)}
          onRequestLogout={() => setLogoutDialogOpen(true)}
        />

        {isApiMode && isWakingBackend && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 border-b border-amber-500/35 bg-amber-500/10 px-4 py-2 text-xs text-foreground"
          >
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-500 shrink-0" />
            <span>
              Waking backend server... Free-tier instances sleep after inactivity (this may take up
              to ~3 minutes).
            </span>
          </div>
        )}

        {isApiMode && !isWakingBackend && dataError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-destructive/35 bg-destructive/10 px-4 py-2.5 text-xs text-foreground"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-destructive" />
              <span>{dataError}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isLoadingData}
              onClick={() => void refreshWorkspaceData()}
              className="h-7 gap-1.5 border-destructive/40 bg-background/80 text-xs hover:bg-background"
            >
              <RefreshCw className={`h-3 w-3 ${isLoadingData ? 'animate-spin' : ''}`} />
              {isLoadingData ? 'Retrying...' : 'Retry Connection'}
            </Button>
          </div>
        )}

        <main id="main-content" className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">
            <ErrorBoundary
              key={location.pathname}
              onReset={() => void refreshWorkspaceData()}
              homeHref="/dashboard"
            >
              <Outlet />
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <ConfirmationDialog
        open={logoutDialogOpen}
        onOpenChange={setLogoutDialogOpen}
        title="Sign out of DocBack?"
        description={
          isApiMode
            ? 'You will be signed out of your active DocBack account session and returned to login.'
            : 'Your local demo documents and preferences will remain saved in this browser until you sign back in.'
        }
        confirmLabel="Logout"
        variant="destructive"
        onConfirm={handleConfirmLogout}
      />
    </div>
  )
}
