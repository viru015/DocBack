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
              'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors cursor-pointer',
              active
                ? 'border-primary bg-primary-soft text-on-soft'
                : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
            )}
          >
            <span>{item}</span>
            {typeof count === 'number' && (
              <span
                className={cn(
                  'tnum rounded-full px-1.5 py-0.2 text-[11px]',
                  active ? 'bg-primary/15 text-on-soft' : 'bg-surface-2 text-ink-3',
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
