import { Folder, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { FolderArt } from './FolderArt'
import type { FolderItem } from '@/types'
import { relTime } from '@/utils/formatters'

interface FolderCardProps {
  folder: FolderItem
  documentCount: number
  onOpen: (folder: FolderItem) => void
  onRename: (folder: FolderItem) => void
  onDelete: (folder: FolderItem) => void
}

export function FolderCard({
  folder,
  documentCount,
  onOpen,
  onRename,
  onDelete,
}: FolderCardProps) {
  return (
    <Card
      interactive
      onClick={() => onOpen(folder)}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onOpen(folder)
        }
      }}
      className="group relative flex flex-col justify-between p-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <div className="flex items-start justify-between gap-2">
        <FolderArt color={folder.color} size={52} />

        <div
          className="opacity-90 sm:opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for folder ${folder.name}`}
              >
                <MoreVertical className="size-4 text-ink-3" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
              <DropdownMenuItem onClick={() => onOpen(folder)}>
                <Folder className="h-4 w-4 text-primary" />
                Open folder
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onRename(folder)}>
                <Pencil className="h-4 w-4" />
                Rename folder
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={() => onDelete(folder)}
                className="text-danger focus:bg-danger-soft focus:text-danger"
              >
                <Trash2 className="h-4 w-4" />
                Delete folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="mt-3.5 min-w-0">
        <p className="truncate text-[14.5px] font-semibold text-ink group-hover:text-primary transition-colors">
          {folder.name}
        </p>
        <p className="mt-0.5 line-clamp-2 min-h-[2rem] text-xs text-ink-3">
          {folder.description || 'Organized folder for student documents.'}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-xs text-ink-3">
        <span className="tnum font-medium">
          {documentCount} {documentCount === 1 ? 'document' : 'documents'}
        </span>
        <span>{relTime(folder.updatedAt)}</span>
      </div>
    </Card>
  )
}
