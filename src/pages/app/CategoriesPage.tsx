import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ChevronRight, Pencil, Plus, Tag, Trash2, Upload } from 'lucide-react'
import { CategoryIconWell } from '@/components/common/CategoryBadge'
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

const TAG_COLORS: { value: TagColor; label: string; hex: string }[] = [
  { value: 'blue', label: 'Blue', hex: '#2f6fdb' },
  { value: 'teal', label: 'Teal', hex: '#178379' },
  { value: 'indigo', label: 'Indigo', hex: '#5552c7' },
  { value: 'amber', label: 'Amber', hex: '#c77c16' },
  { value: 'slate', label: 'Slate', hex: '#64748b' },
]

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
        title="Categories & Tags"
        description="Browse documents by built-in or custom categories, and organize across folders with flexible tags."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(true)}>
              <Plus className="size-4" />
              New category
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="size-4" />
                Upload document
              </Link>
            </Button>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {displayCategories.map((cat) => {
          const categoryName = cat.name as DocumentCategory
          const docs = documents.filter((d) => d.category === categoryName)
          const totalBytes = docs.reduce((sum, d) => sum + d.fileSizeBytes, 0)

          return (
            <Card
              key={cat.id}
              interactive
              onClick={() => navigate(`/documents?category=${encodeURIComponent(categoryName)}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate(`/documents?category=${encodeURIComponent(categoryName)}`)
                }
              }}
              className="group p-5 flex flex-col justify-between focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <CategoryIconWell category={categoryName} size="lg" />
                  <div className="flex items-center gap-1">
                    {!cat.system && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete category ${cat.name}`}
                        title="Delete custom category"
                        className="text-ink-3 hover:text-danger hover:bg-danger-soft"
                        onClick={(e) => {
                          e.stopPropagation()
                          setDeleteCategoryTarget(cat)
                        }}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    )}
                    <ChevronRight className="size-4 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-2" />
                  </div>
                </div>

                <div className="mt-4 flex items-center gap-2">
                  <h3 className="text-[16px] font-semibold text-ink group-hover:text-primary transition-colors">
                    {cat.name}
                  </h3>
                  {!cat.system && (
                    <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-ink-3">
                      Custom
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[13px] leading-5 text-ink-3">
                  {cat.description ||
                    CATEGORY_DESCRIPTIONS[categoryName] ||
                    'Custom category for organizing student records.'}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs text-ink-3">
                <span className="tnum font-medium text-ink-2">
                  {docs.length} {docs.length === 1 ? 'document' : 'documents'}
                </span>
                <span className="tnum">{formatBytes(totalBytes)}</span>
              </div>
            </Card>
          )
        })}
      </div>

      {/* Document Tags */}
      <Card>
        <CardHeader className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <CardTitle className="flex items-center gap-2">
              <Tag className="size-4 text-primary" />
              Document Tags
            </CardTitle>
            <p className="text-xs text-ink-3">
              Add color-coded tags to filter related documents across folders and categories.
            </p>
          </div>
          <Button type="button" variant="secondary" size="sm" onClick={openCreateTagDialog}>
            <Plus className="size-4" />
            New tag
          </Button>
        </CardHeader>
        <CardContent className="p-5">
          {tags.length === 0 ? (
            <div className="rounded-md border border-dashed border-line p-6 text-center text-xs text-ink-3">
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
                    className="flex items-center justify-between gap-3 rounded-md border border-line bg-surface-2/40 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => navigate(`/documents?tag=${encodeURIComponent(tag.id)}`)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left hover:opacity-85 cursor-pointer"
                    >
                      <TagBadge name={tag.name} color={tag.color} showIcon />
                      <span className="tnum text-xs text-ink-3 whitespace-nowrap">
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
                        <Pencil className="size-3.5 text-ink-3" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete tag ${tag.name}`}
                        className="text-ink-3 hover:text-danger hover:bg-danger-soft"
                        onClick={() => setDeleteTagTarget(tag)}
                      >
                        <Trash2 className="size-3.5" />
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
              <DialogTitle>Create custom category</DialogTitle>
              <DialogDescription>
                Add a category tailored to your degree, research, or student activities.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-3">
              {formError && <p className="text-xs text-danger">{formError}</p>}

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
                variant="secondary"
                onClick={() => setCreateOpen(false)}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating}>
                {isCreating ? 'Creating...' : 'Create category'}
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
              <DialogTitle>{editingTag ? 'Edit tag' : 'New tag'}</DialogTitle>
              <DialogDescription>
                Choose a clear label and dot colour to group related documents.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-3">
              {tagError && <p className="text-xs text-danger">{tagError}</p>}

              <div className="space-y-1.5">
                <Label htmlFor="tag-name-input">Tag name</Label>
                <Input
                  id="tag-name-input"
                  placeholder="e.g. Scholarships"
                  value={tagName}
                  onChange={(e) => setTagName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label>Colour</Label>
                <div className="flex flex-wrap gap-2">
                  {TAG_COLORS.map((option) => {
                    const selected = tagColor === option.value
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setTagColor(option.value)}
                        className={`inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer ${
                          selected
                            ? 'border-primary bg-primary-soft text-on-soft'
                            : 'border-line bg-surface text-ink-2 hover:bg-surface-2'
                        }`}
                      >
                        <span
                          className="size-2 rounded-full"
                          style={{ background: option.hex }}
                        />
                        {option.label}
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setTagDialogOpen(false)}
                disabled={isSavingTag}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isSavingTag}>
                {isSavingTag ? 'Saving...' : editingTag ? 'Save tag' : 'Create tag'}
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
        confirmLabel="Delete category"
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
        confirmLabel="Delete tag"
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
