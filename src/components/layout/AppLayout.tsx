import { useEffect, useState } from 'react'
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
import { CommandSearchDialog } from './CommandSearchDialog'
import { MobileNav } from './MobileNav'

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
  const [searchOpen, setSearchOpen] = useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setSearchOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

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
    <div className="flex min-h-screen w-full bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3 focus:py-2 focus:text-xs focus:font-medium focus:text-primary-fg"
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
          onOpenSearch={() => setSearchOpen(true)}
          onRequestLogout={() => setLogoutDialogOpen(true)}
        />

        {isApiMode && isWakingBackend && (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center justify-center gap-2 border-b border-warning/30 bg-warning-soft px-4 py-2 text-xs text-ink"
          >
            <Loader2 className="size-3.5 shrink-0 animate-spin text-warning" />
            <span>
              Waking backend server... Free-tier instances sleep after inactivity (this may take up
              to ~3 minutes).
            </span>
          </div>
        )}

        {isApiMode && !isWakingBackend && dataError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 border-b border-danger/30 bg-danger-soft px-4 py-2.5 text-xs text-ink"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="size-4 shrink-0 text-danger" />
              <span>{dataError}</span>
            </div>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={isLoadingData}
              onClick={() => void refreshWorkspaceData()}
              className="h-7 text-xs"
            >
              <RefreshCw className={`size-3 ${isLoadingData ? 'animate-spin' : ''}`} />
              {isLoadingData ? 'Retrying...' : 'Retry Connection'}
            </Button>
          </div>
        )}

        <main
          id="main-content"
          className="flex-1 px-4 py-5 pb-24 sm:px-6 md:py-6 md:pb-8 lg:px-8"
        >
          <div className="mx-auto w-full max-w-[1160px]">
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

      <MobileNav
        overdueRemindersCount={overdueRemindersCount}
        onRequestLogout={() => setLogoutDialogOpen(true)}
      />

      <CommandSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />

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
