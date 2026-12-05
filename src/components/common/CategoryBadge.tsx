import {
  Archive,
  Award,
  Briefcase,
  Fingerprint,
  GraduationCap,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { DocumentCategory } from '@/types'
import { getCategoryHex } from '@/utils/visualTokens'

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  Academic: GraduationCap,
  Identity: Fingerprint,
  Financial: Wallet,
  Career: Briefcase,
  Certificates: Award,
  Others: Archive,
}

export function CategoryIcon({
  name,
  className,
  strokeWidth = 1.75,
}: {
  name: string
  className?: string
  strokeWidth?: number
}) {
  const Icon = CATEGORY_ICONS[name] ?? Archive
  return <Icon className={className} strokeWidth={strokeWidth} />
}

export function CategoryDot({
  category,
  className,
}: {
  category: string
  className?: string
}) {
  return (
    <span
      className={cn('inline-block size-2 shrink-0 rounded-full', className)}
      style={{ background: getCategoryHex(category) }}
    />
  )
}

export function CategoryIconWell({
  category,
  size = 'md',
  className,
}: {
  category: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}) {
  const hex = getCategoryHex(category)
  const dims =
    size === 'sm'
      ? 'size-6 rounded-xs'
      : size === 'lg'
        ? 'size-11 rounded-md'
        : 'size-9 rounded-md'
  const icon = size === 'lg' ? 'size-5' : size === 'sm' ? 'size-3.5' : 'size-4'
  return (
    <span
      className={cn('inline-flex shrink-0 items-center justify-center', dims, className)}
      style={{
        background: `color-mix(in srgb, ${hex} 14%, transparent)`,
        color: hex,
      }}
    >
      <CategoryIcon name={category} className={icon} />
    </span>
  )
}

interface CategoryBadgeProps {
  category: DocumentCategory
  className?: string
}

export function CategoryBadge({ category, className }: CategoryBadgeProps) {
  return (
    <Badge variant="secondary" className={cn('gap-1.5 font-medium', className)}>
      <CategoryDot category={category} />
      {category}
    </Badge>
  )
}
