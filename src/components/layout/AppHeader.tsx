import { Fragment } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  ChevronRight,
  LogOut,
  RotateCcw,
  Search,
  Settings,
  UserCircle,
} from 'lucide-react'
import { AppBrand } from '@/components/common/AppBrand'
import { ThemeToggle } from '@/components/common/ThemeToggle'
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
import { formatDate } from '@/utils/formatters'

interface AppHeaderProps {
  onOpenSearch: () => void
  onRequestLogout: () => void
}

const ROUTE_LABELS: Record<string, string> = {
  '/dashboard': 'Overview',
  '/documents': 'All documents',
  '/folders': 'Folders',
  '/categories': 'Categories & Tags',
  '/upload': 'Upload document',
  '/reminders': 'Reminders',
  '/backup': 'Backup & Recovery',
  '/profile': 'Profile',
  '/settings': 'Settings',
}

export function AppHeader({ onOpenSearch, onRequestLogout }: AppHeaderProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    dataMode,
    profile,
    documents,
    notifications,
    markAllNotificationsRead,
    resetDemoWorkspace,
  } = useAppState()
  const isApiMode = dataMode === 'api'

  const unreadCount = notifications.filter((n) => !n.read).length
  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform ?? '')

  const crumbs = (() => {
    const path = location.pathname
    if (path.startsWith('/documents/') && path.length > '/documents/'.length) {
      const docId = path.replace('/documents/', '')
      const doc = documents.find((d) => d.id === docId)
      return [
        { label: 'All documents', to: '/documents' },
        { label: doc?.title ?? 'Document preview' },
      ]
    }
    const label = ROUTE_LABELS[path] ?? 'DocBack'
    if (path === '/dashboard') {
      return [{ label: 'Home' }, { label: 'Overview' }]
    }
    return [{ label: 'Home', to: '/dashboard' }, { label }]
  })()

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas/95 px-4 backdrop-blur-sm md:px-6">
      {/* Left: mobile wordmark or desktop/tablet breadcrumbs */}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <div className="md:hidden">
          <AppBrand to="/dashboard" />
        </div>

        <nav
          aria-label="Breadcrumb"
          className="hidden min-w-0 items-center gap-1 text-[13px] text-ink-3 md:flex"
        >
          {crumbs.map((crumb, idx) => (
            <Fragment key={`${crumb.label}-${idx}`}>
              {idx > 0 && <ChevronRight className="size-3.5 shrink-0 text-ink-4" />}
              {crumb.to ? (
                <Link to={crumb.to} className="truncate hover:text-ink transition-colors">
                  {crumb.label}
                </Link>
              ) : (
                <span className="truncate font-medium text-ink">{crumb.label}</span>
              )}
            </Fragment>
          ))}
        </nav>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Desktop command search trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="hidden h-9 w-[240px] items-center gap-2 rounded-md border border-line bg-surface px-3 text-[13px] text-ink-4 shadow-[0_1px_1px_var(--sh-a)] transition-colors hover:border-line-strong lg:flex cursor-pointer"
        >
          <Search className="size-4 shrink-0" />
          <span className="flex-1 text-left">Search documents</span>
          <kbd className="inline-flex h-5 items-center justify-center rounded-xs border border-line bg-surface-2 px-1 font-sans text-[11px] font-medium text-ink-3">
            {isMac ? '⌘' : 'Ctrl'} K
          </kbd>
        </button>

        {/* Tablet/mobile search trigger */}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenSearch}
          aria-label="Search documents"
          className="lg:hidden"
        >
          <Search className="size-4" />
        </Button>

        <ThemeToggle />

        {/* Notifications dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Notifications"
              className="relative"
            >
              <Bell className="size-4" />
              {unreadCount > 0 && (
                <span className="tnum absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[10px] font-semibold leading-none text-white ring-2 ring-canvas">
                  {unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <span className="text-xs font-semibold text-ink">Notifications</span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  <CheckCheck className="size-3" />
                  Mark all read
                </button>
              )}
            </div>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-ink-3">
                No notifications right now.
              </div>
            ) : (
              notifications.map((item) => (
                <DropdownMenuItem
                  key={item.id}
                  onClick={() => item.linkTo && navigate(item.linkTo)}
                  className="flex flex-col items-start gap-0.5 py-2"
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">{item.title}</span>
                    {!item.read && <span className="size-2 shrink-0 rounded-full bg-primary" />}
                  </div>
                  <p className="line-clamp-2 text-xs text-ink-3">{item.message}</p>
                  <span className="text-[10px] text-ink-4">{formatDate(item.timestamp)}</span>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User profile menu on tablet / mobile */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Open user menu"
              className="ml-0.5 flex items-center gap-2 rounded-full p-0.5 transition-colors hover:bg-surface-2 lg:hidden cursor-pointer"
            >
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-primary-soft text-[11px] font-semibold text-on-soft ring-1 ring-inset ring-line">
                {profile.avatarInitials}
              </span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-semibold text-ink">{profile.fullName}</p>
              <p className="truncate text-xs text-ink-3">{profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/profile')}>
              <UserCircle className="size-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/settings')}>
              <Settings className="size-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onClick={resetDemoWorkspace}>
              <RotateCcw className="size-4" />
              {isApiMode ? 'Refresh workspace' : 'Reset demo data'}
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
    </header>
  )
}
