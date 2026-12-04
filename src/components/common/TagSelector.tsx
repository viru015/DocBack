import { Link } from 'react-router-dom'
import { Check, Tag } from 'lucide-react'
import { TagBadge } from '@/components/common/TagBadge'
import type { TagItem } from '@/types'

interface TagSelectorProps {
  tags: TagItem[]
  selectedTagIds: string[]
  onToggle: (tagId: string) => void
  disabled?: boolean
}

export function TagSelector({ tags, selectedTagIds, onToggle, disabled }: TagSelectorProps) {
  if (tags.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No tags yet.{' '}
        <Link to="/categories" className="text-primary hover:underline">
          Create tags in Categories
        </Link>
        .
      </p>
    )
  }

  return (
    <div className="flex flex-wrap gap-2">
      {tags.map((tag) => {
        const selected = selectedTagIds.includes(tag.id)
        return (
          <button
            key={tag.id}
            type="button"
            disabled={disabled}
            onClick={() => onToggle(tag.id)}
            aria-pressed={selected}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors cursor-pointer ${
              selected
                ? 'border-primary bg-primary/15 text-foreground font-medium'
                : 'border-border bg-background/60 text-muted-foreground hover:border-primary/40 hover:text-foreground'
            } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
          >
            {selected ? <Check className="h-3 w-3 text-primary" /> : <Tag className="h-3 w-3" />}
            <TagBadge name={tag.name} color={tag.color} className="border-0 bg-transparent px-0" />
          </button>
        )
      })}
    </div>
  )
}
