import { useRef, useState, type DragEvent } from 'react'
import { AlertCircle, AlertTriangle, FileImage, FileText, UploadCloud, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ACCEPTED_FILE_TYPES, MAX_UPLOAD_SIZE_MB } from '@/utils/constants'
import { formatBytes, validateUploadFile } from '@/utils/formatters'
import { cn } from '@/lib/utils'

export interface QueuedUploadItem {
  file: File
  resolvedName: string
  isDuplicate: boolean
}

interface UploadDropzoneProps {
  selectedFiles: QueuedUploadItem[]
  error: string | null
  disabled?: boolean
  onFilesSelected: (files: File[]) => void
  onValidationError: (message: string) => void
  onRemoveFile: (index: number) => void
}

export function UploadDropzone({
  selectedFiles,
  error,
  disabled = false,
  onFilesSelected,
  onValidationError,
  onRemoveFile,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleIncomingFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const validFiles: File[] = []
    const errors: string[] = []

    Array.from(fileList).forEach((file) => {
      const result = validateUploadFile(file)
      if (!result.valid) {
        errors.push(result.error || `Invalid file: ${file.name}`)
      } else {
        validFiles.push(file)
      }
    })

    if (errors.length > 0) {
      onValidationError(errors[0])
    }
    if (validFiles.length > 0) {
      onFilesSelected(validFiles)
    }
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (disabled) return
    handleIncomingFiles(event.dataTransfer.files)
  }

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        multiple
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          handleIncomingFiles(e.target.files)
          e.target.value = ''
        }}
      />

      <div
        onDragOver={(e) => {
          e.preventDefault()
          if (!disabled) setIsDragging(true)
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled) {
            e.preventDefault()
            inputRef.current?.click()
          }
        }}
        className={cn(
          'flex flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors cursor-pointer',
          isDragging
            ? 'border-primary bg-primary-soft/50'
            : 'border-line-strong bg-surface hover:border-primary/60 hover:bg-surface-2/50',
          disabled && 'pointer-events-none opacity-60',
        )}
      >
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <UploadCloud className="h-6 w-6" />
        </div>
        <p className="text-sm font-semibold text-foreground">
          Drag and drop one or more documents here, or{' '}
          <span className="text-primary underline underline-offset-2">browse files</span>
        </p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          Supported formats: {ACCEPTED_FILE_TYPES.join(', ')} · Maximum size: {MAX_UPLOAD_SIZE_MB} MB per file
        </p>
      </div>

      {selectedFiles.length > 0 && (
        <div className="space-y-2">
          {selectedFiles.map((item, idx) => {
            const isPdf = item.file.name.toLowerCase().endsWith('.pdf')
            return (
              <div
                key={`${item.file.name}-${item.file.size}-${idx}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-3.5"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    {isPdf ? <FileText className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-foreground">
                        {item.file.name}
                      </p>
                      {item.isDuplicate && (
                        <Badge variant="warning" className="text-[11px]">
                          <AlertTriangle className="h-3 w-3" />
                          Duplicate → saved as {item.resolvedName}
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(item.file.size)} · Ready for simulated upload
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled={disabled}
                  onClick={() => onRemoveFile(idx)}
                  aria-label={`Remove ${item.file.name}`}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  )
}
