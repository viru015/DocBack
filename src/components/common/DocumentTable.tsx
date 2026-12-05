import { Folder } from 'lucide-react'
import { CategoryDot } from './CategoryBadge'
import { DocumentActionsMenu } from './DocumentActionsMenu'
import { DocThumb, KindPill } from './DocThumb'
import { TagBadge } from './TagBadge'
import type { DocumentItem } from '@/types'
import { formatBytes, relTime } from '@/utils/formatters'
import { THUMB_SIZES } from '@/utils/visualTokens'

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
    <div className="overflow-x-auto rounded-lg border border-line bg-surface shadow-card">
      <table className="w-full border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-2/50 text-[11px] font-semibold uppercase tracking-wider text-ink-4">
            <th className="px-4 py-2.5">Name</th>
            <th className="hidden md:table-cell px-4 py-2.5">Category</th>
            <th className="hidden lg:table-cell px-4 py-2.5">Folder</th>
            <th className="hidden sm:table-cell px-4 py-2.5">Type</th>
            <th className="hidden sm:table-cell px-4 py-2.5 text-right">Size</th>
            <th className="hidden md:table-cell px-4 py-2.5 text-right">Uploaded</th>
            <th className="w-12 px-3 py-2.5 text-right">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {documents.map((doc) => {
            const folderName = doc.folderId ? folderMap[doc.folderId] : undefined
            return (
              <tr
                key={doc.id}
                onClick={() => onPreview(doc)}
                className="group cursor-pointer transition-colors hover:bg-surface-2/60"
              >
                <td className="px-4 py-2.5">
                  <div className="flex items-center gap-3 min-w-0">
                    <DocThumb doc={doc} size="sm" className={THUMB_SIZES.sm} />
                    <div className="min-w-0">
                      <p className="truncate text-[13.5px] font-medium text-ink group-hover:text-primary transition-colors max-w-[200px] sm:max-w-[260px]">
                        {doc.title}
                      </p>
                      <p className="truncate text-xs text-ink-3 max-w-[200px] sm:max-w-[260px]">
                        {doc.fileName}
                      </p>
                      {doc.tags && doc.tags.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {doc.tags.slice(0, 2).map((tag) => (
                            <TagBadge key={tag.id} name={tag.name} color={tag.color} />
                          ))}
                          {doc.tags.length > 2 && (
                            <span className="text-[10.5px] text-ink-3 self-center">
                              +{doc.tags.length - 2}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="hidden md:table-cell px-4 py-2.5">
                  <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-2">
                    <CategoryDot category={doc.category} />
                    {doc.category}
                  </span>
                </td>
                <td className="hidden lg:table-cell px-4 py-2.5 text-[13px] text-ink-3">
                  <span className="inline-flex items-center gap-1.5">
                    <Folder className="size-3.5 shrink-0" />
                    <span className="truncate max-w-[150px]">{folderName || 'Unfiled'}</span>
                  </span>
                </td>
                <td className="hidden sm:table-cell px-4 py-2.5">
                  <KindPill fileType={doc.fileType} />
                </td>
                <td className="hidden sm:table-cell px-4 py-2.5 text-right text-xs text-ink-3 tnum whitespace-nowrap">
                  {formatBytes(doc.fileSizeBytes)}
                </td>
                <td className="hidden md:table-cell px-4 py-2.5 text-right text-xs text-ink-3 tnum whitespace-nowrap">
                  {relTime(doc.uploadDate)}
                </td>
                <td
                  className="px-3 py-2.5 text-right"
                  onClick={(e) => e.stopPropagation()}
                >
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
