import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArchiveRestore,
  ArrowRight,
  BellRing,
  Files,
  FolderKanban,
  FolderPlus,
  Upload,
} from 'lucide-react'
import { CategoryBadge } from '@/components/common/CategoryBadge'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { ReminderCard } from '@/components/common/ReminderCard'
import { StatCard } from '@/components/common/StatCard'
import { StorageUsageCard } from '@/components/common/StorageUsageCard'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { useAppState } from '@/context/AppStateContext'
import { formatBytes, formatDate, getReminderStatus } from '@/utils/formatters'

export function DashboardPage() {
  const navigate = useNavigate()
  const {
    profile,
    documents,
    folders,
    reminders,
    backups,
    createFolder,
    toggleReminderCompleted,
    deleteReminder,
  } = useAppState()

  const [createFolderOpen, setCreateFolderOpen] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')
  const [folderError, setFolderError] = useState<string | null>(null)

  const usedStorageBytes = useMemo(
    () => documents.reduce((sum, doc) => sum + doc.fileSizeBytes, 0),
    [documents],
  )

  const recentDocuments = useMemo(
    () =>
      [...documents]
        .sort((a, b) => new Date(b.uploadDate).getTime() - new Date(a.uploadDate).getTime())
        .slice(0, 5),
    [documents],
  )

  const upcomingAndOverdueReminders = useMemo(
    () =>
      reminders
        .filter((r) => !r.completed)
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime())
        .slice(0, 3),
    [reminders],
  )

  const folderNameMap = useMemo(
    () => Object.fromEntries(folders.map((f) => [f.id, f.name])),
    [folders],
  )

  const docMap = useMemo(
    () => Object.fromEntries(documents.map((d) => [d.id, d])),
    [documents],
  )

  const overdueCount = reminders.filter((r) => getReminderStatus(r) === 'overdue').length

  const handleQuickCreateFolder = () => {
    const trimmed = newFolderName.trim()
    if (trimmed.length < 2) {
      setFolderError('Folder name must be at least 2 characters.')
      return
    }
    createFolder(trimmed)
    setNewFolderName('')
    setFolderError(null)
    setCreateFolderOpen(false)
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome back, ${profile.fullName.split(' ')[0]}`}
        description={`${profile.institution} · ${profile.academicYear}`}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setCreateFolderOpen(true)}>
              <FolderPlus className="h-4 w-4" />
              New Folder
            </Button>
            <Button asChild variant="outline">
              <Link to="/backup">
                <ArchiveRestore className="h-4 w-4" />
                Backup Shortcut
              </Link>
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="h-4 w-4" />
                Upload Document
              </Link>
            </Button>
          </>
        }
      />

      {/* Top stats + storage */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total Documents"
          value={documents.length}
          helper="Across 6 student categories"
          icon={Files}
          tone="primary"
          onClick={() => navigate('/documents')}
        />
        <StatCard
          label="Total Folders"
          value={folders.length}
          helper="Structured academic folders"
          icon={FolderKanban}
          tone="accent"
          onClick={() => navigate('/folders')}
        />
        <StatCard
          label="Active Reminders"
          value={reminders.filter((r) => !r.completed).length}
          helper={
            overdueCount > 0
              ? `${overdueCount} overdue needing attention`
              : 'All upcoming deadlines on track'
          }
          icon={BellRing}
          tone={overdueCount > 0 ? 'warning' : 'primary'}
          onClick={() => navigate('/reminders')}
        />
        <StorageUsageCard
          usedBytes={usedStorageBytes}
          documentCount={documents.length}
          compact
        />
      </div>

      {/* Main two-column dashboard content */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Documents */}
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-4">
            <div>
              <CardTitle>Recent Documents</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Latest files added or updated in your vault
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/documents">
                View all
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {recentDocuments.length === 0 ? (
              <div className="p-5">
                <EmptyState
                  icon={Files}
                  title="No documents yet"
                  description="Upload your first marksheet, resume, or certificate to get started."
                  action={
                    <Button asChild size="sm">
                      <Link to="/upload">Upload Document</Link>
                    </Button>
                  }
                />
              </div>
            ) : (
              <div className="divide-y divide-border">
                {recentDocuments.map((doc) => (
                  <Link
                    key={doc.id}
                    to={`/documents/${doc.id}`}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 transition-colors hover:bg-secondary/50"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate text-sm font-medium text-foreground">
                        {doc.title}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {doc.folderId ? folderNameMap[doc.folderId] : 'Unfiled'} ·{' '}
                        {formatBytes(doc.fileSizeBytes)} · Uploaded {formatDate(doc.uploadDate)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <CategoryBadge category={doc.category} />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Reminders & Quick Backup card */}
        <div className="space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle>Upcoming Reminders</CardTitle>
                <p className="mt-1 text-xs text-muted-foreground">
                  Deadlines, exams, and document renewals
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/reminders">
                  Manage
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {upcomingAndOverdueReminders.length === 0 ? (
                <EmptyState
                  icon={BellRing}
                  title="No pending reminders"
                  description="Add reminders for exam dates, scholarship forms, or ID renewals."
                />
              ) : (
                upcomingAndOverdueReminders.map((rem) => (
                  <ReminderCard
                    key={rem.id}
                    reminder={rem}
                    linkedDocument={
                      rem.linkedDocumentId ? docMap[rem.linkedDocumentId] : undefined
                    }
                    onToggleComplete={toggleReminderCompleted}
                    onDelete={deleteReminder}
                  />
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between gap-4 p-5">
              <div className="space-y-1 min-w-0">
                <p className="text-sm font-semibold text-foreground">
                  Backup & Recovery Status
                </p>
                <p className="text-xs text-muted-foreground">
                  {backups.length > 0
                    ? `Latest snapshot: ${backups[0].name} (Demo)`
                    : 'No simulated backups recorded yet.'}
                </p>
              </div>
              <Button asChild variant="secondary" size="sm" className="shrink-0">
                <Link to="/backup">Open</Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Create Folder Dialog */}
      <Dialog open={createFolderOpen} onOpenChange={setCreateFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a New Folder</DialogTitle>
            <DialogDescription>
              Group related transcripts, receipts, or internship files together.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="quick-folder-name">Folder name</Label>
            <Input
              id="quick-folder-name"
              placeholder="e.g. Semester 3 Records"
              value={newFolderName}
              onChange={(e) => {
                setNewFolderName(e.target.value)
                setFolderError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleQuickCreateFolder()
                }
              }}
            />
            {folderError && <p className="text-xs text-destructive">{folderError}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateFolderOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleQuickCreateFolder}>
              Create Folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
