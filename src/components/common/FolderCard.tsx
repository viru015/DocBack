import { Folder, MoreVertical, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { FolderItem } from '@/types'
import { formatDate } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface FolderCardProps {
  folder: FolderItem
  documentCount: number
  onOpen: (folder: FolderItem) => void
  onRename: (folder: FolderItem) => void
  onDelete: (folder: FolderItem) => void
}

const FOLDER_ACCENT: Record<FolderItem['color'], string> = {
  blue: 'bg-primary/15 text-primary',
  teal: 'bg-accent/15 text-accent',
  indigo: 'bg-indigo-500/15 text-indigo-400',
  amber: 'bg-amber-500/15 text-amber-500',
  slate: 'bg-secondary text-foreground',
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
      onClick={() => onOpen(folder)}
      className="group cursor-pointer transition-all hover:border-primary/50 hover:shadow-md"
    >
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div
            className={cn(
              'flex h-11 w-11 items-center justify-center rounded-xl',
              FOLDER_ACCENT[folder.color],
            )}
          >
            <Folder className="h-5 w-5" />
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Actions for folder ${folder.name}`}
                onClick={(e) => e.stopPropagation()}
              >
                <MoreVertical className="h-4 w-4 text-muted-foreground" />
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
                className="text-destructive focus:bg-destructive/10 focus:text-destructive"
              >
                <Trash2 className="h-4 w-4" />
                Delete folder
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        <div className="space-y-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation()
              onOpen(folder)
            }}
            className="block w-full truncate text-left text-sm font-semibold text-foreground group-hover:text-primary transition-colors cursor-pointer"
          >
            {folder.name}
          </button>
          <p className="line-clamp-2 text-xs text-muted-foreground min-h-[2rem]">
            {folder.description || 'Organized folder for student documents.'}
          </p>
        </div>

        <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground/85">
            {documentCount} {documentCount === 1 ? 'document' : 'documents'}
          </span>
          <span>Updated {formatDate(folder.updatedAt)}</span>
        </div>
      </CardContent>
    </Card>
  )
}
