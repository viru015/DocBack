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
  History,
  Upload,
} from 'lucide-react'
import { CategoryDot } from '@/components/common/CategoryBadge'
import { DocThumb } from '@/components/common/DocThumb'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { ReminderCard } from '@/components/common/ReminderCard'
import { StatCard } from '@/components/common/StatCard'
import { StorageUsageCard } from '@/components/common/StorageUsageCard'
import { Badge } from '@/components/ui/badge'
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
import { useAppState } from '@/hooks/useAppState'
import { ignoreAlreadyReportedActionError } from '@/services/authRequestRunner'
import { DOCUMENT_CATEGORIES } from '@/utils/constants'
import { formatBytes, getReminderStatus, relTime } from '@/utils/formatters'
import { getCategoryHex, THUMB_SIZES } from '@/utils/visualTokens'

function getTimeGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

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
    const totalBytes = documents.reduce((sum, d) => sum + d.fileSizeBytes, 0) || 1
    const categoryNames =
      categories.length > 0 ? categories.map((c) => c.name) : DOCUMENT_CATEGORIES
    return categoryNames.map((category) => {
      const items = documents.filter((d) => d.category === category)
      const bytes = items.reduce((sum, d) => sum + d.fileSizeBytes, 0)
      return {
        category,
        count: items.length,
        bytes,
        pct: Math.round((bytes / totalBytes) * 100),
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
  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'Student'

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
        eyebrow={`${profile.institution} · ${profile.academicYear}`}
        title={`${getTimeGreeting()}, ${firstName}`}
        description="A calm view of your academic documents, upcoming deadlines, and backup snapshots."
        actions={
          <>
            <Button type="button" variant="secondary" onClick={() => setCreateFolderOpen(true)}>
              <FolderPlus className="size-4" />
              New folder
            </Button>
            <Button asChild variant="secondary">
              <Link to="/backup">
                <ArchiveRestore className="size-4" />
                Back up
              </Link>
            </Button>
            <Button asChild>
              <Link to="/upload">
                <Upload className="size-4" />
                Upload document
              </Link>
            </Button>
          </>
        }
      />

      {/* KPI Metrics */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Documents"
          value={documents.length}
          helper={`Across ${categories.length || 6} categories`}
          icon={Files}
          tone="primary"
          onClick={() => navigate('/documents')}
        />
        <StatCard
          label="Folders"
          value={folders.length}
          helper="Structured folders"
          icon={FolderKanban}
          tone="accent"
          onClick={() => navigate('/folders')}
        />
        <StatCard
          label="Open reminders"
          value={reminders.filter((r) => !r.completed).length}
          helper={
            overdueCount > 0
              ? `${overdueCount} overdue needing attention`
              : 'All upcoming deadlines on track'
          }
          icon={BellRing}
          tone={overdueCount > 0 ? 'warning' : 'neutral'}
          onClick={() => navigate('/reminders')}
        />
        <StorageUsageCard
          usedBytes={usedStorageBytes}
          quotaBytes={profile.storageQuotaBytes}
          documentCount={documents.length}
          compact
        />
      </div>

      {/* Main asymmetric 7 / 5 layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left column: Recently uploaded + Recent activity */}
        <div className="min-w-0 space-y-6 lg:col-span-7">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-line pb-3.5">
              <div>
                <CardTitle>Recently uploaded</CardTitle>
                <p className="mt-0.5 text-xs text-ink-3">
                  Latest documents added to your library
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/documents">
                  View all
                  <ArrowRight className="size-3.5" />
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
                <div className="divide-y divide-line">
                  {recentDocuments.map((doc) => (
                    <Link
                      key={doc.id}
                      to={`/documents/${doc.id}`}
                      className="group flex items-center gap-3.5 px-4 py-3 transition-colors hover:bg-surface-2/60 sm:px-5"
                    >
                      <DocThumb doc={doc} size="sm" className={THUMB_SIZES.sm} />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="truncate text-[13.5px] font-medium text-ink group-hover:text-primary transition-colors">
                          {doc.title}
                        </p>
                        <p className="min-w-0 flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
                          <CategoryDot category={doc.category} className="size-1.5" />
                          <span>{doc.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">
                            {doc.folderId ? folderNameMap[doc.folderId] : 'Unfiled'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tnum">{formatBytes(doc.fileSizeBytes)}</span>
                        </p>
                      </div>
                      <span className="shrink-0 text-xs text-ink-4">
                        {relTime(doc.uploadDate)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-line pb-3.5">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <History className="size-4 text-primary" />
                  Recent Activity
                </CardTitle>
                <p className="mt-0.5 text-xs text-ink-3">
                  Latest document, folder, reminder, and snapshot events
                </p>
              </div>
            </CardHeader>
            <CardContent className="pt-4">
              {activityLogs.length === 0 ? (
                <EmptyState
                  icon={Activity}
                  title="No activity recorded yet"
                  description="Actions like uploading documents or creating folders will appear here."
                  className="border-0 shadow-none"
                />
              ) : (
                <ul className="space-y-0">
                  {activityLogs.slice(0, 6).map((log, idx, arr) => (
                    <li
                      key={log.id}
                      className="relative flex gap-3 pb-4 last:pb-0"
                    >
                      {idx < arr.length - 1 && (
                        <span
                          aria-hidden="true"
                          className="absolute left-[11px] top-6 bottom-0 w-px bg-line"
                        />
                      )}
                      <span className="relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border border-line bg-surface-2">
                        <span className="size-2 rounded-full bg-primary" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] text-ink">{log.summary}</p>
                        <p className="mt-0.5 text-xs text-ink-3">
                          {log.action} · {relTime(log.timestamp)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right column: Storage segmentation + Reminders + Backup summary */}
        <div className="min-w-0 space-y-6 lg:col-span-5">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-line pb-3.5">
              <div>
                <CardTitle>Categories breakdown</CardTitle>
                <p className="mt-0.5 text-xs text-ink-3">
                  Library distribution across categories
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/categories">
                  Manage
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {/* Segmented distribution bar matching prototype StorageWidget */}
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-3">
                {categoryBreakdown
                  .filter((c) => c.bytes > 0)
                  .map((c) => (
                    <div
                      key={c.category}
                      title={`${c.category}: ${formatBytes(c.bytes)}`}
                      style={{
                        width: `${Math.max(3, c.pct)}%`,
                        background: getCategoryHex(c.category),
                      }}
                    />
                  ))}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
                {categoryBreakdown.map((item) => (
                  <Link
                    key={item.category}
                    to={`/documents?category=${encodeURIComponent(item.category)}`}
                    className="flex items-center justify-between gap-2 rounded-md border border-line/70 px-3 py-2 text-xs transition-colors hover:bg-surface-2/70"
                  >
                    <span className="flex items-center gap-2 font-medium text-ink">
                      <CategoryDot category={item.category} />
                      {item.category}
                    </span>
                    <span className="tnum text-ink-3">
                      {item.count} {item.count === 1 ? 'file' : 'files'} ·{' '}
                      {formatBytes(item.bytes)}
                    </span>
                  </Link>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-line pb-3.5">
              <div>
                <CardTitle>Upcoming reminders</CardTitle>
                <p className="mt-0.5 text-xs text-ink-3">
                  Deadlines, exams, and renewals
                </p>
              </div>
              <Button asChild variant="ghost" size="sm">
                <Link to="/reminders">
                  All
                  <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent className="pt-4 space-y-2.5">
              {upcomingAndOverdueReminders.length === 0 ? (
                <EmptyState
                  icon={BellRing}
                  title="No pending reminders"
                  description="Add reminders for exam dates, scholarship forms, or ID renewals."
                  className="border-0 shadow-none"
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

          <Card className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2">
                  <p className="text-[14px] font-semibold text-ink">Backups & Snapshots</p>
                  <Badge variant={backups.length > 0 ? 'success' : 'warning'} dot>
                    {backups.length > 0 ? 'Protected' : 'None yet'}
                  </Badge>
                </div>
                <p className="truncate text-xs text-ink-3">
                  {backups.length > 0
                    ? `Latest: ${backups[0].name} · ${relTime(backups[0].createdAt)}`
                    : 'Create a portable ZIP backup of your library anytime.'}
                </p>
              </div>
              <Button asChild variant="secondary" size="sm" className="shrink-0">
                <Link to="/backup">Open</Link>
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Quick Create Folder Dialog */}
      <Dialog open={createFolderOpen} onOpenChange={setCreateFolderOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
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
            {folderError && <p className="text-xs text-danger">{folderError}</p>}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateFolderOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleQuickCreateFolder}>
              Create folder
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
