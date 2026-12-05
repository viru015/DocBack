import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string | number
  helper?: string
  icon: LucideIcon
  tone?: 'primary' | 'accent' | 'warning' | 'danger' | 'neutral'
  onClick?: () => void
  className?: string
}

const TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
  primary: 'bg-primary-soft text-on-soft',
  accent: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  neutral: 'bg-surface-2 text-ink-2',
}

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'primary',
  onClick,
  className,
}: StatCardProps) {
  const interactive = Boolean(onClick)
  return (
    <Card
      onClick={onClick}
      interactive={interactive}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick?.()
              }
            }
          : undefined
      }
      className={cn('p-4', className)}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] font-medium text-ink-3">{label}</span>
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded-sm',
            TONE_CLASSES[tone],
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>
      <div className="font-display tnum mt-2 text-[30px] leading-none tracking-tight text-ink">
        {value}
      </div>
      {helper && <p className="mt-1.5 text-xs text-ink-3">{helper}</p>}
    </Card>
  )
}
