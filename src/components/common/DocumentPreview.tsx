import { useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  FileImage,
  FileText,
  Maximize2,
  Minimize2,
  ShieldCheck,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { DocumentItem } from '@/types'
import { formatDate } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface DocumentPreviewProps {
  document: DocumentItem
  previewUrl?: string | null
  isLoadingPreview?: boolean
}

export function DocumentPreview({
  document,
  previewUrl,
  isLoadingPreview = false,
}: DocumentPreviewProps) {
  const [zoom, setZoom] = useState(100)
  const [page, setPage] = useState(1)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const isPdf = document.fileType === 'PDF'
  const totalPages = isPdf ? document.pages ?? 1 : 1
  const summary = document.mockPreviewSummary
  const resolvedPreviewUrl = previewUrl || document.localPreviewUrl || null

  const zoomIn = () => setZoom((prev) => Math.min(160, prev + 15))
  const zoomOut = () => setZoom((prev) => Math.max(70, prev - 15))

  return (
    <div
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border border-border bg-card',
        isFullscreen && 'fixed inset-3 z-50 shadow-2xl',
      )}
    >
      {/* Viewer toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Badge variant="secondary">{document.fileType}</Badge>
          {isPdf && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="min-w-[4.5rem] text-center font-medium text-foreground">
                Page {page} / {totalPages}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={zoomOut}
            disabled={zoom <= 70}
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="w-12 text-center text-xs font-medium text-foreground">
            {zoom}%
          </span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={zoomIn}
            disabled={zoom >= 160}
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => setIsFullscreen((prev) => !prev)}
            aria-label={isFullscreen ? 'Exit full screen' : 'Full screen preview'}
            title={isFullscreen ? 'Exit full screen' : 'Full screen preview'}
          >
            {isFullscreen ? (
              <Minimize2 className="h-4 w-4" />
            ) : (
              <Maximize2 className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Viewer canvas */}
      <div className="flex-1 overflow-auto bg-background/80 p-4 sm:p-6 min-h-[380px] lg:min-h-[540px] flex items-center justify-center">
        <div
          style={{ transform: `scale(${zoom / 100})`, transformOrigin: 'center center' }}
          className="transition-transform duration-150 w-full max-w-[580px]"
        >
          {isLoadingPreview ? (
            <div className="flex h-[420px] items-center justify-center rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground shadow-md">
              Loading secure file preview...
            </div>
          ) : resolvedPreviewUrl && !isPdf ? (
            <div className="overflow-hidden rounded-xl border border-border bg-card shadow-md">
              <img
                src={resolvedPreviewUrl}
                alt={document.title}
                className="mx-auto max-h-[460px] w-auto object-contain"
              />
            </div>
          ) : resolvedPreviewUrl && isPdf ? (
            <iframe
              src={resolvedPreviewUrl}
              title={document.title}
              className="h-[480px] w-full rounded-xl border border-border bg-white shadow-md"
            />
          ) : (
            /* Neutral, safe sample document sheet */
            <div className="rounded-xl border border-border bg-card p-6 sm:p-8 shadow-md space-y-6">
              <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                    {isPdf ? (
                      <FileText className="h-5 w-5" />
                    ) : (
                      <FileImage className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                      {summary?.issuer || 'DocBack Neutral Sample Preview'}
                    </p>
                    <h3 className="text-base font-semibold text-foreground">
                      {document.title}
                    </h3>
                  </div>
                </div>
                <Badge variant="accent" className="shrink-0">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Sample
                </Badge>
              </div>

              {!isPdf ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/35 p-6 text-center space-y-3">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent">
                    <FileImage className="h-7 w-7" />
                  </div>
                  <div>
                    <p className="text-sm font-medium text-foreground">
                      {document.fileName}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      Neutral image placeholder ({document.fileType}) · Reference:{' '}
                      {summary?.referenceCode || 'DEMO-IMG'}
                    </p>
                  </div>
                </div>
              ) : null}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(summary?.highlights || [
                  { label: 'File Name', value: document.fileName },
                  { label: 'Category', value: document.category },
                  { label: 'Uploaded', value: formatDate(document.uploadDate) },
                  { label: 'Status', value: 'Preview Placeholder' },
                ]).map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-border bg-muted/30 px-3.5 py-2.5"
                  >
                    <p className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-sm font-medium text-foreground">
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="rounded-lg border border-border/70 bg-muted/20 p-3.5 text-xs text-muted-foreground flex items-center justify-between gap-2">
                <span>
                  {summary?.notes ||
                    'Safe placeholder preview. Connect backend storage in Phase 2 to render live remote PDFs.'}
                </span>
                {isPdf && (
                  <span className="shrink-0 font-medium text-foreground">
                    Page {page} of {totalPages}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
