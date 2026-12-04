import { NavLink } from 'react-router-dom'
import {
  ArchiveRestore,
  BellRing,
  ChevronLeft,
  ChevronRight,
  Files,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Settings,
  Tags,
  UserCircle,
  X,
} from 'lucide-react'
import { AppBrand } from '@/components/common/AppBrand'
import { Button } from '@/components/ui/button'
import { STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes, getStorageUsagePercentage } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface AppSidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
  onRequestLogout: () => void
  usedStorageBytes: number
  quotaBytes?: number
  overdueRemindersCount: number
}

const PRIMARY_NAV = [
  { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
  { label: 'My Documents', to: '/documents', icon: Files },
  { label: 'My Folders', to: '/folders', icon: FolderKanban },
  { label: 'Categories', to: '/categories', icon: Tags },
  { label: 'Reminders', to: '/reminders', icon: BellRing },
  { label: 'Backup & Recovery', to: '/backup', icon: ArchiveRestore },
] as const

const ACCOUNT_NAV = [
  { label: 'Profile', to: '/profile', icon: UserCircle },
  { label: 'Settings', to: '/settings', icon: Settings },
] as const

export function AppSidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  onRequestLogout,
  usedStorageBytes,
  quotaBytes = STORAGE_QUOTA_BYTES,
  overdueRemindersCount,
}: AppSidebarProps) {
  const storagePct = getStorageUsagePercentage(usedStorageBytes, quotaBytes)

  const renderNavContent = (isMobile: boolean) => {
    const isCompact = !isMobile && collapsed

    return (
      <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        {/* Top brand bar */}
        <div
          className={cn(
            'flex h-16 items-center border-b border-sidebar-border px-4',
            isCompact ? 'justify-center px-2' : 'justify-between',
          )}
        >
          <AppBrand collapsed={isCompact} to="/dashboard" showTagline={!isCompact} />

          {isMobile ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </Button>
          ) : (
            !isCompact && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={onToggleCollapse}
                aria-label="Collapse sidebar"
                title="Collapse sidebar"
              >
                <ChevronLeft className="h-4 w-4 text-muted-foreground" />
              </Button>
            )
          )}
        </div>

        {!isMobile && isCompact && (
          <div className="flex justify-center border-b border-sidebar-border py-2">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              title="Expand sidebar"
            >
              <ChevronRight className="h-4 w-4 text-muted-foreground" />
            </Button>
          </div>
        )}

        {/* Navigation links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-6" aria-label="Main navigation">
          <div className="space-y-1">
            {!isCompact && (
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Workspace
              </p>
            )}
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon
              const showBadge = item.to === '/reminders' && overdueRemindersCount > 0
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => isMobile && onCloseMobile()}
                  title={isCompact ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isCompact && 'justify-center px-2',
                      isActive
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                        )}
                      />
                      {!isCompact && (
                        <span className="flex-1 truncate">{item.label}</span>
                      )}
                      {!isCompact && showBadge && (
                        <span className="rounded-full bg-red-500/15 px-1.5 py-0.5 text-[11px] font-semibold text-red-500">
                          {overdueRemindersCount}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>

          <div className="space-y-1">
            {!isCompact && (
              <p className="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                Account
              </p>
            )}
            {ACCOUNT_NAV.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => isMobile && onCloseMobile()}
                  title={isCompact ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group flex items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors',
                      isCompact && 'justify-center px-2',
                      isActive
                        ? 'bg-primary/15 text-primary'
                        : 'text-muted-foreground hover:bg-secondary/70 hover:text-foreground',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                        )}
                      />
                      {!isCompact && <span className="truncate">{item.label}</span>}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        </nav>

        {/* Bottom storage indicator + Logout */}
        <div className="border-t border-sidebar-border p-3 space-y-3">
          {!isCompact && (
            <div className="rounded-xl border border-border bg-card/60 p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-foreground">Vault Storage</span>
                <span className="text-muted-foreground">{storagePct}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                <div
                  className="h-full rounded-full bg-accent transition-all"
                  style={{ width: `${storagePct}%` }}
                />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {formatBytes(usedStorageBytes)} of {formatBytes(quotaBytes, 0)}
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              if (isMobile) onCloseMobile()
              onRequestLogout()
            }}
            title={isCompact ? 'Logout' : undefined}
            className={cn(
              'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive cursor-pointer',
              isCompact && 'justify-center px-2',
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isCompact && <span>Logout</span>}
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'hidden lg:block shrink-0 transition-all duration-200',
          collapsed ? 'w-[72px]' : 'w-64',
        )}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw]">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  )
}
