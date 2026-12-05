import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { FolderKanban, FolderPlus } from 'lucide-react'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { EmptyState } from '@/components/common/EmptyState'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import type { FolderItem } from '@/types'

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
        title="My Folders"
        description="Organize your student files into clear semester, career, and administrative folders."
        actions={
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <FolderPlus className="h-4 w-4" />
            Create Folder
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
        <p className="text-xs text-muted-foreground">
          {folders.length} {folders.length === 1 ? 'folder' : 'folders'} ·{' '}
          {unfiledCount} {unfiledCount === 1 ? 'unfiled document' : 'unfiled documents'}
        </p>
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
              <FolderPlus className="h-4 w-4" />
              Create Folder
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
            <DialogTitle>Create Folder</DialogTitle>
            <DialogDescription>
              Add a dedicated folder to group related academic or personal documents.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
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
              {formError && <p className="text-xs text-destructive">{formError}</p>}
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

            <div className="space-y-1.5">
              <Label>Accent color</Label>
              <Select
                value={folderColor}
                onValueChange={(v) => setFolderColor(v as FolderItem['color'])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="blue">Ocean Blue</SelectItem>
                  <SelectItem value="teal">Vault Teal</SelectItem>
                  <SelectItem value="indigo">Academic Indigo</SelectItem>
                  <SelectItem value="amber">Notice Amber</SelectItem>
                  <SelectItem value="slate">Neutral Slate</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="button" onClick={handleCreate}>
              Create Folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename Folder Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Folder</DialogTitle>
            <DialogDescription>
              Change the name of "{renameTarget?.name}".
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rename-folder-input">New folder name</Label>
            <Input
              id="rename-folder-input"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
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
              Save Name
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
        confirmLabel="Delete Folder"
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
