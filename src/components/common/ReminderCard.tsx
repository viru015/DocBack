import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarClock,
  Check,
  FileText,
  Pencil,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import type { DocumentItem, ReminderItem } from '@/types'
import { dueInfo, formatDateTime, getReminderStatus } from '@/utils/formatters'
import { cn } from '@/lib/utils'

interface ReminderCardProps {
  reminder: ReminderItem
  linkedDocument?: DocumentItem
  onToggleComplete: (id: string) => void
  onEdit?: (reminder: ReminderItem) => void
  onDelete: (id: string) => void
}

export function ReminderCard({
  reminder,
  linkedDocument,
  onToggleComplete,
  onEdit,
  onDelete,
}: ReminderCardProps) {
  const status = getReminderStatus(reminder)
  const due = dueInfo(reminder.dueAt)
  const badgeVariant = reminder.completed
    ? 'success'
    : due.tone === 'danger'
      ? 'destructive'
      : due.tone === 'warning'
        ? 'warning'
        : due.tone === 'primary'
          ? 'default'
          : 'secondary'

  return (
    <Card
      className={cn(
        'flex items-start justify-between gap-3 p-4 transition-colors',
        status === 'overdue' && 'border-danger/35',
        status === 'completed' && 'opacity-70',
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onToggleComplete(reminder.id)}
          aria-label={
            reminder.completed ? 'Mark reminder as incomplete' : 'Mark reminder as completed'
          }
          className={cn(
            'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors cursor-pointer',
            reminder.completed
              ? 'border-primary bg-primary text-primary-fg'
              : 'border-line-strong hover:border-primary',
          )}
        >
          {reminder.completed && <Check className="size-3" strokeWidth={2.5} />}
        </button>

        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3
              className={cn(
                'text-[13.5px] font-medium text-ink',
                reminder.completed && 'line-through text-ink-3',
              )}
            >
              {reminder.title}
            </h3>
            <Badge variant="secondary" className="text-[11px]">
              {reminder.type}
            </Badge>
            <Badge variant={badgeVariant} className="text-[11px]">
              {status === 'overdue' && <AlertTriangle className="size-3" />}
              {reminder.completed ? 'Completed' : due.label}
            </Badge>
          </div>

          {reminder.notes && (
            <p className="text-xs text-ink-3">{reminder.notes}</p>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-0.5 text-xs text-ink-3">
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="size-3.5" />
              {formatDateTime(reminder.dueAt)}
            </span>
            {linkedDocument && (
              <Link
                to={`/documents/${linkedDocument.id}`}
                className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
              >
                <FileText className="size-3.5" />
                {linkedDocument.title}
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {onEdit && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onEdit(reminder)}
            aria-label={`Edit reminder ${reminder.title}`}
          >
            <Pencil className="size-4 text-ink-3" />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onDelete(reminder.id)}
          aria-label={`Delete reminder ${reminder.title}`}
          className="text-ink-3 hover:text-danger hover:bg-danger-soft"
        >
          <Trash2 className="size-4" />
        </Button>
      </div>
    </Card>
  )
}
