import { useMemo, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { BellRing, Plus } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { ReminderCard } from '@/components/common/ReminderCard'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { useAppState } from '@/hooks/useAppState'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import type { ReminderItem, ReminderType } from '@/types'
import { REMINDER_TYPES } from '@/utils/constants'
import { dueInfo, getReminderStatus } from '@/utils/formatters'

const reminderSchema = z.object({
  title: z.string().min(3, 'Reminder title must be at least 3 characters.'),
  type: z.enum([
    'Exam & Academic',
    'Document Renewal',
    'Scholarship & Aid',
    'Career & Internship',
    'Fee Deadline',
    'General',
  ]),
  date: z.string().min(1, 'Please choose a date.'),
  time: z.string().min(1, 'Please choose a time.'),
  linkedDocumentId: z.string(),
  notes: z.string().optional(),
})

type ReminderFormValues = z.infer<typeof reminderSchema>

function toLocalDateTimeParts(iso: string): { date: string; time: string } {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '2026-12-15', time: '09:00' }
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` }
}

export function RemindersPage() {
  const {
    reminders,
    documents,
    addReminder,
    updateReminder,
    toggleReminderCompleted,
    deleteReminder,
  } = useAppState()

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingReminder, setEditingReminder] = useState<ReminderItem | null>(null)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReminderFormValues>({
    resolver: zodResolver(reminderSchema),
    defaultValues: {
      title: '',
      type: 'Exam & Academic',
      date: '2026-12-15',
      time: '09:00',
      linkedDocumentId: 'none',
      notes: '',
    },
  })

  const openCreateDialog = () => {
    setEditingReminder(null)
    reset({
      title: '',
      type: 'Exam & Academic',
      date: '2026-12-15',
      time: '09:00',
      linkedDocumentId: 'none',
      notes: '',
    })
    setDialogOpen(true)
  }

  const openEditDialog = (rem: ReminderItem) => {
    const parts = toLocalDateTimeParts(rem.dueAt)
    setEditingReminder(rem)
    reset({
      title: rem.title,
      type: rem.type,
      date: parts.date,
      time: parts.time,
      linkedDocumentId: rem.linkedDocumentId ?? 'none',
      notes: rem.notes ?? '',
    })
    setDialogOpen(true)
  }

  const docMap = useMemo(
    () => Object.fromEntries(documents.map((d) => [d.id, d])),
    [documents],
  )

  const grouped = useMemo(() => {
    const sorted = [...reminders].sort(
      (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
    )
    const active = sorted.filter((r) => !r.completed)
    return {
      all: sorted,
      active,
      upcoming: sorted.filter((r) => getReminderStatus(r) === 'upcoming'),
      overdue: sorted.filter((r) => getReminderStatus(r) === 'overdue'),
      completed: sorted.filter((r) => getReminderStatus(r) === 'completed'),
      buckets: [
        {
          label: 'Overdue',
          danger: true,
          items: active.filter((r) => dueInfo(r.dueAt).days < 0),
        },
        {
          label: 'Today',
          danger: false,
          items: active.filter((r) => dueInfo(r.dueAt).days === 0),
        },
        {
          label: 'Next 7 days',
          danger: false,
          items: active.filter((r) => {
            const d = dueInfo(r.dueAt).days
            return d >= 1 && d <= 7
          }),
        },
        {
          label: 'Later',
          danger: false,
          items: active.filter((r) => dueInfo(r.dueAt).days > 7),
        },
      ].filter((b) => b.items.length > 0),
    }
  }, [reminders])

  const onSubmit = (values: ReminderFormValues) => {
    const isoDue = new Date(`${values.date}T${values.time}:00`).toISOString()
    const payload = {
      title: values.title,
      type: values.type as ReminderType,
      dueAt: isoDue,
      linkedDocumentId:
        values.linkedDocumentId === 'none' ? null : values.linkedDocumentId,
      notes: values.notes,
    }
    if (editingReminder) {
      updateReminder(editingReminder.id, payload)
    } else {
      void addReminder(payload).catch(ignoreAlreadyReportedActionError)
    }
    setDialogOpen(false)
    setEditingReminder(null)
    reset()
  }

  const renderList = (items: typeof reminders, emptyTitle: string, emptyDesc: string) => {
    if (items.length === 0) {
      return (
        <EmptyState
          icon={BellRing}
          title={emptyTitle}
          description={emptyDesc}
          action={
            <Button type="button" size="sm" onClick={openCreateDialog}>
              <Plus className="size-4" />
              New reminder
            </Button>
          }
        />
      )
    }

    return (
      <div className="space-y-3">
        {items.map((rem) => (
          <ReminderCard
            key={rem.id}
            reminder={rem}
            linkedDocument={
              rem.linkedDocumentId ? docMap[rem.linkedDocumentId] : undefined
            }
            onToggleComplete={toggleReminderCompleted}
            onEdit={openEditDialog}
            onDelete={deleteReminder}
          />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reminders"
        description={`${grouped.active.length} active · ${grouped.overdue.length} overdue · Track renewals, exam dates, and application deadlines.`}
        actions={
          <Button type="button" onClick={openCreateDialog}>
            <Plus className="size-4" />
            New reminder
          </Button>
        }
      />

      <Tabs defaultValue="active" className="space-y-4">
        <TabsList className="w-full sm:w-auto flex flex-wrap h-auto">
          <TabsTrigger value="active">Active ({grouped.active.length})</TabsTrigger>
          <TabsTrigger value="upcoming">Upcoming ({grouped.upcoming.length})</TabsTrigger>
          <TabsTrigger value="overdue">Overdue ({grouped.overdue.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({grouped.completed.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="space-y-6">
          {grouped.active.length === 0 ? (
            renderList(
              [],
              'You are all caught up',
              'Add reminders for exam dates, scholarship forms, or ID renewals.',
            )
          ) : (
            grouped.buckets.map((bucket) => (
              <section key={bucket.label} className="space-y-2.5">
                <h2
                  className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${
                    bucket.danger ? 'text-danger' : 'text-ink-4'
                  }`}
                >
                  {bucket.label} · {bucket.items.length}
                </h2>
                <div className="space-y-2.5">
                  {bucket.items.map((rem) => (
                    <ReminderCard
                      key={rem.id}
                      reminder={rem}
                      linkedDocument={
                        rem.linkedDocumentId ? docMap[rem.linkedDocumentId] : undefined
                      }
                      onToggleComplete={toggleReminderCompleted}
                      onEdit={openEditDialog}
                      onDelete={deleteReminder}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </TabsContent>

        <TabsContent value="upcoming">
          {renderList(
            grouped.upcoming,
            'No upcoming reminders',
            'You have no upcoming scheduled deadlines right now.',
          )}
        </TabsContent>
        <TabsContent value="overdue">
          {renderList(
            grouped.overdue,
            'No overdue reminders',
            'Great job — none of your tracked deadlines are overdue.',
          )}
        </TabsContent>
        <TabsContent value="completed">
          {renderList(
            grouped.completed,
            'No completed reminders',
            'Completed reminders will appear here once you check them off.',
          )}
        </TabsContent>
      </Tabs>

      {/* Create / Edit Reminder Dialog */}
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open)
          if (!open) setEditingReminder(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingReminder ? 'Edit reminder' : 'New reminder'}
            </DialogTitle>
            <DialogDescription>
              Schedule a deadline and optionally link it to a document in your library.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 py-1" noValidate>
            <div className="space-y-1.5">
              <Label htmlFor="rem-title">Reminder title</Label>
              <Input
                id="rem-title"
                placeholder="e.g. Renew Campus Library Pass"
                {...register('title')}
              />
              {errors.title && (
                <p className="text-xs text-danger">{errors.title.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Reminder type</Label>
              <Controller
                name="type"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {REMINDER_TYPES.map((type) => (
                        <SelectItem key={type} value={type}>
                          {type}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="rem-date">Date</Label>
                <Input id="rem-date" type="date" {...register('date')} />
                {errors.date && (
                  <p className="text-xs text-danger">{errors.date.message}</p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rem-time">Time</Label>
                <Input id="rem-time" type="time" {...register('time')} />
                {errors.time && (
                  <p className="text-xs text-danger">{errors.time.message}</p>
                )}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Linked document (optional)</Label>
              <Controller
                name="linkedDocumentId"
                control={control}
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger>
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">No linked document</SelectItem>
                      {documents.map((doc) => (
                        <SelectItem key={doc.id} value={doc.id}>
                          {doc.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="rem-notes">Notes (optional)</Label>
              <Textarea
                id="rem-notes"
                placeholder="Add submission portal details or checklist notes..."
                {...register('notes')}
              />
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                onClick={() => setDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit">
                {editingReminder ? 'Save changes' : 'Save reminder'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
