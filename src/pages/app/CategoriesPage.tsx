import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Award,
  Briefcase,
  FolderOpen,
  GraduationCap,
  IdCard,
  Pencil,
  Plus,
  Receipt,
  Tag,
  Tags,
  Trash2,
  Upload,
} from 'lucide-react'
import { CategoryBadge } from '@/components/common/CategoryBadge'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { TagBadge } from '@/components/common/TagBadge'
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
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import {
  getUserFacingActionError,
  ignoreAlreadyReportedActionError,
} from '@/services/authRequestRunner'
import type { CategoryItem, DocumentCategory, TagColor, TagItem } from '@/types'
import { CATEGORY_DESCRIPTIONS, DOCUMENT_CATEGORIES } from '@/utils/constants'
import { formatBytes } from '@/utils/formatters'

const TAG_COLORS: { value: TagColor; label: string }[] = [
  { value: 'blue', label: 'Blue' },
  { value: 'teal', label: 'Teal' },
  { value: 'indigo', label: 'Indigo' },
  { value: 'amber', label: 'Amber' },
  { value: 'slate', label: 'Slate' },
]

const CATEGORY_ICONS: Record<string, typeof GraduationCap> = {
  Academic: GraduationCap,
  Identity: IdCard,
  Certificates: Award,
  Career: Briefcase,
  Financial: Receipt,
  Others: FolderOpen,
}

