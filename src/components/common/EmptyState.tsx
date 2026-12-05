import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { cn } from '@/lib/utils'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <Card className={cn('border-dashed bg-surface/60', className)}>
      <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
        <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-surface-2 text-ink-3">
          <Icon className="size-6" strokeWidth={1.75} />
        </span>
        <h3 className="text-[15px] font-semibold text-ink">{title}</h3>
        <p className="mt-1 max-w-md text-[13px] text-ink-3">{description}</p>
        {action && (
          <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>
        )}
      </div>
    </Card>
  )
}
