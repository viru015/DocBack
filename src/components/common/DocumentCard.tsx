import { Calendar, FileImage, FileText, Folder } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { CategoryBadge } from './CategoryBadge'
import { DocumentActionsMenu } from './DocumentActionsMenu'
import { TagBadge } from './TagBadge'
import type { DocumentItem } from '@/types'
import { formatBytes, formatDate } from '@/utils/formatters'

interface DocumentCardProps {
  document: DocumentItem
  folderName?: string
  onPreview: (doc: DocumentItem) => void
  onRename: (doc: DocumentItem) => void
  onDownload: (doc: DocumentItem) => void
  onMove: (doc: DocumentItem) => void
  onDelete: (doc: DocumentItem) => void
}

export function DocumentCard({
  document,
  folderName,
  onPreview,
  onRename,
  onDownload,
  onMove,
  onDelete,
}: DocumentCardProps) {
  const isPdf = document.fileType === 'PDF'

  return (
    <Card
      onClick={() => onPreview(document)}
      className="group cursor-pointer overflow-hidden transition-all hover:border-primary/50 hover:shadow-md"
    >
      <CardContent className="p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={
                isPdf
                  ? 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary'
                  : 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent'
              }
            >
              {isPdf ? <FileText className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onPreview(document)
                }}
                className="block w-full truncate text-left text-sm font-semibold text-foreground group-hover:text-primary transition-colors cursor-pointer"
              >
                {document.title}
              </button>
              <p className="truncate text-xs text-muted-foreground">{document.fileName}</p>
            </div>
          </div>

          <DocumentActionsMenu
            document={document}
            onPreview={onPreview}
            onRename={onRename}
            onDownload={onDownload}
            onMove={onMove}
            onDelete={onDelete}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <CategoryBadge category={document.category} />
          <Badge variant="secondary" className="text-[11px]">
            {document.fileType}
          </Badge>
          {document.expiryDate && (
            <Badge variant="outline" className="text-[11px] text-amber-500 border-amber-500/30">
              Exp {formatDate(document.expiryDate)}
            </Badge>
          )}
          {document.tags?.slice(0, 3).map((tag) => (
            <TagBadge key={tag.id} name={tag.name} color={tag.color} showIcon />
          ))}
          {document.tags && document.tags.length > 3 && (
            <Badge variant="secondary" className="text-[11px]">
              +{document.tags.length - 3}
            </Badge>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5 truncate">
            <Folder className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{folderName || 'Unfiled'}</span>
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <span>{formatBytes(document.fileSizeBytes)}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" />
              {formatDate(document.uploadDate)}
            </span>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