export function CategoriesPage() {
  const navigate = useNavigate()
  const {
    documents,
    categories,
    tags,
    createCategory,
    deleteCategory,
    createTag,
    updateTag,
    deleteTag,
  } = useAppState()

  const [createOpen, setCreateOpen] = useState(false)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [isCreating, setIsCreating] = useState(false)
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<CategoryItem | null>(null)

  const [tagDialogOpen, setTagDialogOpen] = useState(false)
  const [editingTag, setEditingTag] = useState<TagItem | null>(null)
  const [tagName, setTagName] = useState('')
  const [tagColor, setTagColor] = useState<TagColor>('blue')
  const [tagError, setTagError] = useState<string | null>(null)
  const [isSavingTag, setIsSavingTag] = useState(false)
  const [deleteTagTarget, setDeleteTagTarget] = useState<TagItem | null>(null)

  const displayCategories =
    categories.length > 0
      ? categories
      : DOCUMENT_CATEGORIES.map((cat) => ({
          id: `sys-${cat.toLowerCase()}`,
          name: cat,
          slug: cat.toLowerCase(),
          description: CATEGORY_DESCRIPTIONS[cat],
          system: true,
        }))

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = name.trim()
    if (trimmed.length < 2) {
      setFormError('Category name must be at least 2 characters.')
      return
    }
    setFormError(null)
    setIsCreating(true)
    try {
      await createCategory(trimmed, description)
      setName('')
      setDescription('')
      setCreateOpen(false)
    } catch (err) {
      const message = getUserFacingActionError(err, 'Unable to create category.')
      if (message) {
        setFormError(message)
      }
    } finally {
      setIsCreating(false)
    }
  }

  const openCreateTagDialog = () => {
    setEditingTag(null)
    setTagName('')
    setTagColor('blue')
    setTagError(null)
    setTagDialogOpen(true)
  }

  const openEditTagDialog = (tag: TagItem) => {
    setEditingTag(tag)
    setTagName(tag.name)
    setTagColor(tag.color)
    setTagError(null)
    setTagDialogOpen(true)
  }

  const handleSaveTag = async (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = tagName.trim()
    if (!trimmed) {
      setTagError('Tag name is required.')
      return
    }
    setTagError(null)
    setIsSavingTag(true)
    try {
      if (editingTag) {
        await updateTag(editingTag.id, { name: trimmed, color: tagColor })
      } else {
        await createTag(trimmed, tagColor)
      }
      setTagDialogOpen(false)
    } catch (err) {
      const message = getUserFacingActionError(err, 'Unable to save tag.')
      if (message) {
        setTagError(message)
      }
    } finally {
      setIsSavingTag(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Browse your documents grouped by standardized and custom student document categories."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              New Category
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="h-4 w-4" />
                Upload Document
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {displayCategories.map((cat) => {
          const categoryName = cat.name as DocumentCategory
          const Icon = CATEGORY_ICONS[categoryName] || Tags
          const docs = documents.filter((d) => d.category === categoryName)
          const totalBytes = docs.reduce((sum, d) => sum + d.fileSizeBytes, 0)

          return (
            <Card
              key={cat.id}
              onClick={() => navigate(`/documents?category=${encodeURIComponent(categoryName)}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate(`/documents?category=${encodeURIComponent(categoryName)}`)
                }
              }}
              className="group cursor-pointer transition-all hover:border-primary/50 hover:shadow-md"
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CategoryBadge category={categoryName} />
                    {!cat.system && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete category ${cat.name}`}
                        title="Delete custom category"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteCategoryTarget(cat)
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                      {cat.name}
                    </h3>
                    {!cat.system && (
                      <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        Custom
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {cat.description ||
                      CATEGORY_DESCRIPTIONS[categoryName] ||
                      'Custom category for organizing student records.'}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {docs.length} {docs.length === 1 ? 'document' : 'documents'}
                  </span>
                  <span>{formatBytes(totalBytes)}</span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Document Tags Management */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-border pb-4">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Tag className="h-4 w-4 text-primary" />
              Document Tags
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Add flexible color-coded tags to filter documents across folders and categories.
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={openCreateTagDialog}>
            <Plus className="h-4 w-4" />
            New Tag
          </Button>
        </CardHeader>
        <CardContent className="p-5">
          {tags.length === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No tags created yet. Create a tag such as &ldquo;Scholarships&rdquo; or
              &ldquo;Exam Prep&rdquo; to organize documents across folders.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {tags.map((tag) => {
                const taggedCount = documents.filter((d) =>
                  d.tags?.some((dt) => dt.id === tag.id),
                ).length
                return (
                  <div
                    key={tag.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/20 px-4 py-3"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/documents?tag=${encodeURIComponent(tag.id)}`)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-85 cursor-pointer"
                    >
                      <TagBadge name={tag.name} color={tag.color} showIcon />
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {taggedCount} {taggedCount === 1 ? 'doc' : 'docs'}
                      </span>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit tag ${tag.name}`}
                        onClick={() => openEditTagDialog(tag)}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete tag ${tag.name}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => setDeleteTagTarget(tag)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Custom Category Dialog */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleCreateCategory}>
            <DialogHeader>
              <DialogTitle>Create Custom Category</DialogTitle>
              <DialogDescription>
                Add a dedicated category tailored to your degree, research, or student club
                documents.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {formError && <p className="text-xs text-destructive">{formError}</p>}

              <div className="space-y-1.5">
                <Label htmlFor="category-name">Category name</Label>
                <Input
                  id="category-name"
                  placeholder="e.g. Lab Research"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="category-description">Description (optional)</Label>
                <Textarea
                  id="category-description"
                  placeholder="What records belong in this category?"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setCreateOpen(false)}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating ? 'Creating...' : 'Create Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Create / Edit Tag Dialog */}
      <Dialog open={tagDialogOpen} onOpenChange={setTagDialogOpen}>
        <DialogContent className="max-w-md">
          <form onSubmit={handleSaveTag}>
            <DialogHeader>
              <DialogTitle>{editingTag ? 'Edit Tag' : 'Create Document Tag'}</DialogTitle>
              <DialogDescription>
                Choose a clear label and badge color to group related student records.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              {tagError && <p className="text-xs text-destructive">{tagError}</p>}

              <div className="space-y-1.5">
                <Label htmlFor="tag-name-input">Tag name</Label>
                <Input
                  id="tag-name-input"
                  placeholder="e.g. Scholarships"
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label>Badge color</Label>
                <div className="flex flex-wrap gap-2">
                  {TAG_COLORS.map((option) => (
                    <Button
                      key={option.value}
                      type="button"
                      size="sm"
                      variant={tagColor === option.value ? 'default' : 'outline'}
                      onClick={() => setTagColor(option.value)}
                    >
                      {option.label}
                    </Button>
                  ))}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setTagDialogOpen(false)}
                disabled={isSavingTag}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingTag}>
                {isSavingTag ? 'Saving...' : editingTag ? 'Save Tag' : 'Create Tag'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Custom Category Confirmation */}
      <ConfirmationDialog
        open={deleteCategoryTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteCategoryTarget(null)
        }}
        title="Delete custom category?"
        description={
          deleteCategoryTarget
            ? `Delete "${deleteCategoryTarget.name}"? Any documents currently assigned to this category will be safely moved to "Others" without deleting your files.`
            : ''
        }
        confirmLabel="Delete Category"
        variant="destructive"
        onConfirm={() => {
          if (deleteCategoryTarget) {
            void deleteCategory(deleteCategoryTarget.id).catch(ignoreAlreadyReportedActionError)
          }
        }}
      />

      {/* Delete Tag Confirmation */}
      <ConfirmationDialog
        open={deleteTagTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTagTarget(null)
        }}
        title="Delete tag?"
        description={
          deleteTagTarget
            ? `Remove tag "${deleteTagTarget.name}"? Linked documents will remain intact in your library.`
            : ''
        }
        confirmLabel="Delete Tag"
        variant="destructive"
        onConfirm={() => {
          if (deleteTagTarget) {
            void deleteTag(deleteTagTarget.id).catch(ignoreAlreadyReportedActionError)
          }
        }}
      />
    </div>
  )
}
