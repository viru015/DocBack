import { Badge } from '@/components/ui/badge'
import type { DocumentCategory } from '@/types'
import { cn } from '@/lib/utils'

const CATEGORY_STYLES: Record<string, string> = {
  Academic: 'border-primary/25 bg-primary/15 text-primary',
  Identity: 'border-indigo-500/25 bg-indigo-500/15 text-indigo-400',
  Certificates: 'border-accent/25 bg-accent/15 text-accent',
  Career: 'border-sky-500/25 bg-sky-500/15 text-sky-400',
  Financial: 'border-amber-500/25 bg-amber-500/15 text-amber-500',
  Others: 'border-border bg-secondary text-muted-foreground',
}

const DEFAULT_CUSTOM_CATEGORY_STYLE =
  'border-violet-500/25 bg-violet-500/15 text-violet-400'

interface CategoryBadgeProps {
  category: DocumentCategory
  className?: string
}

export function CategoryBadge({ category, className }: CategoryBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'font-medium',
        CATEGORY_STYLES[category] ?? DEFAULT_CUSTOM_CATEGORY_STYLE,
        className,
      )}
    >
      {category}
    </Badge>
  )
}
