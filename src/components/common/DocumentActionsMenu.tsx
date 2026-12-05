import {
  Download,
  Eye,
  FolderInput,
  MoreVertical,
  Pencil,
  Trash2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useAppState } from '@/hooks/useAppState'
import type { DocumentItem } from '@/types'

interface DocumentActionsMenuProps {
  document: DocumentItem
  onPreview: (doc: DocumentItem) => void
  onRename: (doc: DocumentItem) => void
  onDownload: (doc: DocumentItem) => void
  onMove: (doc: DocumentItem) => void
  onDelete: (doc: DocumentItem) => void
}

export function DocumentActionsMenu({
  document,
  onPreview,
  onRename,
  onDownload,
  onMove,
  onDelete,
}: DocumentActionsMenuProps) {
  const { dataMode } = useAppState()
  const isApiMode = dataMode === 'api'

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Actions for ${document.title}`}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="h-4 w-4 text-muted-foreground" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => onPreview(document)}>
          <Eye className="h-4 w-4 text-primary" />
          Preview
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onRename(document)}>
          <Pencil className="h-4 w-4" />
          Rename
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onDownload(document)}>
          <Download className="h-4 w-4" />
          {isApiMode ? 'Download' : 'Download (Mock)'}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => onMove(document)}>
          <FolderInput className="h-4 w-4" />
          Move to folder
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={() => onDelete(document)}
          className="text-destructive focus:bg-destructive/10 focus:text-destructive"
        >
          <Trash2 className="h-4 w-4" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
