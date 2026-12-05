import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  ArchiveRestore,
  ArrowRight,
  BellRing,
  Files,
  FolderKanban,
  FolderPlus,
  Tags,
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
import { Progress } from '@/components/ui/progress'
import { useAppState } from '@/hooks/useAppState'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import { DOCUMENT_CATEGORIES } from '@/utils/constants'
import { formatBytes, formatDate, formatDateTime, getReminderStatus } from '@/utils/formatters'

export function DashboardPage() {
  const navigate = useNavigate()
  const {
    profile,
    documents,
    folders,
    categories,
    reminders,
    backups,
    activityLogs,
    createFolder,
    toggleReminderCompleted,
    deleteReminder,
  } = useAppState()

  const categoryBreakdown = useMemo(() => {
    const totalDocs = documents.length || 1
    const categoryNames =
      categories.length > 0 ? categories.map((c) => c.name) : DOCUMENT_CATEGORIES
    return categoryNames.map((category) => {
      const items = documents.filter((d) => d.category === category)
      const bytes = items.reduce((sum, d) => sum + d.fileSizeBytes, 0)
      return {
        category,
        count: items.length,
        bytes,
        pct: Math.round((items.length / totalDocs) * 100),
      }
    })
  }, [categories, documents])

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
    void createFolder(trimmed).catch(ignoreAlreadyReportedActionError)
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
          helper={`Across ${categories.length || 6} categories`}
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
          quotaBytes={profile.storageQuotaBytes}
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

      {/* Category Breakdown & Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-6">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Tags className="h-4 w-4 text-primary" />
                Category Breakdown
              </CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Document distribution across your 6 student categories
              </p>
            </div>
            <Button asChild variant="ghost" size="sm">
              <Link to="/categories">
                Categories
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {categoryBreakdown.map((item) => (
              <Link
                key={item.category}
                to={`/documents?category=${encodeURIComponent(item.category)}`}
                className="block rounded-lg border border-border/70 p-3 transition-colors hover:bg-secondary/50"
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                  <span className="font-medium text-foreground">{item.category}</span>
                  <span className="text-muted-foreground">
                    {item.count} {item.count === 1 ? 'file' : 'files'} · {formatBytes(item.bytes)}
                  </span>
                </div>
                <Progress value={item.count === 0 ? 0 : item.pct} className="h-1.5" />
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card className="lg:col-span-6">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-accent" />
              Recent Activity
            </CardTitle>
            <p className="mt-1 text-xs text-muted-foreground">
              Latest document, folder, reminder, and snapshot events
            </p>
          </CardHeader>
          <CardContent>
            {activityLogs.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No activity recorded yet"
                description="Actions like uploading documents or creating folders will appear here."
              />
            ) : (
              <div className="divide-y divide-border">
                {activityLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="py-3 first:pt-0 last:pb-0 space-y-0.5">
                    <p className="text-sm text-foreground">{log.summary}</p>
                    <p className="text-xs text-muted-foreground">
                      {log.action} · {formatDateTime(log.timestamp)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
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
