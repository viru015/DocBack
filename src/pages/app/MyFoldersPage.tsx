import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderKanban, FolderPlus } from 'lucide-react'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { FOLDER_COLOR_HEX } from '@/utils/visualTokens'
import { FolderCard } from '@/components/common/FolderCard'
import { PageHeader } from '@/components/common/PageHeader'
import { SearchBar } from '@/components/common/SearchBar'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import { cn } from '@/lib/utils'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import type { FolderItem } from '@/types'

const FOLDER_COLORS: { id: FolderItem['color']; label: string }[] = [
  { id: 'blue', label: 'Ocean Blue' },
  { id: 'teal', label: 'Archive Teal' },
  { id: 'indigo', label: 'Academic Indigo' },
  { id: 'amber', label: 'Notice Amber' },
  { id: 'slate', label: 'Neutral Slate' },
]

export function MyFoldersPage() {
  const navigate = useNavigate()
  const { folders, documents, createFolder, renameFolder, deleteFolder } = useAppState()

  const [query, setQuery] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [folderName, setFolderName] = useState('')
  const [folderDescription, setFolderDescription] = useState('')
  const [folderColor, setFolderColor] = useState<FolderItem['color']>('blue')
  const [formError, setFormError] = useState<string | null>(null)

  const [renameTarget, setRenameTarget] = useState<FolderItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<FolderItem | null>(null)

  const docCountByFolder = useMemo(() => {
    const counts: Record<string, number> = {}
    documents.forEach((doc) => {
      if (doc.folderId) {
        counts[doc.folderId] = (counts[doc.folderId] || 0) + 1
      }
    })
    return counts
  }, [documents])

  const filteredFolders = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return folders
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        (f.description && f.description.toLowerCase().includes(q)),
    )
  }, [folders, query])

  const handleCreate = () => {
    if (folderName.trim().length < 2) {
      setFormError('Folder name must be at least 2 characters.')
      return
    }
    void createFolder(folderName, folderDescription, folderColor).catch(
      ignoreAlreadyReportedActionError,
    )
    setFolderName('')
    setFolderDescription('')
    setFolderColor('blue')
    setFormError(null)
    setCreateOpen(false)
  }

  const unfiledCount = documents.filter((d) => d.folderId === null).length

  return (
    <div className="space-y-6">
      <PageHeader
        title="Folders"
        description={`${folders.length} ${folders.length === 1 ? 'folder' : 'folders'} · ${unfiledCount} ${
          unfiledCount === 1 ? 'unfiled document' : 'unfiled documents'
        }`}
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <FolderPlus className="size-4" />
            New folder
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SearchBar
          value={query}
          onChange={setQuery}
          placeholder="Search folders..."
          className="w-full sm:max-w-xs"
        />
        {unfiledCount > 0 && (
          <button
            type="button"
            onClick={() => navigate('/documents?folder=unfiled')}
            className="text-left text-xs font-medium text-primary hover:underline cursor-pointer"
          >
            View {unfiledCount} unfiled {unfiledCount === 1 ? 'document' : 'documents'} →
          </button>
        )}
      </div>

      {filteredFolders.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title={folders.length === 0 ? 'No folders created yet' : 'No matching folders'}
          description={
            folders.length === 0
              ? 'Create folders for your semesters, internships, or scholarship documents.'
              : 'Try a different folder keyword or create a new folder.'
          }
          action={
            <Button type="button" onClick={() => setCreateOpen(true)}>
              <FolderPlus className="size-4" />
              New folder
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredFolders.map((folder) => (
            <FolderCard
              key={folder.id}
              folder={folder}
              documentCount={docCountByFolder[folder.id] || 0}
              onOpen={(f) => navigate(`/documents?folder=${f.id}`)}
              onRename={(f) => {
                setRenameTarget(f)
                setRenameValue(f.name)
              }}
              onDelete={(f) => setDeleteTarget(f)}
            />
          ))}
        </div>
      )}

      {/* Create Folder Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
            <DialogDescription>
              Group related transcripts, IDs, or application documents together.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="create-folder-name">Folder name</Label>
              <Input
                id="create-folder-name"
                placeholder="e.g. Semester 4 Labs"
                value={folderName}
                onChange={(e) => {
                  setFolderName(e.target.value)
                  setFormError(null)
                }}
              />
              {formError && <p className="text-xs text-danger">{formError}</p>}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="create-folder-desc">Description (optional)</Label>
              <Textarea
                id="create-folder-desc"
                placeholder="What will you store inside this folder?"
                value={folderDescription}
                onChange={(e) => setFolderDescription(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Colour</Label>
              <div className="flex flex-wrap gap-2.5">
                {FOLDER_COLORS.map((c) => {
                  const hex = FOLDER_COLOR_HEX[c.id]
                  const selected = folderColor === c.id
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setFolderColor(c.id)}
                      aria-label={c.label}
                      title={c.label}
                      className={cn(
                        'flex size-7 items-center justify-center rounded-full transition-transform hover:scale-110 cursor-pointer',
                        selected && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                      )}
                      style={{ background: hex }}
                    >
                      {selected && <span className="size-2 rounded-full bg-white" />}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCreate}>
              Create folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Folder Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
            <DialogDescription>
              Change the name of “{renameTarget?.name}”.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-1">
            <Label htmlFor="rename-folder-input">New folder name</Label>
            <Input
              id="rename-folder-input"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              disabled={renameValue.trim().length < 2}
              onClick={() => {
                if (renameTarget && renameValue.trim().length >= 2) {
                  renameFolder(renameTarget.id, renameValue)
                  setRenameTarget(null)
                }
              }}
            >
              Save name
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Folder Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete folder?"
        description={`Deleting "${deleteTarget?.name}" removes the folder only. Any documents inside will remain safe under Unfiled Root.`}
        confirmLabel="Delete folder"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) {
            deleteFolder(deleteTarget.id)
          }
        }}
      />
    </div>
  )
}
