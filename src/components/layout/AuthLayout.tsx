import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArchiveRestore, ArrowLeft, ShieldCheck } from 'lucide-react'
import { AppBrand, GoogleIcon } from '@/components/common/AppBrand'
import { FolderArt } from '@/components/common/FolderArt'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Badge } from '@/components/ui/badge'
import { appEnv } from '@/config/env'

interface AuthLayoutProps {
  title: ReactNode
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

export function Divider({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 text-xs text-ink-4">
      <span className="h-px flex-1 bg-line" />
      <span>{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  )
}

export function PasswordStrength({ value }: { value: string }) {
  const checks = [
    value.length >= 8,
    /[a-z]/.test(value) && /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ]
  const score = value.length < 8 ? (value ? 0 : -1) : checks.filter(Boolean).length
  const labels = ['Too short', 'Weak', 'Fair', 'Good', 'Strong']
  const barTone =
    score <= 0
      ? 'bg-surface-3'
      : score === 1
        ? 'bg-danger'
        : score === 2
          ? 'bg-warning'
          : 'bg-success'
  const textTone =
    score <= 0
      ? 'text-ink-3'
      : score === 1
        ? 'text-danger'
        : score === 2
          ? 'text-warning'
          : 'text-success'

  return (
    <div className="flex items-center gap-3" aria-live="polite">
      <div className="flex flex-1 gap-1">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors ${
              score > 0 && i < score ? barTone : 'bg-surface-3'
            }`}
          />
        ))}
      </div>
      <span className={`w-16 text-right text-xs ${textTone}`}>
        {score > 0 ? labels[score] : value ? labels[0] : ''}
      </span>
    </div>
  )
}

export function AuthLayout({ title, subtitle, children, footer }: AuthLayoutProps) {
  const isApiMode = appEnv.dataMode === 'api'

  const points = [
    {
      icon: <ShieldCheck className="size-4" />,
      text: 'Private by default — only you can access your documents',
    },
    {
      icon: <GoogleIcon className="size-4" />,
      text: 'Sign in with Google or your email and password',
    },
    {
      icon: <ArchiveRestore className="size-4" />,
      text: 'Portable ZIP backups with manifest validation',
    },
  ]

  return (
    <div className="flex min-h-screen bg-canvas text-ink">
      {/* Editorial brand rail (tablet & desktop) */}
      <aside className="relative hidden shrink-0 flex-col justify-between overflow-hidden bg-primary p-10 text-primary-fg md:flex md:w-[40%] lg:w-[46%] lg:p-12">
        <div
          className="pointer-events-none absolute -bottom-20 -right-24 opacity-[0.14]"
          aria-hidden="true"
        >
          <FolderArt colour="#ffffff" size={440} />
        </div>

        <div className="relative">
          <AppBrand to="/" inverse />
        </div>

        <div className="relative max-w-md">
          <p className="font-display text-[36px] leading-[1.08] tracking-tight lg:text-[44px]">
            Every important document, <em className="opacity-85">always within reach.</em>
          </p>
          <p className="mt-5 text-[15px] leading-relaxed text-primary-fg/80">
            Transcripts, ID records, certificates, fee receipts and resumes — organised,
            searchable and backed up in one calm workspace.
          </p>
        </div>

        <ul className="relative space-y-3 text-[13px]">
          {points.map((p, idx) => (
            <li key={idx} className="flex items-center gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary-fg/15">
                {p.icon}
              </span>
              <span>{p.text}</span>
            </li>
          ))}
        </ul>
      </aside>

      {/* Form canvas */}
      <main className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between px-6 py-5 lg:px-10">
          <div className="md:hidden">
            <AppBrand to="/" />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <ArrowLeft className="size-3.5" />
              Back to site
            </Link>
            <ThemeToggle />
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center px-6 pb-16 lg:px-10">
          <div className="anim-slide-up w-full max-w-[400px]">
            {!isApiMode && (
              <Badge variant="secondary" className="mb-3">
                Preview Mode
              </Badge>
            )}
            <h1 className="font-display text-[32px] leading-[1.1] tracking-tight text-ink">
              {title}
            </h1>
            {subtitle && <p className="mt-2 text-sm text-ink-3">{subtitle}</p>}

            <div className="mt-8 flex flex-col gap-5">{children}</div>

            {footer && (
              <p className="mt-8 text-center text-[13px] text-ink-3">{footer}</p>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
