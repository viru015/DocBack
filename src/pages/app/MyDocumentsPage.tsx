import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowUpDown,
  ChevronRight,
  Files,
  LayoutGrid,
  List,
  RefreshCw,
  Upload,
} from 'lucide-react'
import { CategoryFilter } from '@/components/common/CategoryFilter'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { DocumentCard } from '@/components/common/DocumentCard'
import { DocumentTable } from '@/components/common/DocumentTable'
import { EmptyState } from '@/components/common/EmptyState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { SearchBar } from '@/components/common/SearchBar'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
import { useAppState } from '@/hooks/useAppState'
import { useDebounce } from '@/hooks/useDebounce'
import type { DocumentCategory, DocumentItem, SortOption } from '@/types'
import { DOCUMENT_CATEGORIES } from '@/utils/constants'

export function MyDocumentsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const {
    documents,
    folders,
    categories,
    tags,
    globalSearch,
    setGlobalSearch,
    renameDocument,
    moveDocument,
    deleteDocument,
    simulateDownloadDocument,
  } = useAppState()

  const categoryNames = useMemo(
    () =>
      categories.length > 0
        ? categories.map((c) => c.name as DocumentCategory)
        : DOCUMENT_CATEGORIES,
    [categories],
  )

  const initialCategory = searchParams.get('category')
  const validInitialCategory: DocumentCategory | 'All' =
    initialCategory && categoryNames.includes(initialCategory as DocumentCategory)
      ? (initialCategory as DocumentCategory)
      : 'All'

  const initialFolder = searchParams.get('folder') || 'all'
  const initialTag = searchParams.get('tag') || 'all'

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [selectedCategory, setSelectedCategory] = useState<DocumentCategory | 'All'>(
    validInitialCategory,
  )
  const [selectedFolder, setSelectedFolder] = useState<string>(initialFolder)
  const [selectedTagId, setSelectedTagId] = useState<string>(initialTag)
  const [sortBy, setSortBy] = useState<SortOption>({ field: 'date', direction: 'desc' })
  const [localSearch, setLocalSearch] = useState(globalSearch)

  // Demo view states (loading / simulated error)
  const [isLoading, setIsLoading] = useState(false)
  const [simulatedError, setSimulatedError] = useState<string | null>(null)

  // Action dialogs
  const [renameTarget, setRenameTarget] = useState<DocumentItem | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [moveTarget, setMoveTarget] = useState<DocumentItem | null>(null)
  const [moveFolderId, setMoveFolderId] = useState<string>('none')
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null)

  const effectiveQuery = useDebounce((localSearch || globalSearch).trim().toLowerCase(), 150)

  const folderMap = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.id, f.name])),
    [folders],
  )

  const categoryCounts = useMemo(() => {
    const counts: Partial<Record<DocumentCategory | 'All', number>> = {
      All: documents.length,
    }
    categoryNames.forEach((cat) => {
      counts[cat] = documents.filter((d) => d.category === cat).length
    })
    return counts
  }, [categoryNames, documents])

  const filteredDocuments = useMemo(() => {
    return documents
      .filter((doc) => {
        if (selectedCategory !== 'All' && doc.category !== selectedCategory) return false
        if (selectedFolder === 'unfiled' && doc.folderId !== null) return false
        if (
          selectedFolder !== 'all' &&
          selectedFolder !== 'unfiled' &&
          doc.folderId !== selectedFolder
        ) {
          return false
        }
        if (selectedTagId !== 'all' && !doc.tags?.some((t) => t.id === selectedTagId)) {
          return false
        }
        if (effectiveQuery) {
          const folderName = doc.folderId ? folderMap[doc.folderId] ?? '' : ''
          const tagNames = (doc.tags ?? []).map((t) => t.name).join(' ')
          const hay =
            `${doc.title} ${doc.fileName} ${doc.category} ${folderName} ${tagNames}`.toLowerCase()
          if (!hay.includes(effectiveQuery)) return false
        }
        return true
      })
      .sort((a, b) => {
        const dir = sortBy.direction === 'asc' ? 1 : -1
        if (sortBy.field === 'name') {
          return a.title.localeCompare(b.title) * dir
        }
        if (sortBy.field === 'size') {
          return (a.fileSizeBytes - b.fileSizeBytes) * dir
        }
        return (
          (new Date(a.uploadDate).getTime() - new Date(b.uploadDate).getTime()) * dir
        )
      })
  }, [documents, selectedCategory, selectedFolder, selectedTagId, effectiveQuery, folderMap, sortBy])

  const handleCategoryChange = (cat: DocumentCategory | 'All') => {
    setSelectedCategory(cat)
    const next = new URLSearchParams(searchParams)
    if (cat === 'All') next.delete('category')
    else next.set('category', cat)
    setSearchParams(next, { replace: true })
  }

  const handleFolderChange = (folderValue: string) => {
    setSelectedFolder(folderValue)
    const next = new URLSearchParams(searchParams)
    if (folderValue === 'all') next.delete('folder')
    else next.set('folder', folderValue)
    setSearchParams(next, { replace: true })
  }

  const handleTagChange = (tagValue: string) => {
    setSelectedTagId(tagValue)
    const next = new URLSearchParams(searchParams)
    if (tagValue === 'all') next.delete('tag')
    else next.set('tag', tagValue)
    setSearchParams(next, { replace: true })
  }

  const handleSimulatedRefresh = () => {
    setSimulatedError(null)
    setIsLoading(true)
    window.setTimeout(() => {
      setIsLoading(false)
    }, 450)
  }

  const activeFolderLabel =
    selectedFolder === 'all'
      ? null
      : selectedFolder === 'unfiled'
        ? 'Unfiled'
        : folderMap[selectedFolder] || 'Folder'

  const activeTagLabel =
    selectedTagId === 'all'
      ? null
      : tags.find((t) => t.id === selectedTagId)?.name || 'Tag'

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Documents"
        description="Search, filter, preview, and organize your student documents."
        breadcrumb={
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            <Link to="/dashboard" className="hover:text-foreground">
              Dashboard
            </Link>
            <ChevronRight className="h-3.5 w-3.5" />
            <button
              type="button"
              onClick={() => {
                handleCategoryChange('All')
                handleFolderChange('all')
                handleTagChange('all')
              }}
              className="hover:text-foreground cursor-pointer"
            >
              My Documents
            </button>
            {activeFolderLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="font-medium text-foreground">{activeFolderLabel}</span>
              </>
            )}
            {selectedCategory !== 'All' && (
              <>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="font-medium text-primary">{selectedCategory}</span>
              </>
            )}
            {activeTagLabel && (
              <>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="font-medium text-primary">#{activeTagLabel}</span>
              </>
            )}
          </nav>
        }
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSimulatedRefresh}
              title="Refresh library view"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="h-4 w-4" />
                Upload Document
              </Link>
            </Button>
          </>
        }
      />

      {/* Filter & toolbar */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <SearchBar
              value={localSearch}
              onChange={(val) => {
                setLocalSearch(val)
                setGlobalSearch(val)
              }}
              placeholder="Filter by title, filename, folder, or category..."
              className="w-full lg:max-w-sm"
            />

            <div className="flex flex-wrap items-center gap-2">
              {/* Folder filter */}
              <Select value={selectedFolder} onValueChange={handleFolderChange}>
                <SelectTrigger className="w-[175px]" aria-label="Filter by folder">
                  <SelectValue placeholder="All Folders" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Folders</SelectItem>
                  <SelectItem value="unfiled">Unfiled Root</SelectItem>
                  {folders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {folder.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Tag filter */}
              <Select value={selectedTagId} onValueChange={handleTagChange}>
                <SelectTrigger className="w-[165px]" aria-label="Filter by tag">
                  <SelectValue placeholder="All Tags" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Tags</SelectItem>
                  {tags.map((tag) => (
                    <SelectItem key={tag.id} value={tag.id}>
                      {tag.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Sort selector */}
              <Select
                value={`${sortBy.field}-${sortBy.direction}`}
                onValueChange={(value) => {
                  const [field, direction] = value.split('-') as [
                    SortOption['field'],
                    SortOption['direction'],
                  ]
                  setSortBy({ field, direction })
                }}
              >
                <SelectTrigger className="w-[175px]" aria-label="Sort documents">
                  <div className="flex items-center gap-1.5">
                    <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                    <SelectValue placeholder="Sort by" />
                  </div>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="date-desc">Newest first</SelectItem>
                  <SelectItem value="date-asc">Oldest first</SelectItem>
                  <SelectItem value="name-asc">Name (A–Z)</SelectItem>
                  <SelectItem value="name-desc">Name (Z–A)</SelectItem>
                  <SelectItem value="size-desc">Largest size</SelectItem>
                  <SelectItem value="size-asc">Smallest size</SelectItem>
                </SelectContent>
              </Select>

              {/* View toggle */}
              <div
                className="inline-flex rounded-lg border border-border bg-background/60 p-0.5"
                role="group"
                aria-label="View mode"
              >
                <Button
                  type="button"
                  variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => setViewMode('grid')}
                  aria-label="Grid view"
                  title="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  onClick={() => setViewMode('list')}
                  aria-label="List view"
                  title="List view"
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>

          <CategoryFilter
            selected={selectedCategory}
            onSelect={handleCategoryChange}
            counts={categoryCounts}
            categories={categoryNames}
          />
        </CardContent>
      </Card>

      {/* Main library body: loading / error / empty / results */}
      {isLoading ? (
        <LoadingState label="Refreshing document library..." rows={4} />
      ) : simulatedError ? (
        <Card className="border-destructive/40">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-destructive/15 text-destructive">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-foreground">
                Unable to load document list
              </h3>
              <p className="text-sm text-muted-foreground">{simulatedError}</p>
            </div>
            <Button type="button" onClick={handleSimulatedRefresh}>
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : filteredDocuments.length === 0 ? (
        <EmptyState
          icon={Files}
          title="No matching documents found"
          description={
            documents.length === 0
              ? 'Your document library is empty. Upload your first document to begin.'
              : 'Try adjusting your search keywords, folder filter, or selected category.'
          }
          action={
            <>
              {(selectedCategory !== 'All' ||
                selectedFolder !== 'all' ||
                selectedTagId !== 'all' ||
                localSearch.trim() !== '') && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setLocalSearch('')
                    setGlobalSearch('')
                    handleCategoryChange('All')
                    handleFolderChange('all')
                    handleTagChange('all')
                  }}
                >
                  Clear filters
                </Button>
              )}
              <Button asChild>
                <Link to="/upload">Upload Document</Link>
              </Button>
            </>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filteredDocuments.map((doc) => (
            <DocumentCard
              key={doc.id}
              document={doc}
              folderName={doc.folderId ? folderMap[doc.folderId] : undefined}
              onPreview={(d) => navigate(`/documents/${d.id}`)}
              onRename={(d) => {
                setRenameTarget(d)
                setRenameValue(d.title)
              }}
              onDownload={simulateDownloadDocument}
              onMove={(d) => {
                setMoveTarget(d)
                setMoveFolderId(d.folderId ?? 'none')
              }}
              onDelete={(d) => setDeleteTarget(d)}
            />
          ))}
        </div>
      ) : (
        <DocumentTable
          documents={filteredDocuments}
          folderMap={folderMap}
          onPreview={(d) => navigate(`/documents/${d.id}`)}
          onRename={(d) => {
            setRenameTarget(d)
            setRenameValue(d.title)
          }}
          onDownload={simulateDownloadDocument}
          onMove={(d) => {
            setMoveTarget(d)
            setMoveFolderId(d.folderId ?? 'none')
          }}
          onDelete={(d) => setDeleteTarget(d)}
        />
      )}

      {/* Utility bar for verifying Error/Loading states cleanly in Phase 1 */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground pt-1">
        <span>
          Showing {filteredDocuments.length} of {documents.length} documents
        </span>
        <button
          type="button"
          onClick={() =>
            setSimulatedError(
              'Simulated network interruption while fetching documents (Phase 1 state demo).',
            )
          }
          className="hover:text-foreground underline underline-offset-2 cursor-pointer"
        >
          Test error state
        </button>
      </div>

      {/* Rename Document Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename Document</DialogTitle>
            <DialogDescription>
              Update the display title for {renameTarget?.fileName}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="rename-doc-input">Document title</Label>
            <Input
              id="rename-doc-input"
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
              disabled={!renameValue.trim()}
              onClick={() => {
                if (renameTarget && renameValue.trim()) {
                  renameDocument(renameTarget.id, renameValue)
                  setRenameTarget(null)
                }
              }}
            >
              Save Title
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move Document Dialog */}
      <Dialog open={Boolean(moveTarget)} onOpenChange={(o) => !o && setMoveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Move to Folder</DialogTitle>
            <DialogDescription>
              Choose a destination folder for "{moveTarget?.title}".
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Destination folder</Label>
            <Select value={moveFolderId} onValueChange={setMoveFolderId}>
              <SelectTrigger>
                <SelectValue placeholder="Select folder" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Unfiled Root</SelectItem>
                {folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setMoveTarget(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (moveTarget) {
                  moveDocument(moveTarget.id, moveFolderId === 'none' ? null : moveFolderId)
                  setMoveTarget(null)
                }
              }}
            >
              Move Document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete document?"
        description={`Are you sure you want to remove "${deleteTarget?.title}" from your local demo library?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) {
            deleteDocument(deleteTarget.id)
          }
        }}
      />
    </div>
  )
}
