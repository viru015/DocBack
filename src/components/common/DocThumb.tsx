import { Image as ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DocumentFileType, DocumentItem } from '@/types'
import { THUMB_SIZES } from '@/utils/visualTokens'

const WIDTHS = [94, 100, 88, 96, 72, 90, 100, 80, 92, 60, 96, 84]

const TYPE_COLOR: Record<string, string> = {
  PDF: '#b3261e',
  JPG: '#178379',
  JPEG: '#178379',
  PNG: '#2f6fdb',
}

function getTypeColor(fileType: DocumentFileType): string {
  return TYPE_COLOR[fileType] ?? '#0f5e57'
}

export function KindPill({
  fileType,
  className,
}: {
  fileType: DocumentFileType
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center rounded-xs px-1.5 text-[11px] font-bold tracking-wide text-white',
        className,
      )}
      style={{ background: getTypeColor(fileType) }}
    >
      {fileType}
    </span>
  )
}

export function DocThumb({
  doc,
  size = 'md',
  stacked,
  className,
}: {
  doc: Pick<DocumentItem, 'id' | 'fileType' | 'pages' | 'localPreviewUrl' | 'title'>
  size?: 'sm' | 'md' | 'lg'
  stacked?: boolean
  className?: string
}) {
  const isImage = doc.fileType !== 'PDF'
  const colour = getTypeColor(doc.fileType)
  const lines = size === 'sm' ? 5 : size === 'md' ? 8 : 11
  const lineH = size === 'sm' ? 2 : size === 'md' ? 3 : 4
  const pad = size === 'sm' ? 4 : size === 'md' ? 7 : 13
  const seed = doc.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0)
  const shouldStack = stacked ?? (typeof doc.pages === 'number' && doc.pages > 1)

  const page = (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[3px] border border-line bg-paper shadow-[0_1px_3px_var(--sh-a)]">
      {isImage && doc.localPreviewUrl ? (
        <img
          src={doc.localPreviewUrl}
          alt={doc.title}
          className="h-full w-full object-cover"
        />
      ) : isImage ? (
        <div
          className="flex flex-1 items-center justify-center"
          style={{
            background: `linear-gradient(135deg, color-mix(in srgb, ${colour} 18%, transparent), color-mix(in srgb, ${colour} 5%, transparent))`,
          }}
        >
          <ImageIcon
            className={size === 'sm' ? 'size-3 text-ink-3' : 'size-5 text-ink-3'}
            strokeWidth={1.5}
          />
        </div>
      ) : (
        <div
          className="flex flex-1 flex-col"
          style={{ padding: pad, gap: lineH + (size === 'lg' ? 2 : 1) }}
        >
          <div
            className="flex items-center justify-between"
            style={{ marginBottom: size === 'lg' ? 7 : 3 }}
          >
            <span
              className="block rounded-[1px] bg-ink/65"
              style={{ height: lineH + 1, width: '40%' }}
            />
            <span
              className="block rounded-[1px]"
              style={{
                height: lineH + 1,
                width: '18%',
                background: `color-mix(in srgb, ${colour} 65%, transparent)`,
              }}
            />
          </div>
          {Array.from({ length: lines }).map((_, i) => (
            <span
              key={i}
              className="block rounded-[1px] bg-ink/10"
              style={{
                height: lineH,
                width: `${WIDTHS[(i + seed) % WIDTHS.length]}%`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )

  if (!shouldStack) {
    return <div className={cn('shrink-0', className ?? THUMB_SIZES[size])}>{page}</div>
  }

  return (
    <div className={cn('relative shrink-0', className ?? THUMB_SIZES[size])}>
      <div className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-[3px] border border-line bg-paper opacity-70" />
      <div className="absolute inset-0 translate-x-[3px] translate-y-[3px] rounded-[3px] border border-line bg-paper" />
      <div className="relative h-full w-full">{page}</div>
    </div>
  )
}
