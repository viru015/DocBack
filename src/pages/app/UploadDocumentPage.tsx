import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ArrowLeft, CheckCircle2, Info, UploadCloud } from 'lucide-react'
import { PageHeader } from '@/components/common/PageHeader'
import { UploadDropzone } from '@/components/common/UploadDropzone'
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
import { useAppState } from '@/context/AppStateContext'
import type { DocumentCategory, DocumentFileType } from '@/types'
import { DOCUMENT_CATEGORIES, MAX_UPLOAD_SIZE_MB } from '@/utils/constants'
import { validateUploadFile } from '@/utils/formatters'

const uploadSchema = z
  .object({
    title: z.string().min(2, 'Please provide a document title (at least 2 characters).'),
    category: z.enum([
      'Academic',
      'Identity',
      'Certificates',
      'Career',
      'Financial',
      'Others',
    ]),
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
  file: File
  fileType: DocumentFileType
  values: UploadFormValues
}

export function UploadDocumentPage() {
  const navigate = useNavigate()
  const { folders, addDocument } = useAppState()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [pendingJob, setPendingJob] = useState<PendingUploadJob | null>(null)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [uploadedDocId, setUploadedDocId] = useState<string | null>(null)

  const isUploading = pendingJob !== null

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
      category: 'Academic',
      folderId: folders[0]?.id ?? 'none',
      issueDate: '',
      expiryDate: '',
      description: '',
    },
  })

  useEffect(() => {
    if (!pendingJob) return

    const interval = window.setInterval(() => {
      setUploadProgress((prev) => {
        const next = Math.min(100, prev + 22)
        if (next >= 100) {
          window.clearInterval(interval)
          const previewUrl = URL.createObjectURL(pendingJob.file)
          const created = addDocument({
            title: pendingJob.values.title,
            fileName: pendingJob.file.name,
            fileType: pendingJob.fileType,
            fileSizeBytes: pendingJob.file.size,
            category: pendingJob.values.category as DocumentCategory,
            folderId:
              pendingJob.values.folderId === 'none' ? null : pendingJob.values.folderId,
            issueDate: pendingJob.values.issueDate || undefined,
            expiryDate: pendingJob.values.expiryDate || undefined,
            description: pendingJob.values.description || undefined,
            localPreviewUrl: previewUrl,
          })
          setPendingJob(null)
          setUploadedDocId(created.id)
          setSelectedFile(null)
          reset()
        }
        return next
      })
    }, 180)

    return () => window.clearInterval(interval)
  }, [pendingJob, addDocument, reset])

  const handleFileSelected = (file: File) => {
    setSelectedFile(file)
    setFileError(null)
    setUploadedDocId(null)
    const strippedTitle = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ')
    setValue('title', strippedTitle, { shouldValidate: true })
  }

  const handleCancelUpload = () => {
    setPendingJob(null)
    setUploadProgress(0)
  }

  const handleRemoveFile = () => {
    handleCancelUpload()
    setSelectedFile(null)
    setFileError(null)
  }

  const onSubmit = (values: UploadFormValues) => {
    if (!selectedFile) {
      setFileError('Please select a PDF, JPG, JPEG, or PNG file before uploading.')
      return
    }
    const validation = validateUploadFile(selectedFile)
    if (!validation.valid || !validation.fileType) {
      setFileError(validation.error || 'Unsupported file selected.')
      return
    }

    setUploadProgress(12)
    setPendingJob({
      file: selectedFile,
      fileType: validation.fileType,
      values,
    })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload Document"
        description={`Add PDF, JPG, JPEG, or PNG documents up to ${MAX_UPLOAD_SIZE_MB} MB.`}
        actions={
          <Button asChild variant="outline">
            <Link to="/documents">
              <ArrowLeft className="h-4 w-4" />
              Back to Library
            </Link>
          </Button>
        }
      />

      {/* Clear Phase 1 simulation notice */}
      <div className="flex items-start gap-2.5 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <span>
          <strong>Frontend Simulation Mode:</strong> Selected files stay locally in your
          browser memory for preview and testing. No files are transmitted to a remote server
          in Phase 1.
        </span>
      </div>

      {uploadedDocId && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 text-sm text-emerald-500">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Simulated upload complete</p>
              <p className="text-xs text-muted-foreground">
                Your document has been added to your local DocBack library.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => navigate(`/documents/${uploadedDocId}`)}
            >
              Open Preview
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link to="/documents">View Library</Link>
            </Button>
          </div>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Document File & Metadata</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
            <UploadDropzone
              selectedFile={selectedFile}
              error={fileError}
              disabled={isUploading}
              onFileSelected={handleFileSelected}
              onValidationError={(msg) => {
                setSelectedFile(null)
                setFileError(msg)
              }}
              onRemoveFile={handleRemoveFile}
            />

            {isUploading && (
              <div className="rounded-xl border border-border bg-muted/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between text-xs font-medium">
                  <span>Simulating upload for {selectedFile?.name}...</span>
                  <span>{uploadProgress}%</span>
                </div>
                <Progress value={uploadProgress} />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleCancelUpload}
                  >
                    Cancel Upload
                  </Button>
                </div>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="doc-title">Document title</Label>
                <Input
                  id="doc-title"
                  placeholder="e.g. Semester 2 Grade Report"
                  disabled={isUploading}
                  {...register('title')}
                />
                {errors.title && (
                  <p className="text-xs text-destructive">{errors.title.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label>Category</Label>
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
                        {DOCUMENT_CATEGORIES.map((cat) => (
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
                <Label>Folder</Label>
                <Controller
                  name="folderId"
                  control={control}
                  render={({ field }) => (
                    <Select
                      value={field.value}
                      onValueChange={field.onChange}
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
                <Label htmlFor="issue-date">Issue date (optional)</Label>
                <Input
                  id="issue-date"
                  type="date"
                  disabled={isUploading}
                  {...register('issueDate')}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="expiry-date">Expiry date (optional)</Label>
                <Input
                  id="expiry-date"
                  type="date"
                  disabled={isUploading}
                  {...register('expiryDate')}
                />
                {errors.expiryDate && (
                  <p className="text-xs text-destructive">{errors.expiryDate.message}</p>
                )}
              </div>

              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="doc-notes">Notes (optional)</Label>
                <Textarea
                  id="doc-notes"
                  placeholder="Add helpful context such as semester, course code, or renewal notes..."
                  disabled={isUploading}
                  {...register('description')}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                disabled={isUploading}
                onClick={() => {
                  handleRemoveFile()
                  reset()
                }}
              >
                Reset Form
              </Button>
              <Button type="submit" disabled={isUploading}>
                <UploadCloud className="h-4 w-4" />
                {isUploading ? 'Simulating Upload...' : 'Start Simulated Upload'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
