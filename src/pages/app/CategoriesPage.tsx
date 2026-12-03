import { Link, useNavigate } from 'react-router-dom'
import {
  Award,
  Briefcase,
  FolderOpen,
  GraduationCap,
  IdCard,
  Receipt,
  Tags,
  Upload,
} from 'lucide-react'
import { CategoryBadge } from '@/components/common/CategoryBadge'
import { PageHeader } from '@/components/common/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useAppState } from '@/context/AppStateContext'
import type { DocumentCategory } from '@/types'
import { CATEGORY_DESCRIPTIONS, DOCUMENT_CATEGORIES } from '@/utils/constants'
import { formatBytes } from '@/utils/formatters'

const CATEGORY_ICONS: Record<DocumentCategory, typeof GraduationCap> = {
  Academic: GraduationCap,
  Identity: IdCard,
  Certificates: Award,
  Career: Briefcase,
  Financial: Receipt,
  Others: FolderOpen,
}

export function CategoriesPage() {
  const navigate = useNavigate()
  const { documents } = useAppState()

  return (
    <div className="space-y-6">
      <PageHeader
        title="Categories"
        description="Browse your documents grouped by standardized student document categories."
        actions={
          <Button asChild>
            <Link to="/upload">
              <Upload className="h-4 w-4" />
              Upload Document
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {DOCUMENT_CATEGORIES.map((category) => {
          const Icon = CATEGORY_ICONS[category] || Tags
          const docs = documents.filter((d) => d.category === category)
          const totalBytes = docs.reduce((sum, d) => sum + d.fileSizeBytes, 0)

          return (
            <Card
              key={category}
              onClick={() => navigate(`/documents?category=${encodeURIComponent(category)}`)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate(`/documents?category=${encodeURIComponent(category)}`)
                }
              }}
              className="group cursor-pointer transition-all hover:border-primary/50 hover:shadow-md"
            >
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CategoryBadge category={category} />
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-semibold text-foreground group-hover:text-primary transition-colors">
                    {category}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {CATEGORY_DESCRIPTIONS[category]}
                  </p>
                </div>

                <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {docs.length} {docs.length === 1 ? 'document' : 'documents'}
                  </span>
                  <span>{formatBytes(totalBytes)}</span>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
