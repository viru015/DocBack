import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  Bell,
  CheckCheck,
  LogOut,
  Menu,
  RotateCcw,
  Settings,
  Upload,
  UserCircle,
} from 'lucide-react'
import { SearchBar } from '@/components/common/SearchBar'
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
  onOpenMobileMenu: () => void
  onRequestLogout: () => void
}

export function AppHeader({ onOpenMobileMenu, onRequestLogout }: AppHeaderProps) {
  const navigate = useNavigate()
  const location = useLocation()
  const {
    dataMode,
    profile,
    notifications,
    markAllNotificationsRead,
    globalSearch,
    setGlobalSearch,
    resetDemoWorkspace,
  } = useAppState()
  const isApiMode = dataMode === 'api'

  const unreadCount = notifications.filter((n) => !n.read).length

  const handleGlobalSearchChange = (value: string) => {
    setGlobalSearch(value)
    if (value.trim() && location.pathname !== '/documents') {
      // Allow immediate search feedback on My Documents when pressing enter, or offer smooth jump
    }
  }

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (location.pathname !== '/documents') {
      navigate('/documents')
    }
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card/90 px-4 backdrop-blur-md sm:px-6">
      <div className="flex flex-1 items-center gap-3 min-w-0">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden shrink-0"
        >
          <Menu className="h-5 w-5" />
        </Button>

        <form onSubmit={handleSearchSubmit} className="w-full max-w-md min-w-0">
          <SearchBar
            value={globalSearch}
            onChange={handleGlobalSearchChange}
            placeholder="Search documents..."
            ariaLabel="Global document search"
          />
        </form>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <Button asChild size="sm" className="hidden sm:inline-flex">
          <Link to="/upload">
            <Upload className="h-4 w-4" />
            <span>Upload Document</span>
          </Link>
        </Button>
        <Button
          asChild
          size="icon-sm"
          className="sm:hidden"
          aria-label="Upload document"
        >
          <Link to="/upload">
            <Upload className="h-4 w-4" />
          </Link>
        </Button>

        <ThemeToggle />

        {/* Notifications menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              aria-label="Notifications"
              className="relative"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
                  {unreadCount}
                </span>
              )}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-80">
            <div className="flex items-center justify-between px-2.5 py-1.5">
              <span className="text-xs font-semibold text-foreground">
                Notifications
              </span>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={markAllNotificationsRead}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3 w-3" />
                  Mark all read
                </button>
              )}
            </div>
            <DropdownMenuSeparator />
            {notifications.length === 0 ? (
              <div className="px-3 py-6 text-center text-xs text-muted-foreground">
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
                    <span className="text-xs font-semibold text-foreground">
                      {item.title}
                    </span>
                    {!item.read && (
                      <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground line-clamp-2">
                    {item.message}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    {formatDate(item.timestamp)}
                  </span>
                </DropdownMenuItem>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        {/* User profile menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Open user menu"
              className="flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1 text-left transition-colors hover:bg-secondary cursor-pointer"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground">
                {profile.avatarInitials}
              </div>
              <div className="hidden md:block leading-tight">
                <p className="text-xs font-semibold text-foreground max-w-[110px] truncate">
                  {profile.fullName}
                </p>
                <p className="text-[10px] text-muted-foreground max-w-[110px] truncate">
                  {profile.educationLevel}
                </p>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-semibold text-foreground">{profile.fullName}</p>
              <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => navigate('/profile')}>
              <UserCircle className="h-4 w-4" />
              Profile
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => navigate('/settings')}>
              <Settings className="h-4 w-4" />
              Settings
            </DropdownMenuItem>
            <DropdownMenuItem onClick={resetDemoWorkspace}>
              <RotateCcw className="h-4 w-4" />
              {isApiMode ? 'Refresh workspace' : 'Reset demo data'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onRequestLogout}
              className="text-destructive focus:bg-destructive/10 focus:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
