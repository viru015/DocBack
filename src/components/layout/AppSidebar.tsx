import { Link, NavLink, useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  BellRing,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  Files,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Moon,
  Settings,
  Shapes,
  Sun,
  Upload,
  UserCircle,
  X,
} from 'lucide-react'
import { AppBrand } from '@/components/common/AppBrand'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAppState } from '@/hooks/useAppState'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'
import { STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes, getStorageUsagePercentage } from '@/utils/formatters'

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

const NAV_GROUPS = [
  {
    group: 'Library',
    items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
      { label: 'All documents', to: '/documents', icon: Files },
      { label: 'Folders', to: '/folders', icon: FolderKanban },
      { label: 'Categories & Tags', to: '/categories', icon: Shapes },
    ],
  },
  {
    group: 'Safety',
    items: [
      { label: 'Reminders', to: '/reminders', icon: BellRing },
      { label: 'Backup & Recovery', to: '/backup', icon: ArchiveRestore },
    ],
  },
  {
    group: 'Account',
    items: [
      { label: 'Profile', to: '/profile', icon: UserCircle },
      { label: 'Settings', to: '/settings', icon: Settings },
    ],
  },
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
  const navigate = useNavigate()
  const { profile } = useAppState()
  const { theme, toggleTheme } = useTheme()
  const storagePct = getStorageUsagePercentage(usedStorageBytes, quotaBytes)

  const renderSidebarBody = (compact: boolean, isOverlay: boolean) => (
    <div className="flex h-full flex-col border-r border-line bg-canvas-elev text-ink">
      {/* Brand header */}
      <div
        className={cn(
          'flex h-14 shrink-0 items-center',
          compact ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <AppBrand collapsed={compact} to="/dashboard" />
        {isOverlay ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          >
            <X className="size-4" />
          </Button>
        ) : (
          !compact && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden lg:inline-flex text-ink-3"
            >
              <ChevronLeft className="size-4" />
            </Button>
          )
        )}
      </div>

      {!isOverlay && compact && (
        <div className="hidden justify-center pb-2 lg:flex">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="text-ink-3"
          >
            <ChevronRight className="size-4" />
          </Button>
        </div>
      )}

      {/* Primary Upload action */}
      <div className={cn('px-3', compact && 'flex justify-center px-2')}>
        {compact ? (
          <Button
            type="button"
            size="icon"
            onClick={() => {
              if (isOverlay) onCloseMobile()
              navigate('/upload')
            }}
            aria-label="Upload document"
            title="Upload document"
          >
            <Upload className="size-4" />
          </Button>
        ) : (
          <Button
            type="button"
            className="w-full"
            onClick={() => {
              if (isOverlay) onCloseMobile()
              navigate('/upload')
            }}
          >
            <Upload className="size-4" />
            Upload documents
          </Button>
        )}
      </div>

      {/* Navigation */}
      <nav
        className="flex-1 overflow-y-auto px-3 pb-2"
        aria-label="Workspace navigation"
      >
        {NAV_GROUPS.map((group, gi) => (
          <div key={group.group}>
            {!compact ? (
              <div className="px-2.5 pb-1 pt-5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-4">
                {group.group}
              </div>
            ) : (
              gi > 0 && <span className="mx-auto my-2.5 block h-px w-6 bg-line" />
            )}

            {group.items.map((item) => {
              const Icon = item.icon
              const badge = item.to === '/reminders' ? overdueRemindersCount : 0
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => isOverlay && onCloseMobile()}
                  title={compact ? item.label : undefined}
                  className={({ isActive }) =>
                    cn(
                      'group relative mb-0.5 flex items-center rounded-md transition-colors',
                      compact ? 'size-10 w-full justify-center' : 'h-9 gap-2.5 px-2.5 text-[13.5px]',
                      isActive
                        ? 'bg-primary-soft font-medium text-on-soft'
                        : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <Icon
                        className={cn(
                          compact ? 'size-5' : 'size-[18px]',
                          isActive ? 'text-primary' : 'text-ink-3 group-hover:text-ink-2',
                        )}
                        strokeWidth={1.75}
                      />
                      {!compact && <span className="flex-1 truncate">{item.label}</span>}
                      {!compact && badge > 0 && (
                        <span className="tnum rounded-full bg-warning-soft px-1.5 text-[11px] font-semibold leading-[18px] text-warning">
                          {badge}
                        </span>
                      )}
                      {compact && badge > 0 && (
                        <span className="absolute right-2 top-2 size-2 rounded-full bg-warning ring-2 ring-canvas-elev" />
                      )}
                    </>
                  )}
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Storage widget */}
      {!compact && (
        <div className="m-3 rounded-md border border-line bg-surface p-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-ink-2">Storage</span>
            <span className="tnum text-ink-3">
              {formatBytes(usedStorageBytes)} of {formatBytes(quotaBytes, 0)}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
            <div
              className={cn(
                'h-full rounded-full transition-[width] duration-500 ease-out',
                storagePct > 85 ? 'bg-warning' : 'bg-primary',
              )}
              style={{ width: `${storagePct}%` }}
            />
          </div>
          <Link
            to="/backup"
            onClick={() => isOverlay && onCloseMobile()}
            className="mt-2.5 inline-flex items-center gap-0.5 text-xs font-medium text-primary hover:underline"
          >
            Manage backups <ChevronRight className="size-3" />
          </Link>
        </div>
      )}

      {/* User profile menu */}
      <div className="border-t border-line p-2">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className={cn(
                'flex w-full items-center gap-3 rounded-md text-left transition-colors hover:bg-surface-2 cursor-pointer',
                compact ? 'justify-center p-1.5' : 'p-2',
              )}
            >
              <span className="inline-flex size-8 shrink-0 select-none items-center justify-center rounded-full bg-primary-soft text-xs font-semibold text-on-soft ring-1 ring-inset ring-line">
                {profile.avatarInitials}
              </span>
              {!compact && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-ink">
                      {profile.fullName}
                    </span>
                    <span className="block truncate text-xs text-ink-3">{profile.email}</span>
                  </span>
                  <ChevronsUpDown className="size-4 text-ink-4" />
                </>
              )}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align={compact ? 'start' : 'end'} className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-semibold text-ink">{profile.fullName}</p>
              <p className="truncate text-xs text-ink-3">{profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                if (isOverlay) onCloseMobile()
                navigate('/profile')
              }}
            >
              <UserCircle className="size-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem
              onClick={() => {
                if (isOverlay) onCloseMobile()
                navigate('/settings')
              }}
            >
              <Settings className="size-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
              {theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onRequestLogout}
              className="text-danger focus:bg-danger-soft focus:text-danger"
            >
              <LogOut className="size-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )

  return (
    <>
      {/* Tablet (md..lg): clean 68px icon rail; Desktop (lg+): 256px sidebar or collapsible rail */}
      <aside className="sticky top-0 hidden h-screen shrink-0 md:flex lg:hidden w-[68px]">
        <div className="w-[68px]">{renderSidebarBody(true, false)}</div>
      </aside>

      <aside
        className={cn(
          'sticky top-0 hidden h-screen shrink-0 transition-[width] duration-200 lg:flex',
          collapsed ? 'w-[68px]' : 'w-[256px]',
        )}
      >
        <div className="w-full">{renderSidebarBody(collapsed, false)}</div>
      </aside>

      {/* Mobile optional drawer fallback */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <button
            type="button"
            aria-label="Close menu backdrop"
            onClick={onCloseMobile}
            className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw]">
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  )
}
