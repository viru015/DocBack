import { useMemo, useState } from 'react'
import {
  AlertCircle,
  ArchiveRestore,
  CheckCircle2,
  FileArchive,
  Info,
  Plus,
  RotateCcw,
} from 'lucide-react'
import { BackupCard } from '@/components/common/BackupCard'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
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
import { MAX_BACKUP_ARCHIVE_BYTES, MAX_BACKUP_ARCHIVE_MB } from '@/utils/constants'
import { formatBytes } from '@/utils/formatters'

export function BackupRecoveryPage() {
  const {
    dataMode,
    profile,
    documents,
    folders,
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
            ? 'Create, download, validate, and restore portable ZIP snapshots stored in your private backups bucket.'
            : 'Preview snapshot history and recovery workflows for your document vault.'
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isApiMode && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setRestoreError(null)
                  setZipRestoreOpen(true)
                }}
              >
                <FileArchive className="h-4 w-4" />
                Restore from ZIP
              </Button>
            )}
            <Button type="button" onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-4 w-4" />
              {isApiMode ? 'Create ZIP Backup' : 'Create Backup (Simulated)'}
            </Button>
          </div>
        }
      />

      {/* Mode disclosure */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-foreground">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        {isApiMode ? (
          <span>
            <strong>Live Backup &amp; Recovery Service:</strong> Backups package your manifest and
            private files into a portable ZIP inside your authenticated <code>backups</code>{' '}
            bucket. Restoration validates ownership, archive paths, and file contents first and
            never overwrites existing records silently.
          </span>
        ) : (
          <span>
            <strong>Frontend Simulation Only:</strong> Creating, downloading, or restoring a
            backup in Mock Mode records demo state locally in your browser. Switch to{' '}
            <code>VITE_DATA_MODE=api</code> with the Spring Boot backend to export and restore
            real ZIP archives.
          </span>
        )}
      </div>

      {/* Restore result banner (success or top-level failure) */}
      {restoreResult && (
        <div className="flex items-start gap-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 px-4 py-3 text-xs text-foreground">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
          <div className="space-y-1">
            <p className="font-semibold text-emerald-500">
              {isApiMode
                ? `Restore completed for "${restoreResult.backupName}"`
                : `Simulated restore completed for "${restoreResult.backupName}"`}
            </p>
            <p className="text-muted-foreground">
              Documents restored: <strong>{restoreResult.documentsRestored}</strong> · Documents
              skipped (already present): <strong>{restoreResult.documentsSkipped}</strong> ·
              Folders restored: <strong>{restoreResult.foldersRestored}</strong> · Categories
              restored: <strong>{restoreResult.categoriesRestored}</strong>
              {typeof restoreResult.tagsRestored === 'number' && restoreResult.tagsRestored > 0
                ? ` · Tags restored: ${restoreResult.tagsRestored}`
                : ''}
              {restoreResult.bytesRestored > 0
                ? ` · ${formatBytes(restoreResult.bytesRestored)} uploaded`
                : ''}
            </p>
            {restoreResult.skippedDocumentTitles.length > 0 && (
              <p className="text-muted-foreground">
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

      {/* Overview row */}
      <div className="grid gap-4 md:grid-cols-2">
        <StorageUsageCard
          usedBytes={usedStorageBytes}
          quotaBytes={profile.storageQuotaBytes}
          documentCount={documents.length}
        />

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Snapshot Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Snapshots recorded</p>
                <p className="mt-1 text-xl font-bold text-foreground">{backups.length}</p>
              </div>
              <div className="rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs text-muted-foreground">Current vault items</p>
                <p className="mt-1 text-xl font-bold text-foreground">
                  {documents.length} files / {folders.length} folders
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Snapshots include metadata for categories, folders, and documents in your
              workspace.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Backup History */}
      <div className="space-y-3">
        <h2 className="text-base font-semibold text-foreground">Backup History</h2>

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
                <Plus className="h-4 w-4" />
                {isApiMode ? 'Create ZIP Backup' : 'Create Simulated Backup'}
              </Button>
            }
          />
        ) : (
          <div className="space-y-3">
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
              {isApiMode ? 'Create ZIP Backup Archive' : 'Create Simulated Backup'}
            </DialogTitle>
            <DialogDescription>
              {isApiMode
                ? `This packages ${documents.length} documents and ${folders.length} folders into a private ZIP archive.`
                : `This records a demo snapshot entry (${documents.length} documents, ${folders.length} folders) in local browser state only. No real server archive is created.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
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
              variant="outline"
              onClick={() => setCreateDialogOpen(false)}
              disabled={isCreating}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleConfirmCreateBackup} disabled={isCreating}>
              {isCreating
                ? 'Archiving...'
                : isApiMode
                  ? 'Generate ZIP Backup'
                  : 'Record Simulated Backup'}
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
            : `Demo notice: clicking confirm will simulate downloading "${downloadTarget?.name}". No real ZIP file is exported in mock mode.`
        }
        confirmLabel={isApiMode ? 'Download ZIP' : 'Simulate Download'}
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
        confirmLabel="Delete Backup"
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
        description={`Verify ZIP path safety, manifest ownership, and file magic bytes inside "${validateTarget?.name}" without modifying your workspace.`}
        confirmLabel="Validate Archive"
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
              <RotateCcw className="h-4 w-4 text-primary" />
              {isApiMode ? 'Restore Backup Snapshot' : 'Simulate Restore from Snapshot'}
            </DialogTitle>
            <DialogDescription>
              {isApiMode
                ? `Restore missing categories, folders, and documents from "${restoreTarget?.name}". Existing records are never overwritten silently.`
                : `This will mark "${restoreTarget?.name}" as Restored (Simulated) in local demo state without overwriting your browser files.`}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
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
              <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs font-medium text-foreground">
                  Validating archive and restoring missing records...
                </p>
                <Progress value={65} />
              </div>
            )}

            {restoreError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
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
                  ? 'Confirm Restore'
                  : 'Simulate Restore'}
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
              <FileArchive className="h-4 w-4 text-primary" />
              Restore from Backup ZIP File
            </DialogTitle>
            <DialogDescription>
              Upload a DocBack <code>.zip</code> backup previously exported from your account.
              Cross-user or tampered archives are rejected before any changes.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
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
                <p className="text-xs text-muted-foreground">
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
              <div className="space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-xs font-medium text-foreground">
                  Uploading archive, checking signatures, and restoring records...
                </p>
                <Progress value={70} />
              </div>
            )}

            {restoreError && (
              <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{restoreError}</span>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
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
              {isRestoring ? 'Restoring...' : 'Validate & Restore ZIP'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
