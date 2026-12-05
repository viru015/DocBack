import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, Info, UploadCloud } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { TagSelector } from '@/components/common/TagSelector'
import { UploadDropzone, type QueuedUploadItem } from '@/components/common/UploadDropzone'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import { getUserFacingActionError } from '@/services/authRequestRunner'
import type { DocumentCategory, DocumentFileType } from '@/types'
import { DOCUMENT_CATEGORIES, MAX_UPLOAD_SIZE_MB } from '@/utils/constants'
import { resolveUniqueFileName, validateUploadFile } from '@/utils/formatters'

const uploadSchema = z
  .object({
    title: z.string().min(2, 'Please provide a document title (at least 2 characters).'),
    category: z.string().min(1, 'Please select a category.'),
    folderId: z.string(),
    issueDate: z.string().optional(),
    expiryDate: z.string().optional(),
    description: z.string().optional(),
  })
  .refine(
    (data) => {
      if (data.issueDate && data.expiryDate) {
        return new Date(data.expiryDate) >= new Date(data.issueDate)
      }
      return true
    },
    {
      message: 'Expiry date cannot be earlier than the issue date.',
      path: ['expiryDate'],
    },
  )

type UploadFormValues = z.infer<typeof uploadSchema>

interface PendingUploadJob {
  items: { file: File; fileType: DocumentFileType; resolvedName: string }[]
  values: UploadFormValues
  tagIds: string[]
}

