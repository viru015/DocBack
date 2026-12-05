import { cn } from '@/lib/utils'
import type { TagColor } from '@/types'

const TAG_DOT_HEX: Record<TagColor, string> = {
  blue: '#2f6fdb',
  teal: '#178379',
  indigo: '#5552c7',
  amber: '#c77c16',
  slate: '#64748b',
}

interface TagBadgeProps {
  name: string
  color?: TagColor
  className?: string
  showIcon?: boolean
}

export function TagBadge({
  name,
  color = 'slate',
  className,
  showIcon = false,
}: TagBadgeProps) {
  const hex = TAG_DOT_HEX[color] ?? TAG_DOT_HEX.slate
  return (
    <span
      className={cn(
        'inline-flex h-[22px] items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2.5 text-[11.5px] font-medium text-ink-2',
        className,
      )}
    >
      <span
        className={cn('rounded-full shrink-0', showIcon ? 'size-1.5' : 'size-1.5')}
        style={{ background: hex }}
      />
      <span className="truncate max-w-[120px]">{name}</span>
    </span>
  )
}
