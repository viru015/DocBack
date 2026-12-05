import { useMemo, useState } from 'react'
import {
  AlertCircle,
  ArchiveRestore,
  BellRing,
  CheckCircle2,
  DatabaseBackup,
  FileArchive,
  Files,
  Folder,
  Info,
  Plus,
  RotateCcw,
  ShieldCheck,
  Tag,
} from 'lucide-react'
import { BackupCard } from '@/components/common/BackupCard'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAppState } from '@/hooks/useAppState'
import {
  getUserFacingActionError,
  ignoreAlreadyReportedActionError,
} from '@/services/authRequestRunner'
import type { BackupRecord, BackupRestoreSummary, RestoreConflictMode } from '@/types'
import { MAX_BACKUP_ARCHIVE_BYTES, MAX_BACKUP_ARCHIVE_MB, STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { formatBytes, formatDateTime, getStorageUsagePercentage, relTime } from '@/utils/formatters'

export function BackupRecoveryPage() {
  const {
    dataMode,
    profile,
    documents,
    folders,
    tags,
    reminders,
    backups,
    createSimulatedBackup,
    simulateDownloadBackup,
    deleteBackup,
    validateBackupArchive,
    restoreBackupArchive,
    restoreBackupFromZipFile,
  } = useAppState()
  const isApiMode = dataMode === 'api'

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [snapshotName, setSnapshotName] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  const [downloadTarget, setDownloadTarget] = useState<BackupRecord | null>(null)
  const [validateTarget, setValidateTarget] = useState<BackupRecord | null>(null)
  const [restoreTarget, setRestoreTarget] = useState<BackupRecord | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<BackupRecord | null>(null)

  const [zipRestoreOpen, setZipRestoreOpen] = useState(false)
  const [selectedZipFile, setSelectedZipFile] = useState<File | null>(null)

  const [conflictMode, setConflictMode] = useState<RestoreConflictMode>('SKIP')
  const [isRestoring, setIsRestoring] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restoreResult, setRestoreResult] = useState<BackupRestoreSummary | null>(null)

  const usedStorageBytes = useMemo(
    () => documents.reduce((sum, doc) => sum + doc.fileSizeBytes, 0),
    [documents],
  )
  const quotaBytes = profile.storageQuotaBytes ?? STORAGE_QUOTA_BYTES
  const storagePct = getStorageUsagePercentage(usedStorageBytes, quotaBytes)

  const latestCompleted = useMemo(
    () => backups.find((b) => b.status !== 'failed'),
    [backups],
  )

  const totalBackupBytes = useMemo(
    () => backups.reduce((sum, b) => sum + b.totalSizeBytes, 0),
    [backups],
  )

  const included = [
    { label: 'Documents', value: documents.length, icon: Files },
    { label: 'Folders', value: folders.length, icon: Folder },
    { label: 'Tags', value: tags.length, icon: Tag },
    { label: 'Reminders', value: reminders.length, icon: BellRing },
  ]

  const handleConfirmCreateBackup = async () => {
    setIsCreating(true)
    try {
      await createSimulatedBackup(snapshotName)
      setSnapshotName('')
      setCreateDialogOpen(false)
    } catch (err) {
      ignoreAlreadyReportedActionError(err)
    } finally {
      setIsCreating(false)
    }
  }

  const handleConfirmRestoreSnapshot = async () => {
    if (!restoreTarget) return
    setRestoreError(null)
    setRestoreResult(null)
    setIsRestoring(true)
    try {
      const summary = await restoreBackupArchive(restoreTarget, conflictMode)
      setRestoreResult(summary)
      setRestoreTarget(null)
    } catch (err) {
      const message = getUserFacingActionError(
        err,
        'Backup restore failed. Existing records were left unchanged.',
      )
      if (message) {
        setRestoreError(message)
      }
    } finally {
      setIsRestoring(false)
    }
  }

  const handleConfirmZipUploadRestore = async () => {
    if (!selectedZipFile) {
      setRestoreError('Please choose a valid DocBack .zip backup file first.')
      return
    }
    if (selectedZipFile.size > MAX_BACKUP_ARCHIVE_BYTES) {
      setRestoreError(
        `Selected backup ZIP (${formatBytes(selectedZipFile.size)}) exceeds the ${MAX_BACKUP_ARCHIVE_MB} MB archive limit.`,
      )
      return
    }
    setRestoreError(null)
    setRestoreResult(null)
    setIsRestoring(true)
    try {
      const summary = await restoreBackupFromZipFile(selectedZipFile, conflictMode)
      setRestoreResult(summary)
      setSelectedZipFile(null)
      setZipRestoreOpen(false)
    } catch (err) {
      const message = getUserFacingActionError(
        err,
        'ZIP restore failed. Existing records were left unchanged.',
      )
      if (message) {
        setRestoreError(message)
      }
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Backup & Recovery"
        description={
          isApiMode
            ? 'Snapshot your whole library into a private ZIP archive and restore whenever needed.'
            : 'Preview snapshot history and recovery workflows for your document library.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isApiMode && (
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setRestoreError(null)
                  setZipRestoreOpen(true)
                }}
              >
                <FileArchive className="size-4" />
                Restore from ZIP
              </Button>
            )}
            <Button type="button" onClick={() => setCreateDialogOpen(true)}>
              <DatabaseBackup className="size-4" />
              {isApiMode ? 'Back up now' : 'Create backup (Preview)'}
            </Button>
          </div>
        }
      />

      {/* Mode notice */}
      <div className="flex items-start gap-2.5 rounded-md border border-line bg-surface px-4 py-3 text-xs text-ink-2">
        <Info className="mt-0.5 size-4 shrink-0 text-primary" />
        {isApiMode ? (
          <span>
            <strong className="text-ink">Live Backup &amp; Recovery Service:</strong> Backups
            package your manifest and private files into a portable ZIP inside your
            authenticated <code>backups</code> bucket. Restoration validates ownership, archive
            paths, and SHA-256 contents first.
          </span>
        ) : (
          <span>
            <strong className="text-ink">Preview Simulation Mode:</strong> Creating,
            downloading, or restoring a backup in Mock Mode records demo state locally in your
            browser.
          </span>
        )}
      </div>

      {restoreResult && (
        <div className="flex items-start gap-3 rounded-md border border-success/25 bg-success-soft px-4 py-3 text-xs text-ink">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" />
          <div className="space-y-1">
            <p className="font-semibold text-success">
              {isApiMode
                ? `Restore completed for “${restoreResult.backupName}”`
                : `Simulated restore completed for “${restoreResult.backupName}”`}
            </p>
            <p className="text-ink-2">
              Documents restored: <strong>{restoreResult.documentsRestored}</strong> · Skipped:{' '}
              <strong>{restoreResult.documentsSkipped}</strong> · Folders restored:{' '}
              <strong>{restoreResult.foldersRestored}</strong> · Categories restored:{' '}
              <strong>{restoreResult.categoriesRestored}</strong>
              {typeof restoreResult.tagsRestored === 'number' && restoreResult.tagsRestored > 0
                ? ` · Tags restored: ${restoreResult.tagsRestored}`
                : ''}
              {restoreResult.bytesRestored > 0
                ? ` · ${formatBytes(restoreResult.bytesRestored)} uploaded`
                : ''}
            </p>
            {restoreResult.skippedDocumentTitles.length > 0 && (
              <p className="text-ink-3">
                Preserved existing documents:{' '}
                {restoreResult.skippedDocumentTitles.slice(0, 5).join(', ')}
                {restoreResult.skippedDocumentTitles.length > 5
                  ? ` (+${restoreResult.skippedDocumentTitles.length - 5} more)`
                  : ''}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Hero snapshot card & restore card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card className="p-5 lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[13px] text-ink-3">Last backup</p>
              <p className="font-display mt-1 text-[28px] leading-none text-ink">
                {latestCompleted ? relTime(latestCompleted.createdAt) : 'Never'}
              </p>
              <p className="tnum mt-2 text-xs text-ink-3">
                {latestCompleted
                  ? `${formatDateTime(latestCompleted.createdAt)} · ${latestCompleted.documentCount} documents · ${formatBytes(latestCompleted.totalSizeBytes)}`
                  : 'Create your first backup snapshot to protect your library.'}
              </p>
            </div>
            <Badge variant={latestCompleted ? 'success' : 'warning'} dot>
              {latestCompleted ? 'Protected' : 'Not backed up'}
            </Badge>
          </div>

          <div className="mt-5 border-t border-line pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-4">
                What&apos;s included in snapshot
              </p>
              <span className="tnum text-xs text-ink-3">
                Vault used: {formatBytes(usedStorageBytes)} of {formatBytes(quotaBytes, 0)} (
                {storagePct}%)
              </span>
            </div>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {included.map((item) => (
                <li key={item.label} className="flex items-center gap-2.5">
                  <span className="flex size-8 items-center justify-center rounded-md bg-surface-2 text-ink-3">
                    <item.icon className="size-4" />
                  </span>
                  <div>
                    <p className="tnum text-[15px] font-semibold leading-none text-ink">
                      {item.value}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-3">{item.label}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card className="flex flex-col justify-between p-5">
          <div>
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-success" />
              <p className="text-[15px] font-semibold text-ink">Restore</p>
            </div>
            <p className="mt-2 text-[13px] leading-5 text-ink-3">
              Restore missing documents, folders, tags, and categories from a snapshot. Existing
              records are never overwritten silently.
            </p>
          </div>
          <div className="mt-4 space-y-2">
            <Button
              type="button"
              variant="secondary"
              className="w-full"
              disabled={!latestCompleted}
              onClick={() => {
                if (latestCompleted) {
                  setRestoreError(null)
                  setRestoreTarget(latestCompleted)
                }
              }}
            >
              <ArchiveRestore className="size-4" />
              Restore last snapshot
            </Button>
            {isApiMode && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => {
                  setRestoreError(null)
                  setZipRestoreOpen(true)
                }}
              >
                <FileArchive className="size-4" />
                Upload .zip archive
              </Button>
            )}
          </div>
        </Card>
      </div>

      {/* Backup History */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-[15px] font-semibold text-ink">Snapshots</h2>
          <span className="tnum text-xs text-ink-3">
            {backups.length} {backups.length === 1 ? 'backup' : 'backups'} ·{' '}
            {formatBytes(totalBackupBytes)}
          </span>
        </div>

        {backups.length === 0 ? (
          <EmptyState
            icon={ArchiveRestore}
            title="No backup snapshots yet"
            description={
              isApiMode
                ? 'Create a ZIP backup to archive your current documents and metadata.'
                : 'Create a simulated backup snapshot to preview how recovery checkpoints appear in DocBack.'
            }
            action={
              <Button type="button" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="size-4" />
                {isApiMode ? 'Create ZIP backup' : 'Create simulated backup'}
              </Button>
            }
          />
        ) : (
          <div className="space-y-2.5">
            {backups.map((backup) => (
              <BackupCard
                key={backup.id}
                backup={backup}
                isApiMode={isApiMode}
                onDownload={(b) => setDownloadTarget(b)}
                onValidate={isApiMode ? (b) => setValidateTarget(b) : undefined}
                onRestore={(b) => {
                  setRestoreError(null)
                  setRestoreTarget(b)
                }}
                onDelete={(b) => setDeleteTarget(b)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Create Backup Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isApiMode ? 'Create ZIP backup archive' : 'Create simulated backup'}
            </DialogTitle>
            <DialogDescription>
              {isApiMode
                ? `This packages ${documents.length} documents and ${folders.length} folders into a private ZIP archive.`
                : `This records a demo snapshot entry (${documents.length} documents, ${folders.length} folders) in local browser state only.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-1">
            <Label htmlFor="backup-label">Snapshot name (optional)</Label>
            <Input
              id="backup-label"
              placeholder="e.g. End of Semester Backup"
              value={snapshotName}
              onChange={(e) => setSnapshotName(e.target.value)}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setCreateDialogOpen(false)}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleConfirmCreateBackup} disabled={isCreating}>
              {isCreating
                ? 'Archiving...'
                : isApiMode
                  ? 'Generate ZIP backup'
                  : 'Record simulated backup'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Download Backup Confirmation */}
      <ConfirmationDialog
        open={Boolean(downloadTarget)}
        onOpenChange={(o) => !o && setDownloadTarget(null)}
        title={isApiMode ? 'Download ZIP backup archive?' : 'Simulate backup download?'}
        description={
          isApiMode
            ? `Generate a short-lived signed URL to download "${downloadTarget?.name}".`
            : `Demo notice: clicking confirm will simulate downloading "${downloadTarget?.name}".`
        }
        confirmLabel={isApiMode ? 'Download ZIP' : 'Simulate download'}
        onConfirm={() => {
          if (downloadTarget) void simulateDownloadBackup(downloadTarget)
        }}
      />

      {/* Delete Backup Confirmation */}
      <ConfirmationDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete backup snapshot?"
        description={
          isApiMode
            ? `Permanently delete backup archive "${deleteTarget?.name}" from private storage and backup history? Your current documents remain untouched.`
            : `Remove simulated backup "${deleteTarget?.name}" from demo history?`
        }
        confirmLabel="Delete backup"
        variant="destructive"
        onConfirm={() => {
          if (deleteTarget) {
            void deleteBackup(deleteTarget).catch(ignoreAlreadyReportedActionError)
          }
        }}
      />

      {/* Validate Archive Confirmation (API mode) */}
      <ConfirmationDialog
        open={Boolean(validateTarget)}
        onOpenChange={(o) => !o && setValidateTarget(null)}
        title="Validate backup archive integrity?"
        description={`Verify ZIP path safety, manifest ownership, and file checksums inside "${validateTarget?.name}" without modifying your workspace.`}
        confirmLabel="Validate archive"
        onConfirm={() => {
          if (validateTarget) {
            void validateBackupArchive(validateTarget).catch(ignoreAlreadyReportedActionError)
          }
        }}
      />

      {/* Stored Snapshot Restore Dialog */}
      <Dialog
        open={Boolean(restoreTarget)}
        onOpenChange={(open) => {
          if (!open && !isRestoring) {
            setRestoreTarget(null)
            setRestoreError(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="size-4 text-primary" />
              {isApiMode ? 'Restore backup snapshot' : 'Simulate restore from snapshot'}
            </DialogTitle>
            <DialogDescription>
              {isApiMode
                ? `Restore missing categories, folders, and documents from "${restoreTarget?.name}". Existing records are never overwritten silently.`
                : `This will mark "${restoreTarget?.name}" as Restored (Simulated) in local demo state.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            {isApiMode && (
              <div className="space-y-1.5">
                <Label htmlFor="snapshot-conflict-mode">When an item already exists</Label>
                <Select
                  value={conflictMode}
                  onValueChange={(v) => setConflictMode(v as RestoreConflictMode)}
                  disabled={isRestoring}
                >
                  <SelectTrigger id="snapshot-conflict-mode">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SKIP">
                      Skip duplicates &amp; preserve existing data (Recommended)
                    </SelectItem>
                    <SelectItem value="FAIL">
                      Abort restore if any duplicate document exists
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            {isRestoring && (
              <div className="space-y-2 rounded-md border border-line bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-ink">
                  Validating archive and restoring missing records...
                </p>
                <Progress value={65} />
              </div>
            )}

            {restoreError && (
              <div className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={isRestoring}
              onClick={() => {
                setRestoreTarget(null)
                setRestoreError(null)
              }}
            >
              Cancel
            </Button>
            <Button type="button" disabled={isRestoring} onClick={handleConfirmRestoreSnapshot}>
              {isRestoring
                ? 'Restoring...'
                : isApiMode
                  ? 'Confirm restore'
                  : 'Simulate restore'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Restore from Exported ZIP Dialog (API mode) */}
      <Dialog
        open={zipRestoreOpen}
        onOpenChange={(open) => {
          if (!open && !isRestoring) {
            setZipRestoreOpen(false)
            setSelectedZipFile(null)
            setRestoreError(null)
          }
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileArchive className="size-4 text-primary" />
              Restore from backup ZIP file
            </DialogTitle>
            <DialogDescription>
              Upload a DocBack <code>.zip</code> backup previously exported from your account.
              Cross-user or tampered archives are rejected before any changes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label htmlFor="restore-zip-file">
                Select backup .zip archive (max {MAX_BACKUP_ARCHIVE_MB} MB)
              </Label>
              <Input
                id="restore-zip-file"
                type="file"
                accept=".zip,application/zip"
                disabled={isRestoring}
                onChange={(e) => {
                  setRestoreError(null)
                  setSelectedZipFile(e.target.files?.[0] ?? null)
                }}
              />
              {selectedZipFile && (
                <p className="tnum text-xs text-ink-3">
                  Selected: {selectedZipFile.name} ({formatBytes(selectedZipFile.size)})
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="zip-conflict-mode">When an item already exists</Label>
              <Select
                value={conflictMode}
                onValueChange={(v) => setConflictMode(v as RestoreConflictMode)}
                disabled={isRestoring}
              >
                <SelectTrigger id="zip-conflict-mode">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="SKIP">
                    Skip duplicates &amp; preserve existing data (Recommended)
                  </SelectItem>
                  <SelectItem value="FAIL">
                    Abort restore if any duplicate document exists
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {isRestoring && (
              <div className="space-y-2 rounded-md border border-line bg-surface-2/60 p-3">
                <p className="text-xs font-medium text-ink">
                  Uploading archive, checking signatures, and restoring records...
                </p>
                <Progress value={70} />
              </div>
            )}

            {restoreError && (
              <div className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-xs text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="secondary"
              disabled={isRestoring}
              onClick={() => {
                setZipRestoreOpen(false)
                setSelectedZipFile(null)
                setRestoreError(null)
              }}
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={isRestoring || !selectedZipFile}
              onClick={handleConfirmZipUploadRestore}
            >
              {isRestoring ? 'Restoring...' : 'Validate & restore ZIP'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