export function UploadDocumentPage() {
  const navigate = useNavigate()
  const { dataMode, documents, folders, categories, tags, addDocument } = useAppState()
  const isApiMode = dataMode === 'api'

  const categoryNames = useMemo(
    () =>
      categories.length > 0
        ? categories.map((c) => c.name)
        : DOCUMENT_CATEGORIES,
    [categories],
  )

  const [rawFiles, setRawFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState<string | null>(null)
  const [pendingJob, setPendingJob] = useState<PendingUploadJob | null>(null)
  const [isApiUploading, setIsApiUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadedDocIds, setUploadedDocIds] = useState<string[]>([])
  const [selectedFolderId, setSelectedFolderId] = useState<string>(folders[0]?.id ?? 'none')
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([])

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((item) => item !== tagId) : [...prev, tagId],
    )
  }

  const isUploading = pendingJob !== null || isApiUploading

  const {
    register,
    control,
    handleSubmit,
    setValue,
    reset,
    formState: { errors },
  } = useForm<UploadFormValues>({
    resolver: zodResolver(uploadSchema),
    defaultValues: {
      title: '',
      category: categoryNames[0] ?? 'Academic',
      folderId: folders[0]?.id ?? 'none',
      issueDate: '',
      expiryDate: '',
      description: '',
    },
  })

  const queuedItems = useMemo<QueuedUploadItem[]>(() => {
    const targetFolder = selectedFolderId === 'none' ? null : selectedFolderId
    const existingNames = documents
      .filter((d) => d.folderId === targetFolder)
      .map((d) => d.fileName)

    const usedNames = [...existingNames]
    return rawFiles.map((file) => {
      const { fileName, isDuplicate } = resolveUniqueFileName(file.name, usedNames)
      usedNames.push(fileName)
      return { file, resolvedName: fileName, isDuplicate }
    })
  }, [rawFiles, documents, selectedFolderId])

  useEffect(() => {
    if (!pendingJob || isApiMode) return

    const interval = window.setInterval(() => {
      setUploadProgress((prev) => {
        const next = Math.min(100, prev + 25)
        if (next >= 100) {
          window.clearInterval(interval)
          const jobs = pendingJob
          setPendingJob(null)

          void (async () => {
            const createdIds: string[] = []
            const multi = jobs.items.length > 1
            for (const item of jobs.items) {
              const previewUrl = URL.createObjectURL(item.file)
              const strippedName = item.resolvedName
                .replace(/\.[^/.]+$/, '')
                .replace(/[_-]+/g, ' ')
              const created = await addDocument({
                title: multi ? strippedName : jobs.values.title,
                fileName: item.resolvedName,
                fileType: item.fileType,
                fileSizeBytes: item.file.size,
                category: jobs.values.category as DocumentCategory,
                folderId: jobs.values.folderId === 'none' ? null : jobs.values.folderId,
                issueDate: jobs.values.issueDate || undefined,
                expiryDate: jobs.values.expiryDate || undefined,
                description: jobs.values.description || undefined,
                tagIds: jobs.tagIds,
                localPreviewUrl: previewUrl,
              })
              createdIds.push(created.id)
            }
            setUploadedDocIds(createdIds)
            setRawFiles([])
            setSelectedTagIds([])
            reset()
            setSelectedFolderId(folders[0]?.id ?? 'none')
          })()
        }
        return next
      })
    }, 180)

    return () => window.clearInterval(interval)
  }, [pendingJob, isApiMode, addDocument, folders, reset])

  const handleFilesSelected = (files: File[]) => {
    setFileError(null)
    setUploadedDocIds([])
    setRawFiles((prev) => {
      const merged = [...prev, ...files]
      if (prev.length === 0 && merged.length >= 1) {
        const strippedTitle = merged[0].name
          .replace(/\.[^/.]+$/, '')
          .replace(/[_-]+/g, ' ')
        setValue('title', strippedTitle, { shouldValidate: true })
      }
      return merged
    })
  }

  const handleCancelUpload = () => {
    setPendingJob(null)
    setUploadProgress(0)
  }

  const handleRemoveFile = (index: number) => {
    handleCancelUpload()
    setRawFiles((prev) => prev.filter((_, i) => i !== index))
    setFileError(null)
  }

  const onSubmit = async (values: UploadFormValues) => {
    if (queuedItems.length === 0) {
      setFileError('Please select a PDF, JPG, JPEG, or PNG file before uploading.')
      return
    }

    const validated: { file: File; fileType: DocumentFileType; resolvedName: string }[] = []
    for (const item of queuedItems) {
      const validation = validateUploadFile(item.file)
      if (!validation.valid || !validation.fileType) {
        setFileError(validation.error || `Unsupported file selected: ${item.file.name}`)
        return
      }
      validated.push({
        file: item.file,
        fileType: validation.fileType,
        resolvedName: item.resolvedName,
      })
    }

    if (isApiMode) {
      setFileError(null)
      setIsApiUploading(true)
      setUploadProgress(0)
      try {
        const createdIds: string[] = []
        const multi = validated.length > 1
        for (let i = 0; i < validated.length; i++) {
          const item = validated[i]
          const strippedName = item.resolvedName
            .replace(/\.[^/.]+$/, '')
            .replace(/[_-]+/g, ' ')
          const renamedFile =
            item.resolvedName === item.file.name
              ? item.file
              : new File([item.file], item.resolvedName, { type: item.file.type })

          const created = await addDocument({
            title: multi ? strippedName : values.title,
            fileName: item.resolvedName,
            fileType: item.fileType,
            fileSizeBytes: item.file.size,
            category: values.category as DocumentCategory,
            folderId: values.folderId === 'none' ? null : values.folderId,
            issueDate: values.issueDate || undefined,
            expiryDate: values.expiryDate || undefined,
            description: values.description || undefined,
            tagIds: selectedTagIds,
            rawFile: renamedFile,
          })
          createdIds.push(created.id)
          setUploadProgress(Math.round(((i + 1) / validated.length) * 100))
        }
        setUploadedDocIds(createdIds)
        setRawFiles([])
        setSelectedTagIds([])
        reset()
        setSelectedFolderId(folders[0]?.id ?? 'none')
      } catch (err) {
        const message = getUserFacingActionError(
          err,
          'Upload failed against backend storage.',
        )
        if (message) {
          setFileError(message)
        }
      } finally {
        setIsApiUploading(false)
      }
      return
    }

    setUploadProgress(15)
    setPendingJob({
      items: validated,
      values,
      tagIds: selectedTagIds,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        back={{ to: '/documents', label: 'All documents' }}
        title="Upload documents"
        description={`Add PDF, JPG, JPEG, or PNG files up to ${MAX_UPLOAD_SIZE_MB} MB each.`}
      />

      {/* Mode notice */}
      <div className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-4 py-3 text-xs text-ink-2">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        {isApiMode ? (
          <span>
            <strong className="text-ink">Live Private Storage Upload:</strong> Files are
            validated by header magic bytes on the Spring Boot backend and stored in your
            authenticated private <code>documents</code> bucket.
          </span>
        ) : (
          <span>
            <strong className="text-ink">Preview Mode:</strong> Selected files stay locally in
            your browser memory for inspection. Duplicate filenames in the same folder are
            automatically numbered.
          </span>
        )}
      </div>

      {uploadedDocIds.length > 0 && (
        <div className="flex flex-col gap-3 rounded-md border border-success/25 bg-success-soft p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-success">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
            <div>
              <p className="font-semibold">
                {isApiMode ? 'Upload complete' : 'Simulated upload complete'} (
                {uploadedDocIds.length}{' '}
                {uploadedDocIds.length === 1 ? 'document' : 'documents'})
              </p>
              <p className="text-xs text-ink-2">
                {isApiMode
                  ? 'Your files have been stored securely in your DocBack account.'
                  : 'Your files have been added to your local DocBack library.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => navigate(`/documents/${uploadedDocIds[0]}`)}
            >
              Open preview
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link to="/documents">View library</Link>
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardHeader className="border-b border-line pb-4">
          <CardTitle>Document file & metadata</CardTitle>
        </CardHeader>
        <CardContent className="pt-5">
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
            <UploadDropzone
              selectedFiles={queuedItems}
              error={fileError}
              disabled={isUploading}
              onFilesSelected={handleFilesSelected}
              onValidationError={(msg) => setFileError(msg)}
              onRemoveFile={handleRemoveFile}
            />

            {isUploading && (
              <div
                role="status"
                aria-live="polite"
                className="space-y-2.5 rounded-md border border-line bg-surface-2/60 p-4"
              >
                <div className="flex items-center justify-between text-xs font-medium text-ink">
                  <span>
                    {isApiMode ? 'Uploading to private vault' : 'Simulating upload'} (
                    {pendingJob?.items.length ?? queuedItems.length}{' '}
                    {(pendingJob?.items.length ?? queuedItems.length) === 1 ? 'file' : 'files'}
                    )...
                  </span>
                  <span className="tnum">
                    {isApiMode && (queuedItems.length <= 1 || uploadProgress === 0)
                      ? 'In progress'
                      : `${uploadProgress}%`}
                  </span>
                </div>
                <Progress
                  value={isApiMode && queuedItems.length <= 1 ? 100 : uploadProgress}
                  className={isApiMode && uploadProgress === 0 ? 'animate-pulse' : undefined}
                />
                {!isApiMode && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleCancelUpload}
                    >
                      Cancel upload
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="doc-title" className="text-[13px] font-medium text-ink-2">
                  {queuedItems.length > 1
                    ? 'Primary document title (individual filenames used for batch)'
                    : 'Document title'}
                </Label>
                <Input
                  id="doc-title"
                  placeholder="e.g. Semester 2 Grade Report"
                  disabled={isUploading}
                  {...register('title')}
                />
                {errors.title && (
                  <p className="text-xs text-danger">{errors.title.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-ink-2">Category</Label>
                <Controller
                  name="category"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
                      disabled={isUploading}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categoryNames.map((cat) => (
                          <SelectItem key={cat} value={cat}>
                            {cat}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-[13px] font-medium text-ink-2">Folder</Label>
                <Controller
                  name="folderId"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={(val) => {
                        field.onChange(val)
                        setSelectedFolderId(val)
                      }}
                      disabled={isUploading}
                    >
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
                  )}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issue-date" className="text-[13px] font-medium text-ink-2">
                  Issue date (optional)
                </Label>
                <Input
                  id="issue-date"
                  type="date"
                  disabled={isUploading}
                  {...register('issueDate')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="expiry-date" className="text-[13px] font-medium text-ink-2">
                  Expiry date (optional)
                </Label>
                <Input
                  id="expiry-date"
                  type="date"
                  disabled={isUploading}
                  {...register('expiryDate')}
                />
                {errors.expiryDate && (
                  <p className="text-xs text-danger">{errors.expiryDate.message}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="doc-notes" className="text-[13px] font-medium text-ink-2">
                  Notes (optional)
                </Label>
                <Textarea
                  id="doc-notes"
                  placeholder="Add helpful context such as semester, course code, or renewal notes..."
                  disabled={isUploading}
                  {...register('description')}
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-[13px] font-medium text-ink-2">Tags (optional)</Label>
                <TagSelector
                  tags={tags}
                  selectedTagIds={selectedTagIds}
                  onToggle={toggleTag}
                  disabled={isUploading}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={isUploading}
                onClick={() => {
                  handleCancelUpload()
                  setRawFiles([])
                  setFileError(null)
                  reset()
                  setSelectedFolderId(folders[0]?.id ?? 'none')
                }}
              >
                Reset form
              </Button>
              <Button type="submit" disabled={isUploading}>
                <UploadCloud className="size-4" />
                {isUploading
                  ? isApiMode
                    ? 'Uploading...'
                    : 'Simulating upload...'
                  : isApiMode
                    ? 'Upload document'
                    : 'Start simulated upload'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
