import { Folder } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CategoryDot } from './CategoryBadge'
import { DocumentActionsMenu } from './DocumentActionsMenu'
import { DocThumb, KindPill } from './DocThumb'
import { TagBadge } from './TagBadge'
import type { DocumentItem } from '@/types'
import { formatBytes, formatDate } from '@/utils/formatters'
import { THUMB_SIZES } from '@/utils/visualTokens'
import { cn } from '@/lib/utils'

interface DocumentCardProps {
  document: DocumentItem
  folderName?: string
  onPreview: (doc: DocumentItem) => void
  onRename: (doc: DocumentItem) => void
  onDownload: (doc: DocumentItem) => void
  onMove: (doc: DocumentItem) => void
  onDelete: (doc: DocumentItem) => void
  staticView?: boolean
  className?: string
}

export function DocumentCard({
  document,
  folderName,
  onPreview,
  onRename,
  onDownload,
  onMove,
  onDelete,
  staticView = false,
  className,
}: DocumentCardProps) {
  return (
    <Card
      interactive={!staticView}
      onClick={staticView ? undefined : () => onPreview(document)}
      role={staticView ? undefined : 'button'}
      tabIndex={staticView ? undefined : 0}
      onKeyDown={
        staticView
          ? undefined
          : (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onPreview(document)
              }
            }
      }
      className={cn(
        'group flex flex-col overflow-hidden text-left',
        !staticView && 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
        className,
      )}
    >
      {/* Thumbnail stage matching prototype document card */}
      <div className="relative flex h-[156px] items-center justify-center bg-surface-2/60 p-4">
        <DocThumb doc={document} size="md" className={THUMB_SIZES.md} />
        <KindPill fileType={document.fileType} className="absolute bottom-2.5 left-3" />
        {!staticView && (
          <div
            className="absolute right-2 top-2 opacity-90 sm:opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
            onClick={(e) => e.stopPropagation()}
          >
            <DocumentActionsMenu
              document={document}
              onPreview={onPreview}
              onRename={onRename}
              onDownload={onDownload}
              onMove={onMove}
              onDelete={onDelete}
            />
          </div>
        )}
      </div>

      {/* Metadata footer */}
      <div className="flex flex-1 flex-col gap-1.5 border-t border-line p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="truncate text-[13.5px] font-semibold leading-5 text-ink group-hover:text-primary transition-colors">
              {document.title}
            </h3>
            <p className="truncate text-[11.5px] text-ink-3">{document.fileName}</p>
          </div>
        </div>

        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
          <CategoryDot category={document.category} />
          <span className="truncate">{document.category}</span>
          <span aria-hidden="true">·</span>
          <span className="tnum shrink-0">{formatBytes(document.fileSizeBytes)}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {document.expiryDate && (
            <Badge variant="warning" className="text-[10.5px]">
              Exp {formatDate(document.expiryDate)}
            </Badge>
          )}
          {document.tags?.slice(0, 2).map((tag) => (
            <TagBadge key={tag.id} name={tag.name} color={tag.color} />
          ))}
          {document.tags && document.tags.length > 2 && (
            <span className="text-[11px] text-ink-3">+{document.tags.length - 2}</span>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-[11px] text-ink-4">
          <span className="inline-flex items-center gap-1 truncate">
            <Folder className="size-3 shrink-0" />
            <span className="truncate">{folderName || 'Unfiled'}</span>
          </span>
          <span className="tnum shrink-0">{formatDate(document.uploadDate)}</span>
        </div>
      </div>
    </Card>
  )
}
