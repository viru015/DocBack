import { HardDrive } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes, getStorageUsagePercentage } from '@/utils/formatters'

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
    <Card>
      <CardHeader className={compact ? 'p-4 pb-2' : 'pb-3'}>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent/15 text-accent">
              <HardDrive className="h-4 w-4" />
            </span>
            Storage Usage
          </CardTitle>
          <span className="text-xs font-medium text-muted-foreground">
            {percentage}% used
          </span>
        </div>
      </CardHeader>
      <CardContent className={compact ? 'p-4 pt-0 space-y-2.5' : 'space-y-3'}>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold text-foreground">{formatBytes(usedBytes)}</span>
          <span className="text-xs text-muted-foreground">
            of {formatBytes(quotaBytes, 0)} student vault
          </span>
        </div>
        <Progress
          value={percentage}
          indicatorClassName={percentage > 85 ? 'bg-amber-500' : 'bg-accent'}
        />
        <p className="text-xs text-muted-foreground">
          {documentCount} {documentCount === 1 ? 'document' : 'documents'} indexed in your student
          vault
        </p>
      </CardContent>
    </Card>
  )
}
