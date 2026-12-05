import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  BellRing,
  Files,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Plus,
  Settings,
  Shapes,
  UserCircle,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

interface MobileNavProps {
  overdueRemindersCount: number
  onRequestLogout: () => void
}

const MORE_ITEMS = [
  { to: '/folders', label: 'Folders', icon: FolderKanban },
  { to: '/categories', label: 'Categories & Tags', icon: Shapes },
  { to: '/backup', label: 'Backups', icon: ArchiveRestore },
  { to: '/profile', label: 'Profile', icon: UserCircle },
  { to: '/settings', label: 'Settings', icon: Settings },
] as const

function Tab({
  to,
  icon: Icon,
  label,
  active,
  badge,
}: {
  to: string
  icon: LucideIcon
  label: string
  active: boolean
  badge?: number
}) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors',
        active ? 'text-primary' : 'text-ink-3',
      )}
    >
      <Icon className="size-5" strokeWidth={1.75} />
      <span>{label}</span>
      {badge && badge > 0 ? (
        <span className="absolute left-1/2 top-2 ml-2 size-2 rounded-full bg-warning ring-2 ring-surface" />
      ) : null}
    </Link>
  )
}

export function MobileNav({ overdueRemindersCount, onRequestLogout }: MobileNavProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)

  const path = location.pathname
  const isRouteActive = (to: string) => path === to || path.startsWith(`${to}/`)
  const moreActive = MORE_ITEMS.some((item) => isRouteActive(item.to))

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 flex h-[66px] items-stretch border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
        aria-label="Mobile navigation"
      >
        <Tab
          to="/dashboard"
          icon={LayoutDashboard}
          label="Overview"
          active={isRouteActive('/dashboard')}
        />
        <Tab
          to="/documents"
          icon={Files}
          label="Documents"
          active={isRouteActive('/documents')}
        />

        <div className="relative flex flex-1 flex-col items-center justify-end pb-1.5">
          <button
            type="button"
            onClick={() => navigate('/upload')}
            aria-label="Upload document"
            className="absolute -top-5 flex size-[52px] items-center justify-center rounded-full bg-primary text-primary-fg shadow-pop ring-4 ring-surface transition-transform active:scale-95 cursor-pointer"
          >
            <Plus className="size-6" strokeWidth={2.25} />
          </button>
          <span className="text-[11px] font-medium text-ink-3">Upload</span>
        </div>

        <Tab
          to="/reminders"
          icon={BellRing}
          label="Reminders"
          active={isRouteActive('/reminders')}
          badge={overdueRemindersCount}
        />

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-expanded={moreOpen}
          className={cn(
            'flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer',
            moreActive ? 'text-primary' : 'text-ink-3',
          )}
        >
          <MenuIcon className="size-5" strokeWidth={1.75} />
          <span>More</span>
        </button>
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>More</DialogTitle>
            <DialogDescription>Everything else in your DocBack workspace.</DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-2">
            {MORE_ITEMS.map((item) => {
              const Icon = item.icon
              const active = isRouteActive(item.to)
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMoreOpen(false)}
                  className={cn(
                    'flex items-center gap-2.5 rounded-md border border-line bg-surface p-3 text-[13.5px] font-medium text-ink transition-colors hover:bg-surface-2',
                    active && 'border-primary/40 bg-primary-soft text-on-soft',
                  )}
                >
                  <Icon className="size-[18px] shrink-0 text-ink-3" strokeWidth={1.75} />
                  <span className="truncate">{item.label}</span>
                </Link>
              )
            })}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              onClick={() => {
                setMoreOpen(false)
                onRequestLogout()
              }}
            >
              <LogOut className="size-4" />
              Sign out
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
