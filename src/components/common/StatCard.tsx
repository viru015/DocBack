import type { LucideIcon } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: string | number
  helper?: string
  icon: LucideIcon
  tone?: 'primary' | 'accent' | 'warning' | 'neutral'
  onClick?: () => void
  className?: string
}

const TONE_CLASSES: Record<NonNullable<StatCardProps['tone']>, string> = {
  primary: 'bg-primary/15 text-primary border-primary/20',
  accent: 'bg-accent/15 text-accent border-accent/20',
  warning: 'bg-amber-500/15 text-amber-500 border-amber-500/20',
  neutral: 'bg-secondary text-foreground border-border',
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
      className={cn(
        interactive &&
          'cursor-pointer hover:border-primary/50 hover:bg-card/90 transition-all',
        className,
      )}
    >
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          <p className="text-2xl font-bold tracking-tight text-foreground">{value}</p>
          {helper && <p className="text-xs text-muted-foreground">{helper}</p>}
        </div>
        <div
          className={cn(
            'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border',
            TONE_CLASSES[tone],
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </CardContent>
    </Card>
  )
}
