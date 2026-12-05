import {
  CheckCircle2,
  DatabaseBackup,
  Download,
  Loader2,
  RotateCcw,
  Trash2,
  TriangleAlert,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { BackupRecord } from '@/types'
import { formatBytes, formatDateTime } from '@/utils/formatters'
import { cn } from '@/lib/utils'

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
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <span
            className={cn(
              'flex size-10 shrink-0 items-center justify-center rounded-md',
              isFailed
                ? 'bg-danger-soft text-danger'
                : isProcessing
                  ? 'bg-primary-soft text-on-soft'
                  : 'bg-success-soft text-success',
            )}
          >
            {isProcessing ? (
              <Loader2 className="size-5 animate-spin" />
            ) : isFailed ? (
              <TriangleAlert className="size-5" />
            ) : (
              <DatabaseBackup className="size-5" />
            )}
          </span>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-[13.5px] font-medium text-ink">{backup.name}</h3>
              <Badge
                variant={isFailed ? 'destructive' : isPositiveStatus ? 'success' : 'warning'}
                dot
                className="text-[11px]"
              >
                {backup.status}
              </Badge>
            </div>
            <p className="tnum text-xs text-ink-3">
              Created {formatDateTime(backup.createdAt)} · {backup.documentCount}{' '}
              {backup.documentCount === 1 ? 'document' : 'documents'} ·{' '}
              {backup.folderCount} {backup.folderCount === 1 ? 'folder' : 'folders'} ·{' '}
              {formatBytes(backup.totalSizeBytes)}
            </p>
            {backup.errorMessage && (
              <p className="text-xs text-danger">{backup.errorMessage}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={isActionDisabled}
            onClick={() => onDownload(backup)}
          >
            <Download className="size-4" />
            {isApiMode ? 'Download ZIP' : 'Download (Demo)'}
          </Button>
          {isApiMode && onValidate && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={isActionDisabled}
              onClick={() => onValidate(backup)}
            >
              <CheckCircle2 className="size-4" />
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
            <RotateCcw className="size-4" />
            Restore
          </Button>
          {onDelete && (
            <Button
              type="button"
              variant="danger-ghost"
              size="sm"
              disabled={isProcessing}
              aria-label={`Delete backup ${backup.name}`}
              onClick={() => onDelete(backup)}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
