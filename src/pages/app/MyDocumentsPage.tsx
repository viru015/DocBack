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
  X,
} from 'lucide-react'
import { CategoryFilter } from '@/components/common/CategoryFilter'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { DocThumb } from '@/components/common/DocThumb'
import { DocumentCard } from '@/components/common/DocumentCard'
import { DocumentTable } from '@/components/common/DocumentTable'
import { EmptyState } from '@/components/common/EmptyState'
import { FolderArt } from '@/components/common/FolderArt'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/common/PageHeader'
import { SearchBar } from '@/components/common/SearchBar'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { cn } from '@/lib/utils'
import type { DocumentCategory, DocumentItem, SortOption } from '@/types'
import { DOCUMENT_CATEGORIES } from '@/utils/constants'
import { THUMB_SIZES } from '@/utils/visualTokens'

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

  const [isLoading, setIsLoading] = useState(false)
  const [simulatedError, setSimulatedError] = useState<string | null>(null)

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

  const clearAllFilters = () => {
    setLocalSearch('')
    setGlobalSearch('')
    handleCategoryChange('All')
    handleFolderChange('all')
    handleTagChange('all')
  }

  const handleSimulatedRefresh = () => {
    setSimulatedError(null)
    setIsLoading(true)
    window.setTimeout(() => {
      setIsLoading(false)
    }, 400)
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

  const hasFilters =
    selectedCategory !== 'All' ||
    selectedFolder !== 'all' ||
    selectedTagId !== 'all' ||
    localSearch.trim() !== ''

  return (
    <div className="space-y-5">
      <PageHeader
        title="All documents"
        description={`${filteredDocuments.length} ${
          filteredDocuments.length === 1 ? 'document' : 'documents'
        } · Search, filter, preview, and organize your student library.`}
        breadcrumb={
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-ink-3"
          >
            <Link to="/dashboard" className="hover:text-ink">
              Overview
            </Link>
            <ChevronRight className="size-3.5 text-ink-4" />
            <button
              type="button"
              onClick={clearAllFilters}
              className="hover:text-ink cursor-pointer"
            >
              Documents
            </button>
            {activeFolderLabel && (
              <>
                <ChevronRight className="size-3.5 text-ink-4" />
                <span className="font-medium text-ink">{activeFolderLabel}</span>
              </>
            )}
            {selectedCategory !== 'All' && (
              <>
                <ChevronRight className="size-3.5 text-ink-4" />
                <span className="font-medium text-primary">{selectedCategory}</span>
              </>
            )}
            {activeTagLabel && (
              <>
                <ChevronRight className="size-3.5 text-ink-4" />
                <span className="font-medium text-primary">#{activeTagLabel}</span>
              </>
            )}
          </nav>
        }
        actions={
          <>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleSimulatedRefresh}
              title="Refresh library view"
            >
              <RefreshCw className="size-4" />
              Refresh
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="size-4" />
                Upload document
              </Link>
            </Button>
          </>
        }
      />

      {/* Filter toolbar */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <SearchBar
            value={localSearch}
            onChange={(val) => {
              setLocalSearch(val)
              setGlobalSearch(val)
            }}
            placeholder="Filter by title, filename, folder, category, or tag..."
            className="w-full lg:max-w-sm"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Select value={selectedFolder} onValueChange={handleFolderChange}>
              <SelectTrigger className="h-9 w-[170px]" aria-label="Filter by folder">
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

            <Select value={selectedTagId} onValueChange={handleTagChange}>
              <SelectTrigger className="h-9 w-[155px]" aria-label="Filter by tag">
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
              <SelectTrigger className="h-9 w-[170px]" aria-label="Sort documents">
                <div className="flex items-center gap-1.5">
                  <ArrowUpDown className="size-3.5 text-ink-3" />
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

            {/* Segmented grid / list toggle */}
            <div
              className="inline-flex rounded-md bg-surface-2 p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'grid'}
                onClick={() => setViewMode('grid')}
                aria-label="Grid view"
                title="Grid view"
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-sm transition-colors cursor-pointer',
                  viewMode === 'grid'
                    ? 'bg-surface text-ink shadow-card'
                    : 'text-ink-3 hover:text-ink',
                )}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                aria-label="List view"
                title="List view"
                className={cn(
                  'inline-flex h-8 w-8 items-center justify-center rounded-sm transition-colors cursor-pointer',
                  viewMode === 'list'
                    ? 'bg-surface text-ink shadow-card'
                    : 'text-ink-3 hover:text-ink',
                )}
              >
                <List className="size-4" />
              </button>
            </div>
          </div>
        </div>

        <CategoryFilter
          selected={selectedCategory}
          onSelect={handleCategoryChange}
          counts={categoryCounts}
          categories={categoryNames}
        />

        {hasFilters && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-3">
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => handleCategoryChange('All')}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink-2 hover:text-ink cursor-pointer"
              >
                Category: {selectedCategory}
                <X className="size-3" />
              </button>
            )}
            {activeFolderLabel && (
              <button
                type="button"
                onClick={() => handleFolderChange('all')}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink-2 hover:text-ink cursor-pointer"
              >
                Folder: {activeFolderLabel}
                <X className="size-3" />
              </button>
            )}
            {activeTagLabel && (
              <button
                type="button"
                onClick={() => handleTagChange('all')}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink-2 hover:text-ink cursor-pointer"
              >
                Tag: #{activeTagLabel}
                <X className="size-3" />
              </button>
            )}
            {localSearch.trim() !== '' && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('')
                  setGlobalSearch('')
                }}
                className="inline-flex h-7 items-center gap-1 rounded-full border border-line bg-surface-2 px-2.5 text-xs font-medium text-ink-2 hover:text-ink cursor-pointer"
              >
                Search: “{localSearch.trim()}”
                <X className="size-3" />
              </button>
            )}
            <button
              type="button"
              onClick={clearAllFilters}
              className="ml-1 text-xs font-medium text-primary hover:underline cursor-pointer"
            >
              Clear all
            </button>
          </div>
        )}
      </Card>

      {/* Main library body */}
      {isLoading ? (
        <LoadingState label="Refreshing document library..." rows={4} />
      ) : simulatedError ? (
        <Card className="border-danger/35 p-8">
          <div className="flex flex-col items-center justify-center gap-3 text-center">
            <span className="flex size-11 items-center justify-center rounded-full bg-danger-soft text-danger">
              <AlertTriangle className="size-5" />
            </span>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-ink">Unable to load document list</h3>
              <p className="text-sm text-ink-3">{simulatedError}</p>
            </div>
            <Button type="button" onClick={handleSimulatedRefresh}>
              Retry
            </Button>
          </div>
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
              {hasFilters && (
                <Button type="button" variant="secondary" onClick={clearAllFilters}>
                  Clear filters
                </Button>
              )}
              <Button asChild>
                <Link to="/upload">Upload document</Link>
              </Button>
            </>
          }
        />
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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

      {/* Footer count & utility check */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-ink-3">
        <span className="tnum">
          Showing {filteredDocuments.length} of {documents.length} documents
        </span>
        <button
          type="button"
          onClick={() =>
            setSimulatedError(
              'Simulated network interruption while fetching documents (preview check).',
            )
          }
          className="hover:text-ink underline underline-offset-2 cursor-pointer"
        >
          Test error state
        </button>
      </div>

      {/* Rename Document Dialog */}
      <Dialog open={Boolean(renameTarget)} onOpenChange={(o) => !o && setRenameTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Rename document</DialogTitle>
            <DialogDescription>
              Update the display title for {renameTarget?.fileName}.
            </DialogDescription>
          </DialogHeader>
          {renameTarget && (
            <div className="flex items-center gap-3 py-1">
              <DocThumb doc={renameTarget} size="sm" className={THUMB_SIZES.sm} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <Label htmlFor="rename-doc-input">Document title</Label>
                <Input
                  id="rename-doc-input"
                  value={renameValue}
                  onChange={(e) => setRenameValue(e.target.value)}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setRenameTarget(null)}>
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
              Save title
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Move Document Dialog with visual FolderArt picker */}
      <Dialog open={Boolean(moveTarget)} onOpenChange={(o) => !o && setMoveTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Move to folder</DialogTitle>
            <DialogDescription>
              Choose a destination folder for “{moveTarget?.title}”.
            </DialogDescription>
          </DialogHeader>
          <ul className="max-h-[45vh] space-y-1.5 overflow-y-auto py-1">
            <li>
              <button
                type="button"
                onClick={() => setMoveFolderId('none')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer',
                  moveFolderId === 'none'
                    ? 'border-primary bg-primary-soft/60'
                    : 'border-line hover:bg-surface-2',
                )}
              >
                <FolderArt color="slate" size={32} />
                <span className="flex-1 text-[13.5px] font-medium text-ink">
                  Unfiled Root
                </span>
                {moveTarget?.folderId === null && (
                  <span className="text-xs text-ink-3">Current</span>
                )}
                {moveFolderId === 'none' && (
                  <span className="size-2 rounded-full bg-primary" />
                )}
              </button>
            </li>
            {folders.map((folder) => (
              <li key={folder.id}>
                <button
                  type="button"
                  onClick={() => setMoveFolderId(folder.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors cursor-pointer',
                    moveFolderId === folder.id
                      ? 'border-primary bg-primary-soft/60'
                      : 'border-line hover:bg-surface-2',
                  )}
                >
                  <FolderArt color={folder.color} size={32} />
                  <span className="flex-1 text-[13.5px] font-medium text-ink">
                    {folder.name}
                  </span>
                  {moveTarget?.folderId === folder.id && (
                    <span className="text-xs text-ink-3">Current</span>
                  )}
                  {moveFolderId === folder.id && (
                    <span className="size-2 rounded-full bg-primary" />
                  )}
                </button>
              </li>
            ))}
          </ul>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setMoveTarget(null)}>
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
              Move document
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete document?"
        description={`Are you sure you want to remove "${deleteTarget?.title}"?`}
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
