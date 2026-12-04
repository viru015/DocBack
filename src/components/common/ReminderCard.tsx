import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Circle,
  FileText,
  Pencil,
  Trash2,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import type { DocumentItem, ReminderItem } from '@/types'
import { formatDateTime, getRelativeDueLabel, getReminderStatus } from '@/utils/formatters'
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
  const relativeLabel = getRelativeDueLabel(reminder.dueAt, reminder.completed)

  return (
    <Card
      className={cn(
        'transition-colors',
        status === 'overdue' && 'border-red-500/40',
        status === 'completed' && 'opacity-75',
      )}
    >
      <CardContent className="flex items-start justify-between gap-4 p-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onToggleComplete(reminder.id)}
            aria-label={
              reminder.completed ? 'Mark reminder as incomplete' : 'Mark reminder as completed'
            }
            className="mt-0.5 rounded-full text-muted-foreground hover:text-primary transition-colors cursor-pointer shrink-0"
          >
            {reminder.completed ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
            ) : (
              <Circle className="h-5 w-5" />
            )}
          </button>

          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className={cn(
                  'text-sm font-semibold text-foreground',
                  reminder.completed && 'line-through text-muted-foreground',
                )}
              >
                {reminder.title}
              </h3>
              <Badge variant="secondary" className="text-[11px]">
                {reminder.type}
              </Badge>
              {status === 'overdue' && (
                <Badge variant="destructive" className="text-[11px]">
                  <AlertTriangle className="h-3 w-3" />
                  Overdue
                </Badge>
              )}
              {status === 'upcoming' && (
                <Badge variant="default" className="text-[11px]">
                  Upcoming
                </Badge>
              )}
              {status === 'completed' && (
                <Badge variant="success" className="text-[11px]">
                  Completed
                </Badge>
              )}
            </div>

            {reminder.notes && (
              <p className="text-xs text-muted-foreground">{reminder.notes}</p>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-0.5">
              <span className="inline-flex items-center gap-1">
                <CalendarClock className="h-3.5 w-3.5" />
                {formatDateTime(reminder.dueAt)} ({relativeLabel})
              </span>
              {linkedDocument && (
                <Link
                  to={`/documents/${linkedDocument.id}`}
                  className="inline-flex items-center gap-1 text-primary hover:underline"
                >
                  <FileText className="h-3.5 w-3.5" />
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
              className="text-muted-foreground hover:text-foreground"
            >
              <Pencil className="h-4 w-4" />
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => onDelete(reminder.id)}
            aria-label={`Delete reminder ${reminder.title}`}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
