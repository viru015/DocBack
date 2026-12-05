import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: string
  description?: string
  eyebrow?: string
  back?: { to: string; label: string }
  actions?: ReactNode
  breadcrumb?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  description,
  eyebrow,
  back,
  actions,
  breadcrumb,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between',
        className,
      )}
    >
      <div className="anim-slide-up min-w-0 space-y-1">
        {back && (
          <Link
            to={back.to}
            className="mb-1.5 inline-flex items-center gap-1 text-[13px] text-ink-3 hover:text-ink transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            {back.label}
          </Link>
        )}
        {breadcrumb && <div>{breadcrumb}</div>}
        {eyebrow && <p className="text-[13px] text-ink-3">{eyebrow}</p>}
        <h1 className="font-display text-[28px] leading-[1.12] tracking-tight text-ink sm:text-[32px]">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-ink-3">{description}</p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  )
}
