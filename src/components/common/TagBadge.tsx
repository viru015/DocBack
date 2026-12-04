import { Tag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { TagColor } from '@/types'

const TAG_COLOR_CLASSES: Record<TagColor, string> = {
  blue: 'border-blue-500/35 bg-blue-500/12 text-blue-500',
  teal: 'border-teal-500/35 bg-teal-500/12 text-teal-500',
  indigo: 'border-indigo-500/35 bg-indigo-500/12 text-indigo-500',
  amber: 'border-amber-500/35 bg-amber-500/12 text-amber-500',
  slate: 'border-slate-500/35 bg-slate-500/12 text-slate-400',
}

interface TagBadgeProps {
  name: string
  color?: TagColor
  className?: string
  showIcon?: boolean
}

export function TagBadge({ name, color = 'slate', className, showIcon = false }: TagBadgeProps) {
  return (
    <Badge
      variant="outline"
      className={cn(
        'text-[11px] font-medium gap-1',
        TAG_COLOR_CLASSES[color] ?? TAG_COLOR_CLASSES.slate,
        className,
      )}
    >
      {showIcon && <Tag className="h-2.5 w-2.5 shrink-0" />}
      <span className="truncate max-w-[120px]">{name}</span>
    </Badge>
  )
}
