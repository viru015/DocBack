import { HardDrive } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes, getStorageUsagePercentage } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface StorageUsageCardProps {
  usedBytes: number
  quotaBytes?: number
  documentCount: number
  compact?: boolean
}

export function StorageUsageCard({
  usedBytes,
  quotaBytes = STORAGE_QUOTA_BYTES,
  documentCount,
  compact = false,
}: StorageUsageCardProps) {
  const percentage = getStorageUsagePercentage(usedBytes, quotaBytes)

  return (
    <Card className={compact ? 'p-4' : 'p-5'}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[14px] font-semibold text-ink">
          <span className="flex size-7 items-center justify-center rounded-sm bg-primary-soft text-on-soft">
            <HardDrive className="size-4" />
          </span>
          Storage used
        </div>
        <span className="tnum text-xs font-medium text-ink-3">{percentage}% used</span>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2">
        <span className="font-display tnum text-[24px] leading-none text-ink">
          {formatBytes(usedBytes)}
        </span>
        <span className="text-xs text-ink-3">
          of {formatBytes(quotaBytes, 0)} student vault
        </span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-surface-3">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-500 ease-out',
            percentage > 85 ? 'bg-warning' : 'bg-primary',
          )}
          style={{ width: `${Math.max(0, Math.min(100, percentage))}%` }}
        />
      </div>

      <p className="mt-2.5 text-xs text-ink-3">
        {documentCount} {documentCount === 1 ? 'document' : 'documents'} indexed in your
        library
      </p>
    </Card>
  )
}
