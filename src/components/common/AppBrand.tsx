import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function LogoMark({
  size = 28,
  inverse = false,
  className,
}: {
  size?: number
  inverse?: boolean
  className?: string
}) {
  const bg = inverse ? 'var(--primary-fg)' : 'var(--primary)'
  const fg = inverse ? 'var(--primary)' : 'var(--primary-fg)'
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" fill={bg} />
      <path
        d="M10 9.5A1.5 1.5 0 0 1 11.5 8H18l5 5v9.5a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 10 22.5z"
        fill={fg}
      />
      <path d="M18 8v5h5z" fill={bg} opacity="0.45" />
      <path
        d="M13 17.5h6M13 20.5h4"
        stroke={bg}
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.75"
      />
    </svg>
  )
}

export function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.4 1.2-4 1.2-3.1 0-5.7-2.1-6.7-4.9H1.3v3.1C3.3 21.4 7.3 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.4c-.2-.7-.4-1.5-.4-2.4s.1-1.6.4-2.4V6.5H1.3C.5 8.2 0 10 0 12s.5 3.8 1.3 5.5l4-3.1z"
      />
      <path
        fill="#EA4335"
        d="M12 4.7c1.8 0 3.3.6 4.6 1.8l3.4-3.4C18 1.2 15.2 0 12 0 7.3 0 3.3 2.6 1.3 6.5l4 3.1c1-2.8 3.6-4.9 6.7-4.9z"
      />
    </svg>
  )
}

interface AppBrandProps {
  collapsed?: boolean
  to?: string
  showTagline?: boolean
  inverse?: boolean
  className?: string
}

export function AppBrand({
  collapsed = false,
  to = '/',
  showTagline = false,
  inverse = false,
  className,
}: AppBrandProps) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-2.5 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md',
        className,
      )}
    >
      <LogoMark size={28} inverse={inverse} />
      {!collapsed && (
        <div className="flex flex-col leading-tight">
          <span
            className={cn(
              'font-display text-[22px] leading-none tracking-tight',
              inverse ? 'text-primary-fg' : 'text-ink',
            )}
          >
            DocBack
          </span>
          {showTagline && (
            <span
              className={cn(
                'mt-0.5 text-[11px]',
                inverse ? 'text-primary-fg/75' : 'text-ink-3',
              )}
            >
              Student Document Vault
            </span>
          )}
        </div>
      )}
    </Link>
  )
}
