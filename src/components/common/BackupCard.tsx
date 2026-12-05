import { Archive, CheckCircle2, Download, RotateCcw, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { BackupRecord } from '@/types'
import { formatBytes, formatDateTime } from '@/utils/formatters'

interface BackupCardProps {
  backup: BackupRecord
  isApiMode?: boolean
  onDownload: (backup: BackupRecord) => void
  onValidate?: (backup: BackupRecord) => void
  onRestore: (backup: BackupRecord) => void
  onDelete?: (backup: BackupRecord) => void
}

export function BackupCard({
  backup,
  isApiMode = false,
  onDownload,
  onValidate,
  onRestore,
  onDelete,
}: BackupCardProps) {
  const isPositiveStatus =
    backup.status === 'completed' ||
    backup.status === 'restored' ||
    backup.status === 'Completed (Simulated)' ||
    backup.status === 'Validated (Ready)'
  const isFailed = backup.status === 'failed'
  const isProcessing = isApiMode && backup.status === 'processing'
  const isActionDisabled =
    isApiMode &&
    backup.status !== 'completed' &&
    backup.status !== 'restored' &&
    backup.status !== 'Validated (Ready)'

  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Archive className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-semibold text-foreground">{backup.name}</h3>
              <Badge
                variant={isFailed ? 'destructive' : isPositiveStatus ? 'accent' : 'warning'}
                className="text-[11px]"
              >
                {backup.status}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Created {formatDateTime(backup.createdAt)} · {backup.documentCount} documents ·{' '}
              {backup.folderCount} folders · {formatBytes(backup.totalSizeBytes)}
            </p>
            {backup.errorMessage && (
              <p className="text-xs text-destructive">{backup.errorMessage}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isActionDisabled}
            onClick={() => onDownload(backup)}
          >
            <Download className="h-4 w-4" />
            {isApiMode ? 'Download ZIP' : 'Download (Demo)'}
          </Button>
          {isApiMode && onValidate && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isActionDisabled}
              onClick={() => onValidate(backup)}
            >
              <CheckCircle2 className="h-4 w-4" />
              Validate
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isActionDisabled}
            onClick={() => onRestore(backup)}
          >
            <RotateCcw className="h-4 w-4" />
            Restore
          </Button>
          {onDelete && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isProcessing}
              aria-label={`Delete backup ${backup.name}`}
              onClick={() => onDelete(backup)}
              className="text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
            >
              <Trash2 className="h-4 w-4" />
              Delete
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
