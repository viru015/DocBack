import { FileImage, FileText, Folder } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { CategoryBadge } from './CategoryBadge'
import { DocumentActionsMenu } from './DocumentActionsMenu'
import { TagBadge } from './TagBadge'
import type { DocumentItem } from '@/types'
import { formatBytes, formatDate } from '@/utils/formatters'

interface DocumentTableProps {
  documents: DocumentItem[]
  folderMap: Record<string, string>
  onPreview: (doc: DocumentItem) => void
  onRename: (doc: DocumentItem) => void
  onDownload: (doc: DocumentItem) => void
  onMove: (doc: DocumentItem) => void
  onDelete: (doc: DocumentItem) => void
}

export function DocumentTable({
  documents,
  folderMap,
  onPreview,
  onRename,
  onDownload,
  onMove,
  onDelete,
}: DocumentTableProps) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-border bg-muted/40 text-xs font-medium uppercase tracking-wider text-muted-foreground">
            <th className="px-4 py-3">Document</th>
            <th className="hidden md:table-cell px-4 py-3">Category</th>
            <th className="hidden lg:table-cell px-4 py-3">Folder</th>
            <th className="hidden sm:table-cell px-4 py-3">Type</th>
            <th className="hidden sm:table-cell px-4 py-3">Size</th>
            <th className="hidden md:table-cell px-4 py-3">Uploaded</th>
            <th className="px-4 py-3 text-right">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {documents.map((doc) => {
            const isPdf = doc.fileType === 'PDF'
            const folderName = doc.folderId ? folderMap[doc.folderId] : undefined
            return (
              <tr
                key={doc.id}
                onClick={() => onPreview(doc)}
                className="group cursor-pointer transition-colors hover:bg-secondary/50"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={
                        isPdf
                          ? 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary'
                          : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent'
                      }
                    >
                      {isPdf ? (
                        <FileText className="h-4 w-4" />
                      ) : (
                        <FileImage className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground group-hover:text-primary transition-colors max-w-[200px] sm:max-w-[260px]">
                        {doc.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground max-w-[200px] sm:max-w-[260px]">
                        {doc.fileName}
                      </p>
                      {doc.tags && doc.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {doc.tags.slice(0, 2).map((tag) => (
                            <TagBadge key={tag.id} name={tag.name} color={tag.color} />
                          ))}
                          {doc.tags.length > 2 && (
                            <span className="text-[10px] text-muted-foreground self-center">
                              +{doc.tags.length - 2}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="hidden md:table-cell px-4 py-3">
                  <CategoryBadge category={doc.category} />
                </td>
                <td className="hidden lg:table-cell px-4 py-3 text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Folder className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate max-w-[150px]">{folderName || 'Unfiled'}</span>
                  </span>
                </td>
                <td className="hidden sm:table-cell px-4 py-3">
                  <Badge variant="secondary">{doc.fileType}</Badge>
                </td>
                <td className="hidden sm:table-cell px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {formatBytes(doc.fileSizeBytes)}
                </td>
                <td className="hidden md:table-cell px-4 py-3 text-muted-foreground whitespace-nowrap">
                  {formatDate(doc.uploadDate)}
                </td>
                <td className="px-4 py-3 text-right">
                  <DocumentActionsMenu
                    document={doc}
                    onPreview={onPreview}
                    onRename={onRename}
                    onDownload={onDownload}
                    onMove={onMove}
                    onDelete={onDelete}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
