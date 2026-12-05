import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Loader2,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  UserCog,
} from 'lucide-react'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { appEnv, isApiBackendConfigured } from '@/config/env'
import { useAppState } from '@/hooks/useAppState'
import { useTheme } from '@/hooks/useTheme'
import { cn } from '@/lib/utils'
import {
  ACCOUNT_DELETE_CONFIRMATION_TEXT,
  isDeleteConfirmationValid,
} from '@/services/accountDeletionFlow'
import { getUserFacingActionError } from '@/services/authRequestRunner'
import { docbackApi } from '@/services/docbackApi'
import { DIRECTIONS } from '@/utils/directions'

export function SettingsPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { theme, setTheme, direction, setDirection } = useTheme()
  const {
    dataMode,
    profile,
    notificationPrefs,
    authProvider,
    hasRecentReauth,
    updateNotificationPrefs,
    resetDemoWorkspace,
    logoutDemo,
    reauthenticateWithGoogle,
    deleteAccount,
  } = useAppState()
  const isApiMode = dataMode === 'api'

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [backendStatus, setBackendStatus] = useState<string | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const isDeleteDialogOpen = deleteDialogOpen || searchParams.get('reauth') === 'delete-account'
  const [deleteConfirmText, setDeleteConfirmText] = useState('')
  const [deletePassword, setDeletePassword] = useState('')
  const [isDeletingAccount, setIsDeletingAccount] = useState(false)
  const [isStartingGoogleReauth, setIsStartingGoogleReauth] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const clearReauthParam = () => {
    if (searchParams.has('reauth')) {
      const next = new URLSearchParams(searchParams)
      next.delete('reauth')
      setSearchParams(next, { replace: true })
    }
  }

  const handleOpenDeleteDialog = () => {
    setDeleteConfirmText('')
    setDeletePassword('')
    setDeleteError(null)
    setDeleteDialogOpen(true)
  }

  const handleDeleteDialogOpenChange = (open: boolean) => {
    if (isDeletingAccount) return
    setDeleteDialogOpen(open)
    if (!open) {
      setDeleteConfirmText('')
      setDeletePassword('')
      setDeleteError(null)
      clearReauthParam()
    }
  }

  const handleStartGoogleReauth = async () => {
    if (isStartingGoogleReauth || isDeletingAccount) return
    setDeleteError(null)
    setIsStartingGoogleReauth(true)
    try {
      await reauthenticateWithGoogle()
    } catch (err) {
      setIsStartingGoogleReauth(false)
      const message = getUserFacingActionError(
        err,
        'Unable to start Google reauthentication. Please try again.',
      )
      if (message) {
        setDeleteError(message)
      }
    }
  }

  const handleConfirmDeleteAccount = async (e: FormEvent) => {
    e.preventDefault()
    if (isDeletingAccount) return

    if (!isDeleteConfirmationValid(deleteConfirmText)) {
      setDeleteError(
        `Please type ${ACCOUNT_DELETE_CONFIRMATION_TEXT} in uppercase to confirm permanent account deletion.`,
      )
      return
    }
    if (isApiMode && authProvider === 'password' && !deletePassword) {
      setDeleteError('Please enter your current password to verify your identity.')
      return
    }
    if (isApiMode && authProvider === 'google' && !hasRecentReauth) {
      setDeleteError('Please complete Google reauthentication before confirming deletion.')
      return
    }

    setDeleteError(null)
    setIsDeletingAccount(true)
    try {
      await deleteAccount({
        password: authProvider === 'password' ? deletePassword : undefined,
      })
      setDeleteConfirmText('')
      setDeletePassword('')
      setDeleteDialogOpen(false)
      clearReauthParam()
      navigate('/login', { replace: true })
    } catch (err) {
      const message = getUserFacingActionError(
        err,
        'Account deletion failed. Your account was not removed.',
      )
      if (message) {
        setDeleteError(message)
      }
    } finally {
      setIsDeletingAccount(false)
    }
  }

  const handleCheckBackendHealth = async () => {
    setCheckingHealth(true)
    try {
      const res = await docbackApi.checkHealth()
      setBackendStatus(`Backend ${res.status} (${res.service})`)
    } catch {
      setBackendStatus(`Backend unreachable at ${appEnv.apiBaseUrl}`)
    } finally {
      setCheckingHealth(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure appearance, notification preferences, account details, and security."
      />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Appearance & Visual Direction */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2">
              <Palette className="size-4 text-primary" />
              Appearance
            </CardTitle>
            <CardDescription>
              Switch between light and dark mode, and pick a colour direction for your workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-5">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-ink-4">
                Mode
              </Label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={cn(
                    'flex flex-col items-start gap-2 rounded-md border p-3.5 text-left transition-colors cursor-pointer',
                    theme === 'light'
                      ? 'border-primary bg-primary-soft/60'
                      : 'border-line hover:bg-surface-2',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <Sun className="size-4 text-warning" />
                    {theme === 'light' && <Badge>Active</Badge>}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">Light</p>
                    <p className="text-xs text-ink-3">Daylight editorial canvas</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={cn(
                    'flex flex-col items-start gap-2 rounded-md border p-3.5 text-left transition-colors cursor-pointer',
                    theme === 'dark'
                      ? 'border-primary bg-primary-soft/60'
                      : 'border-line hover:bg-surface-2',
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <Moon className="size-4 text-primary" />
                    {theme === 'dark' && <Badge>Active</Badge>}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-ink">Dark</p>
                    <p className="text-xs text-ink-3">Low-glare night mode</p>
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wider text-ink-4">
                Colour direction
              </Label>
              <div className="grid gap-2.5 sm:grid-cols-3">
                {DIRECTIONS.map((dir) => {
                  const active = direction === dir.id
                  return (
                    <button
                      key={dir.id}
                      type="button"
                      onClick={() => setDirection(dir.id)}
                      className={cn(
                        'flex flex-col items-start gap-2 rounded-md border p-3 text-left transition-colors cursor-pointer',
                        active
                          ? 'border-primary bg-primary-soft/50'
                          : 'border-line hover:bg-surface-2',
                      )}
                    >
                      <div className="flex w-full items-center justify-between">
                        <div className="flex -space-x-1">
                          <span
                            className="size-3.5 rounded-full border border-line"
                            style={{ background: dir.swatch.canvas }}
                          />
                          <span
                            className="size-3.5 rounded-full border border-line"
                            style={{ background: dir.swatch.primary }}
                          />
                        </div>
                        {active && <Check className="size-3.5 text-primary" />}
                      </div>
                      <div>
                        <p className="text-xs font-semibold text-ink">{dir.name}</p>
                        <p className="text-[11px] text-ink-3">{dir.tagline}</p>
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Account settings */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2">
              <UserCog className="size-4 text-primary" />
              Account Settings
            </CardTitle>
            <CardDescription>
              Signed in as {profile.fullName} ({profile.email})
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <div>
                <p className="text-sm font-medium text-ink">Student profile</p>
                <p className="text-xs text-ink-3">{profile.institution}</p>
              </div>
              <Button asChild variant="secondary" size="sm">
                <Link to="/profile">Manage profile</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-line bg-surface-2/40 p-3.5">
              <div>
                <p className="text-sm font-medium text-ink">
                  {appEnv.dataMode === 'api' ? 'Refresh workspace' : 'Reset demo data'}
                </p>
                <p className="text-xs text-ink-3">
                  {appEnv.dataMode === 'api'
                    ? 'Reload documents, folders, reminders, and backups from backend.'
                    : 'Restore sample student files, folders, and reminders.'}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="size-4" />
                {appEnv.dataMode === 'api' ? 'Refresh' : 'Reset'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Notification preferences */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2">
              <Bell className="size-4 text-primary" />
              Notification Preferences
            </CardTitle>
            <CardDescription>
              Control which deadline and vault alerts appear in your workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="divide-y divide-line pt-2">
            {[
              {
                key: 'expiryAlerts' as const,
                label: 'Document expiry alerts',
                desc: 'Warn 30 days before certificates or campus passes expire.',
              },
              {
                key: 'reminderEmails' as const,
                label: 'Reminder digests',
                desc: 'Receive upcoming exam and scholarship reminders via email.',
              },
              {
                key: 'backupSummaries' as const,
                label: 'Backup snapshot summaries',
                desc: 'Notify when a recovery snapshot completes.',
              },
              {
                key: 'securityNotices' as const,
                label: 'Account security notices',
                desc: 'Alert on sign-ins and password reset requests.',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 py-3.5"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={`pref-${item.key}`} className="text-sm font-medium text-ink">
                    {item.label}
                  </Label>
                  <p className="text-xs text-ink-3">{item.desc}</p>
                </div>
                <Switch
                  id={`pref-${item.key}`}
                  checked={notificationPrefs[item.key]}
                  onCheckedChange={(checked) =>
                    updateNotificationPrefs({
                      ...notificationPrefs,
                      [item.key]: checked,
                    })
                  }
                />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Security & Logout */}
        <Card>
          <CardHeader className="border-b border-line pb-4">
            <CardTitle className="flex items-center gap-2">
              <Shield className="size-4 text-primary" />
              Environment & Session
            </CardTitle>
            <CardDescription>
              {isApiMode
                ? 'Backend environment status and active session controls.'
                : 'Frontend preview environment status and session controls.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-5 space-y-4">
            <div className="space-y-2.5 rounded-md border border-line bg-surface-2/40 p-4 text-xs text-ink-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">Data Mode</span>
                <Badge variant={appEnv.dataMode === 'api' ? 'success' : 'secondary'}>
                  {appEnv.dataMode === 'api' ? 'Backend API Mode' : 'Preview Mode'}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">API Base URL</span>
                <code className="truncate text-[11px] text-ink-2">{appEnv.apiBaseUrl}</code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-ink">Supabase Auth</span>
                <span>{isApiBackendConfigured() ? 'Configured' : 'Preview Mode'}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={checkingHealth}
                  onClick={handleCheckBackendHealth}
                >
                  <Activity className="size-3.5" />
                  {checkingHealth ? 'Checking...' : 'Check backend health'}
                </Button>
                {backendStatus && (
                  <span className="text-[11px] font-medium text-ink">{backendStatus}</span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-md border border-danger/25 bg-danger-soft/60 p-4">
              <div>
                <p className="text-sm font-semibold text-ink">Sign out of session</p>
                <p className="text-xs text-ink-3">Return to the DocBack sign-in page.</p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setLogoutConfirmOpen(true)}
              >
                <LogOut className="size-4" />
                Sign out
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Danger Zone */}
      <Card className="border-danger/35">
        <CardHeader className="border-b border-line pb-4">
          <CardTitle className="flex items-center gap-2 text-danger">
            <AlertTriangle className="size-4" />
            Danger Zone
          </CardTitle>
          <CardDescription>
            Irreversible actions affecting your DocBack account and stored files.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-5">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-md border border-danger/25 bg-danger-soft/50 p-4">
            <div className="max-w-xl space-y-1">
              <p className="text-sm font-semibold text-ink">Delete account</p>
              <p className="text-xs text-ink-3">
                Permanently delete your account, profile, uploaded private documents, backup ZIP
                archives, folders, categories, tags, and reminders. This action cannot be undone.
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              onClick={handleOpenDeleteDialog}
            >
              <Trash2 className="size-4" />
              Delete account
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Delete Account Reauthentication & Confirmation Dialog */}
      <Dialog open={isDeleteDialogOpen} onOpenChange={handleDeleteDialogOpenChange}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-danger">
              <AlertTriangle className="size-5" />
              Permanently delete account?
            </DialogTitle>
            <DialogDescription>
              This action is permanent and irreversible. Every stored document, backup archive,
              folder, reminder, and your authentication identity will be erased.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleConfirmDeleteAccount(e)} className="space-y-4">
            {isApiMode && authProvider === 'google' ? (
              <div className="space-y-3 rounded-md border border-line bg-surface-2/60 p-3.5 text-xs">
                <p className="font-medium text-ink">Google OAuth Reauthentication</p>
                {hasRecentReauth ? (
                  <div className="flex items-start gap-2 text-success">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                    <span>
                      Your Google identity was recently verified. Type{' '}
                      <strong>{ACCOUNT_DELETE_CONFIRMATION_TEXT}</strong> below to confirm
                      permanent deletion.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-ink-3">
                      Because you sign in with Google, reauthenticate with your Google account
                      before confirming deletion.
                    </p>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={isStartingGoogleReauth || isDeletingAccount}
                      onClick={() => void handleStartGoogleReauth()}
                    >
                      {isStartingGoogleReauth ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" />
                          Redirecting to Google...
                        </>
                      ) : (
                        'Reauthenticate with Google'
                      )}
                    </Button>
                  </div>
                )}
              </div>
            ) : isApiMode ? (
              <div className="space-y-2">
                <Label htmlFor="delete-account-password">Current password</Label>
                <Input
                  id="delete-account-password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter your current password"
                  value={deletePassword}
                  disabled={isDeletingAccount}
                  onChange={(e) => {
                    setDeletePassword(e.target.value)
                    setDeleteError(null)
                  }}
                />
                <p className="text-[11px] text-ink-3">
                  Recent password verification is required before account deletion.
                </p>
              </div>
            ) : (
              <div className="rounded-md border border-warning/30 bg-warning-soft px-3 py-2.5 text-xs text-ink">
                Preview Mode: Confirming deletion clears your local browser demo data and signs
                out of the preview session.
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="delete-account-confirm">
                Type <strong>{ACCOUNT_DELETE_CONFIRMATION_TEXT}</strong> to confirm
              </Label>
              <Input
                id="delete-account-confirm"
                placeholder={ACCOUNT_DELETE_CONFIRMATION_TEXT}
                value={deleteConfirmText}
                disabled={isDeletingAccount}
                onChange={(e) => {
                  setDeleteConfirmText(e.target.value)
                  setDeleteError(null)
                }}
              />
            </div>

            {deleteError && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft p-3 text-xs text-danger"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="secondary"
                disabled={isDeletingAccount}
                onClick={() => handleDeleteDialogOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={
                  isDeletingAccount ||
                  !isDeleteConfirmationValid(deleteConfirmText) ||
                  (isApiMode && authProvider === 'password' && !deletePassword) ||
                  (isApiMode && authProvider === 'google' && !hasRecentReauth)
                }
              >
                {isDeletingAccount ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Deleting account...
                  </>
                ) : (
                  'Permanently delete account'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmationDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Reset demo workspace?"
        description="This restores the default sample student documents, folders, reminders, and profile."
        confirmLabel="Reset data"
        onConfirm={resetDemoWorkspace}
      />

      <ConfirmationDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Sign out of DocBack?"
        description="You will be redirected to the login screen."
        confirmLabel="Sign out"
        variant="destructive"
        onConfirm={() => {
          logoutDemo()
          navigate('/login')
        }}
      />
    </div>
  )
}
