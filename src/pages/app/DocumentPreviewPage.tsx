import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileQuestion,
  Folder,
  Pencil,
  Trash2,
} from 'lucide-react'
import { CategoryDot } from '@/components/common/CategoryBadge'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { KindPill } from '@/components/common/DocThumb'
import { DocumentPreview } from '@/components/common/DocumentPreview'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { TagBadge } from '@/components/common/TagBadge'
import { TagSelector } from '@/components/common/TagSelector'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import type { DocumentCategory } from '@/types'
import { DOCUMENT_CATEGORIES } from '@/utils/constants'
import { formatBytes, formatDate, relTime } from '@/utils/formatters'

export function DocumentPreviewPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    dataMode,
    documents,
    folders,
    categories,
    tags,
    updateDocument,
    setDocumentTags,
    deleteDocument,
    simulateDownloadDocument,
    getDocumentSignedUrl,
  } = useAppState()
  const isApiMode = dataMode === 'api'

  const [remotePreviewUrl, setRemotePreviewUrl] = useState<string | null>(null)
  const [isLoadingPreview, setIsLoadingPreview] = useState(false)

  const categoryNames = useMemo(
    () =>
      categories.length > 0
        ? categories.map((c) => c.name as DocumentCategory)
        : DOCUMENT_CATEGORIES,
    [categories],
  )

  const currentIndex = documents.findIndex((d) => d.id === id)
  const document = currentIndex >= 0 ? documents[currentIndex] : undefined

  const prevDoc = currentIndex > 0 ? documents[currentIndex - 1] : null
  const nextDoc =
    currentIndex >= 0 && currentIndex < documents.length - 1
      ? documents[currentIndex + 1]
      : null

  const folderName = useMemo(() => {
    if (!document?.folderId) return 'Unfiled Root'
    return folders.find((f) => f.id === document.folderId)?.name || 'Unfiled Root'
  }, [document, folders])

  const [editOpen, setEditOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)

  const [editTitle, setEditTitle] = useState('')
  const [editCategory, setEditCategory] = useState<DocumentCategory>('Academic')
  const [editFolderId, setEditFolderId] = useState<string>('none')
  const [editIssueDate, setEditIssueDate] = useState('')
  const [editExpiryDate, setEditExpiryDate] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editTagIds, setEditTagIds] = useState<string[]>([])

  const documentId = document?.id
  const hasLocalPreview = Boolean(document?.localPreviewUrl)

  useEffect(() => {
    if (!isApiMode || !documentId || hasLocalPreview) {
      return
    }
    let cancelled = false
    const timer = window.setTimeout(() => {
      if (cancelled) return
      setIsLoadingPreview(true)
      setRemotePreviewUrl(null)
      void getDocumentSignedUrl(documentId).then((url) => {
        if (cancelled) return
        setRemotePreviewUrl(url)
        setIsLoadingPreview(false)
      })
    }, 0)
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [documentId, getDocumentSignedUrl, hasLocalPreview, isApiMode])

  if (!document) {
    return (
      <EmptyState
        icon={FileQuestion}
        title="Document not found"
        description="This document may have been deleted or the URL is no longer valid."
        action={
          <Button asChild>
            <Link to="/documents">Return to All documents</Link>
          </Button>
        }
      />
    )
  }

  const openEditDialog = () => {
    setEditTitle(document.title)
    setEditCategory(document.category)
    setEditFolderId(document.folderId ?? 'none')
    setEditIssueDate(document.issueDate || '')
    setEditExpiryDate(document.expiryDate || '')
    setEditDescription(document.description || '')
    setEditTagIds((document.tags ?? []).map((t) => t.id))
    setEditOpen(true)
  }

  const toggleEditTag = (tagId: string) => {
    setEditTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((idItem) => idItem !== tagId) : [...prev, tagId],
    )
  }

  const handleSaveEdit = async () => {
    if (!editTitle.trim()) return
    try {
      await updateDocument(document.id, {
        title: editTitle,
        category: editCategory,
        folderId: editFolderId === 'none' ? null : editFolderId,
        issueDate: editIssueDate || undefined,
        expiryDate: editExpiryDate || undefined,
        description: editDescription || undefined,
      })
      const currentIds = (document.tags ?? []).map((t) => t.id).sort().join(',')
      const nextIds = [...editTagIds].sort().join(',')
      if (currentIds !== nextIds) {
        await setDocumentTags(document.id, editTagIds)
      }
      setEditOpen(false)
    } catch (err) {
      ignoreAlreadyReportedActionError(err)
    }
  }

  const detailsPanel = (
    <Card className="h-fit overflow-hidden">
      <CardHeader className="border-b border-line pb-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <KindPill fileType={document.fileType} className="mt-0.5 shrink-0" />
            <div className="min-w-0">
              <CardTitle className="break-words text-[15px]">{document.title}</CardTitle>
              <p className="mt-0.5 truncate text-xs text-ink-3">{document.fileName}</p>
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-5">
        <div>
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
            Properties
          </h4>
          <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4">
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Type
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">{document.fileType} file</dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Size
              </dt>
              <dd className="tnum mt-0.5 text-[13px] text-ink">
                {formatBytes(document.fileSizeBytes)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Category
              </dt>
              <dd className="mt-0.5 inline-flex items-center gap-1.5 text-[13px] text-ink">
                <CategoryDot category={document.category} />
                {document.category}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Folder
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink truncate">
                {document.folderId ? (
                  <Link
                    to={`/documents?folder=${document.folderId}`}
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                  >
                    <Folder className="size-3.5 shrink-0" />
                    <span className="truncate">{folderName}</span>
                  </Link>
                ) : (
                  <span className="text-ink-3">{folderName}</span>
                )}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Uploaded
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {formatDate(document.uploadDate)}{' '}
                <span className="text-xs text-ink-3">({relTime(document.uploadDate)})</span>
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Issue date
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {document.issueDate ? formatDate(document.issueDate) : 'Not set'}
              </dd>
            </div>
            <div className="col-span-2">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                Expiry date
              </dt>
              <dd className="mt-0.5 text-[13px] text-ink">
                {document.expiryDate ? formatDate(document.expiryDate) : 'No expiry date'}
              </dd>
            </div>
          </dl>
        </div>

        <div className="border-t border-line pt-4">
          <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
            Tags
          </h4>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {document.tags && document.tags.length > 0 ? (
              document.tags.map((tag) => (
                <TagBadge key={tag.id} name={tag.name} color={tag.color} showIcon />
              ))
            ) : (
              <span className="text-xs text-ink-3">No tags assigned</span>
            )}
          </div>
        </div>

        {document.description && (
          <div className="rounded-md border border-line bg-surface-2/60 p-3 text-xs leading-5 text-ink-2">
            {document.description}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-line pt-4">
          <Button type="button" onClick={() => void simulateDownloadDocument(document)}>
            <Download className="size-4" />
            {isApiMode ? 'Download File' : 'Download (Preview)'}
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="secondary" onClick={openEditDialog}>
              <Pencil className="size-4" />
              Edit details
            </Button>
            <Button
              type="button"
              variant="danger-ghost"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="size-4" />
              Delete
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: '/documents', label: 'All documents' }}
        title={document.title}
        description={`${document.fileName} · ${document.category} · ${formatBytes(document.fileSizeBytes)}`}
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!prevDoc}
              onClick={() => prevDoc && navigate(`/documents/${prevDoc.id}`)}
            >
              <ChevronLeft className="size-4" />
              Previous
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={!nextDoc}
              onClick={() => nextDoc && navigate(`/documents/${nextDoc.id}`)}
            >
              Next
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />

      {/* Desktop split-screen preview */}
      <div className="hidden lg:grid lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-8">
          <DocumentPreview
            document={document}
            previewUrl={remotePreviewUrl}
            isLoadingPreview={isLoadingPreview}
          />
        </div>
        <div className="lg:col-span-4">{detailsPanel}</div>
      </div>

      {/* Mobile & tablet tabs */}
      <div className="lg:hidden">
        <Tabs defaultValue="preview">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>
          <TabsContent value="preview">
            <DocumentPreview
              document={document}
              previewUrl={remotePreviewUrl}
              isLoadingPreview={isLoadingPreview}
            />
          </TabsContent>
          <TabsContent value="details">{detailsPanel}</TabsContent>
        </Tabs>
      </div>

      {/* Edit Details Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit document details</DialogTitle>
            <DialogDescription>
              Update metadata for {document.fileName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="edit-doc-title">Document title</Label>
              <Input
                id="edit-doc-title"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Category</Label>
                <Select
                  value={editCategory}
                  onValueChange={(v) => setEditCategory(v as DocumentCategory)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {categoryNames.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Folder</Label>
                <Select value={editFolderId} onValueChange={setEditFolderId}>
                  <SelectTrigger>
                    <SelectValue />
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

              <div className="space-y-1.5">
                <Label htmlFor="edit-issue-date">Issue date</Label>
                <Input
                  id="edit-issue-date"
                  type="date"
                  value={editIssueDate}
                  onChange={(e) => setEditIssueDate(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-expiry-date">Expiry date</Label>
                <Input
                  id="edit-expiry-date"
                  type="date"
                  value={editExpiryDate}
                  onChange={(e) => setEditExpiryDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="edit-doc-notes">Notes</Label>
              <Textarea
                id="edit-doc-notes"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Tags</Label>
              <TagSelector tags={tags} selectedTagIds={editTagIds} onToggle={toggleEditTag} />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={!editTitle.trim()} onClick={() => void handleSaveEdit()}>
              Save changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete document?"
        description={`Are you sure you want to permanently remove "${document.title}"?`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => {
          deleteDocument(document.id)
          navigate('/documents')
        }}
      />
    </div>
  )
}
