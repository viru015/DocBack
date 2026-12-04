import { DOCUMENT_CATEGORIES } from '@/utils/constants'
import type { DocumentCategory } from '@/types'
import { cn } from '@/lib/utils'

interface CategoryFilterProps {
  selected: DocumentCategory | 'All'
  onSelect: (category: DocumentCategory | 'All') => void
  counts?: Partial<Record<DocumentCategory | 'All', number>>
  categories?: DocumentCategory[]
}

export function CategoryFilter({
  selected,
  onSelect,
  counts,
  categories,
}: CategoryFilterProps) {
  const items: Array<DocumentCategory | 'All'> = [
    'All',
    ...(categories && categories.length > 0 ? categories : DOCUMENT_CATEGORIES),
  ]

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by category">
      {items.map((item) => {
        const active = selected === item
        const count = counts?.[item]
        return (
          <button
            key={item}
            type="button"
            onClick={() => onSelect(item)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
              active
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-border bg-card text-muted-foreground hover:bg-secondary hover:text-foreground',
            )}
          >
            <span>{item}</span>
            {typeof count === 'number' && (
              <span
                className={cn(
                  'rounded px-1.5 py-0.2 text-[11px]',
                  active ? 'bg-white/20 text-white' : 'bg-secondary text-muted-foreground',
                )}
              >
                {count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}
