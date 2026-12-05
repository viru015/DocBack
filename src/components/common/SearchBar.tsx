import { Search, X } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface SearchBarProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  className?: string
  ariaLabel?: string
}

export function SearchBar({
  value,
  onChange,
  placeholder = 'Search documents, folders, or categories...',
  className,
  ariaLabel = 'Search',
}: SearchBarProps) {
  return (
    <div className={cn('relative flex items-center', className)}>
      <Search className="pointer-events-none absolute left-3 size-4 text-ink-4" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className="h-9 pl-9 pr-8"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear search"
          className="absolute right-2 flex size-6 items-center justify-center rounded-sm text-ink-4 hover:bg-surface-2 hover:text-ink cursor-pointer"
        >
          <X className="size-3.5" />
        </button>
      )}
    </div>
  )
}
