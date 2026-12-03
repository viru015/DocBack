import { useRef, useState, type DragEvent } from 'react'
import { AlertCircle, FileImage, FileText, UploadCloud, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ACCEPTED_FILE_TYPES, MAX_UPLOAD_SIZE_MB } from '@/utils/constants'
import { formatBytes, validateUploadFile } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface UploadDropzoneProps {
  selectedFile: File | null
  error: string | null
  disabled?: boolean
  onFileSelected: (file: File) => void
  onValidationError: (message: string) => void
  onRemoveFile: () => void
}

export function UploadDropzone({
  selectedFile,
  error,
  disabled = false,
  onFileSelected,
  onValidationError,
  onRemoveFile,
}: UploadDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const handleIncomingFile = (file?: File) => {
    if (!file) return
    const result = validateUploadFile(file)
    if (!result.valid) {
      onValidationError(result.error || 'Invalid file selected.')
      return
    }
    onFileSelected(file)
  }

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setIsDragging(false)
    if (disabled) return
    const dropped = event.dataTransfer.files?.[0]
    handleIncomingFile(dropped)
  }

  const isPdf = selectedFile?.name.toLowerCase().endsWith('.pdf')

  return (
    <div className="space-y-3">
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          handleIncomingFile(e.target.files?.[0])
          e.target.value = ''
        }}
      />

      {!selectedFile ? (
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
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors cursor-pointer',
            isDragging
              ? 'border-primary bg-primary/10'
              : 'border-border bg-muted/30 hover:border-primary/60 hover:bg-muted/50',
            disabled && 'pointer-events-none opacity-60',
          )}
        >
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <UploadCloud className="h-6 w-6" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            Drag and drop your document here, or{' '}
            <span className="text-primary underline underline-offset-2">browse files</span>
          </p>
          <p className="mt-1.5 text-xs text-muted-foreground">
            Supported formats: {ACCEPTED_FILE_TYPES.join(', ')} · Maximum size: {MAX_UPLOAD_SIZE_MB} MB
          </p>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-muted/40 p-4">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              {isPdf ? <FileText className="h-5 w-5" /> : <FileImage className="h-5 w-5" />}
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-foreground">{selectedFile.name}</p>
              <p className="text-xs text-muted-foreground">
                {formatBytes(selectedFile.size)} · Ready for simulated upload
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            onClick={onRemoveFile}
            aria-label="Remove selected file"
          >
            <X className="h-4 w-4" />
          </Button>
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
