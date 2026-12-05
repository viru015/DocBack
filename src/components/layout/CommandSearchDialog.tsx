import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Search, SearchX } from 'lucide-react'
import { CategoryDot } from '@/components/common/CategoryBadge'
import { DocThumb } from '@/components/common/DocThumb'
import { EmptyState } from '@/components/common/EmptyState'
import { useAppState } from '@/hooks/useAppState'
import { cn } from '@/lib/utils'
import { formatBytes } from '@/utils/formatters'
import { THUMB_SIZES } from '@/utils/visualTokens'

interface CommandSearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

function Kbd({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line bg-surface-2 px-1 font-sans text-[11px] font-medium text-ink-3">
      {children}
    </kbd>
  )
}

export function CommandSearchDialog({ open, onOpenChange }: CommandSearchDialogProps) {
  const navigate = useNavigate()
  const { documents } = useAppState()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setQuery('')
      setActive(0)
    }
    onOpenChange(nextOpen)
  }

  const results = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      return [...documents]
        .sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime())
        .slice(0, 7)
    }
    return documents
      .filter((d) => {
        const tagNames = (d.tags ?? []).map((t) => t.name.toLowerCase())
        return (
          d.title.toLowerCase().includes(q) ||
          d.fileName.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q) ||
          tagNames.some((t) => t.includes(q))
        )
      })
      .slice(0, 8)
  }, [documents, query])

  const openDoc = (id: string) => {
    onOpenChange(false)
    navigate(`/documents/${id}`)
  }

  return (
    <DialogPrimitive.Root open={open} onOpenChange={handleOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="anim-fade-in fixed inset-0 z-[60] bg-ink/40 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="anim-scale-in fixed left-1/2 top-[14vh] z-[60] w-[calc(100vw-32px)] max-w-[560px] -translate-x-1/2 overflow-hidden rounded-lg border border-line bg-surface shadow-modal focus:outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Search documents</DialogPrimitive.Title>
          <div className="flex items-center gap-2 border-b border-line px-3">
            <Search className="size-4 shrink-0 text-ink-4" />
            <input
              autoFocus
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setActive((a) => Math.min(a + 1, Math.max(results.length - 1, 0)))
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setActive((a) => Math.max(a - 1, 0))
                } else if (e.key === 'Enter' && results[active]) {
                  e.preventDefault()
                  openDoc(results[active].id)
                }
              }}
              placeholder="Search documents by title, filename, category, or tag"
              className="h-12 flex-1 bg-transparent text-sm text-ink placeholder:text-ink-4 focus:outline-none"
            />
            <Kbd>Esc</Kbd>
          </div>

          <div className="max-h-[52vh] overflow-y-auto p-1.5">
            {results.length === 0 ? (
              <EmptyState
                icon={SearchX}
                title="No matches"
                description={
                  query
                    ? `Nothing found for “${query}”. Try a document title, tag, or category.`
                    : 'Upload your first document to search it here.'
                }
                className="border-0 shadow-none"
              />
            ) : (
              results.map((d, i) => (
                <button
                  key={d.id}
                  type="button"
                  onMouseEnter={() => setActive(i)}
                  onClick={() => openDoc(d.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer',
                    i === active && 'bg-surface-2',
                  )}
                >
                  <DocThumb doc={d} size="sm" className={THUMB_SIZES.sm} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink">
                      {d.title}
                    </span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-3">
                      <CategoryDot category={d.category} className="size-1.5" />
                      {d.category} · <span className="tnum">{formatBytes(d.fileSizeBytes)}</span>
                    </span>
                  </span>
                  {i === active && <Kbd>↵</Kbd>}
                </button>
              ))
            )}
          </div>

          <div className="flex items-center gap-3 border-t border-line px-3 py-2 text-xs text-ink-4">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> navigate
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd> open
            </span>
            {query === '' && <span className="ml-auto">Recent documents</span>}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
