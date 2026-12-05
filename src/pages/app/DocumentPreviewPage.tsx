import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  FileQuestion,
  Pencil,
  Trash2,
} from 'lucide-react'
import { CategoryBadge } from '@/components/common/CategoryBadge'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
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
import { formatBytes, formatDate } from '@/utils/formatters'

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
            <Link to="/documents">Return to My Documents</Link>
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
    <Card className="h-fit">
      <CardHeader className="border-b border-border pb-4">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1 min-w-0">
            <CardTitle className="break-words text-base">{document.title}</CardTitle>
            <p className="truncate text-xs text-muted-foreground">{document.fileName}</p>
          </div>
          <CategoryBadge category={document.category} className="shrink-0" />
        </div>
      </CardHeader>

      <CardContent className="p-5 space-y-5">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
          <div>
            <dt className="text-xs text-muted-foreground">File type</dt>
            <dd className="font-medium text-foreground mt-0.5">{document.fileType}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">File size</dt>
            <dd className="font-medium text-foreground mt-0.5">
              {formatBytes(document.fileSizeBytes)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Category</dt>
            <dd className="font-medium text-foreground mt-0.5">{document.category}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Folder</dt>
            <dd className="font-medium text-foreground mt-0.5 truncate">{folderName}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Upload date</dt>
            <dd className="font-medium text-foreground mt-0.5">
              {formatDate(document.uploadDate)}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Issue date</dt>
            <dd className="font-medium text-foreground mt-0.5">
              {formatDate(document.issueDate)}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Expiry date</dt>
            <dd className="font-medium text-foreground mt-0.5">
              {document.expiryDate ? formatDate(document.expiryDate) : 'No expiry date'}
            </dd>
          </div>
          <div className="col-span-2">
            <dt className="text-xs text-muted-foreground">Tags</dt>
            <dd className="mt-1 flex flex-wrap gap-1.5">
              {document.tags && document.tags.length > 0 ? (
                document.tags.map((tag) => (
                  <TagBadge key={tag.id} name={tag.name} color={tag.color} showIcon />
                ))
              ) : (
                <span className="text-xs text-muted-foreground">No tags assigned</span>
              )}
            </dd>
          </div>
        </dl>

        {document.description && (
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            {document.description}
          </div>
        )}

        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={openEditDialog}>
            <Pencil className="h-4 w-4" />
            Edit Details
          </Button>
          <Button
            type="button"
            onClick={() => void simulateDownloadDocument(document)}
          >
            <Download className="h-4 w-4" />
            {isApiMode ? 'Download File' : 'Download (Mock)'}
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-4 w-4" />
            Delete Document
          </Button>
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-6">
      <PageHeader
        title={document.title}
        description={`Viewing ${document.fileName} · ${document.category}`}
        breadcrumb={
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Link to="/documents" className="inline-flex items-center gap-1 hover:text-foreground">
              <ArrowLeft className="h-3.5 w-3.5" />
              My Documents
            </Link>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!prevDoc}
              onClick={() => prevDoc && navigate(`/documents/${prevDoc.id}`)}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!nextDoc}
              onClick={() => nextDoc && navigate(`/documents/${nextDoc.id}`)}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        }
      />

      {/* Desktop split-screen layout */}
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

      {/* Mobile & Tablet tabbed view (Preview vs Details) */}
      <div className="lg:hidden">
        <Tabs defaultValue="preview">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="preview">Preview</TabsTrigger>
            <TabsTrigger value="details">Document Details</TabsTrigger>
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
            <DialogTitle>Edit Document Details</DialogTitle>
            <DialogDescription>
              Update metadata for {document.fileName}.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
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
            <Button type="button" variant="outline" onClick={() => setEditOpen(false)}>
              Cancel
            </Button>
            <Button type="button" disabled={!editTitle.trim()} onClick={() => void handleSaveEdit()}>
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmationDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="Delete this document?"
        description={`Are you sure you want to delete "${document.title}" from your local demo library?`}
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
