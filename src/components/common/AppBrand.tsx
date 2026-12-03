import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

interface AppBrandProps {
  collapsed?: boolean
  to?: string
  showTagline?: boolean
  className?: string
}

export function AppBrand({
  collapsed = false,
  to = '/',
  showTagline = false,
  className,
}: AppBrandProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-2.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg',
        className,
      )}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 border border-primary/25 text-primary">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M6 4.5C6 3.67157 6.67157 3 7.5 3H14.5L19 7.5V19.5C19 20.3284 18.3284 21 17.5 21H7.5C6.67157 21 6 20.3284 6 19.5V4.5Z"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M14 3V8H19"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path
            d="M9.5 14L11.5 16L15.5 12"
            stroke="#42B6A5"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
      {!collapsed && (
        <div className="flex flex-col leading-tight">
          <span className="text-base font-bold tracking-tight text-foreground">
            Doc<span className="text-primary">Back</span>
          </span>
          {showTagline && (
            <span className="text-[11px] text-muted-foreground">
              Student Document Vault
            </span>
          )}
        </div>
      )}
    </Link>
  )
}
