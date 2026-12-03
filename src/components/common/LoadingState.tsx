import { Loader2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface LoadingStateProps {
  label?: string
  rows?: number
  variant?: 'spinner' | 'skeleton'
  className?: string
}

export function LoadingState({
  label = 'Loading documents...',
  rows = 4,
  variant = 'skeleton',
  className,
}: LoadingStateProps) {
  if (variant === 'spinner') {
    return (
      <Card className={className}>
        <CardContent className="flex flex-col items-center justify-center gap-3 py-12">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">{label}</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className={cn('space-y-3', className)} aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-4 rounded-xl border border-border bg-card p-4 animate-pulse"
        >
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-secondary" />
            <div className="space-y-2">
              <div className="h-3.5 w-44 rounded bg-secondary" />
              <div className="h-3 w-28 rounded bg-secondary" />
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-3">
            <div className="h-6 w-20 rounded bg-secondary" />
            <div className="h-6 w-14 rounded bg-secondary" />
          </div>
        </div>
      ))}
    </div>
  )
}
