import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Activity,
  Bell,
  LogOut,
  Moon,
  Palette,
  RotateCcw,
  Shield,
  Sun,
  UserCog,
} from 'lucide-react'
import { ConfirmationDialog } from '@/components/common/ConfirmationDialog'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { appEnv, isApiBackendConfigured } from '@/config/env'
import { useAppState } from '@/hooks/useAppState'
import { useTheme } from '@/hooks/useTheme'
import { docbackApi } from '@/services/docbackApi'
import { cn } from '@/lib/utils'

export function SettingsPage() {
  const navigate = useNavigate()
  const { theme, setTheme } = useTheme()
  const {
    profile,
    notificationPrefs,
    updateNotificationPrefs,
    resetDemoWorkspace,
    logoutDemo,
  } = useAppState()

  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [backendStatus, setBackendStatus] = useState<string | null>(null)
  const [checkingHealth, setCheckingHealth] = useState(false)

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
        {/* Appearance */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-primary" />
              Appearance
            </CardTitle>
            <CardDescription>
              Choose between DocBack dark and light themes. Your selection persists across reloads.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={cn(
                'flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors cursor-pointer',
                theme === 'dark'
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:bg-secondary/50',
              )}
            >
              <div className="flex w-full items-center justify-between">
                <Moon className="h-4 w-4 text-primary" />
                {theme === 'dark' && <Badge variant="default">Active</Badge>}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Dark Theme</p>
                <p className="text-xs text-muted-foreground">Navy workspace (#101827)</p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={cn(
                'flex flex-col items-start gap-2 rounded-xl border p-4 text-left transition-colors cursor-pointer',
                theme === 'light'
                  ? 'border-primary bg-primary/10'
                  : 'border-border hover:bg-secondary/50',
              )}
            >
              <div className="flex w-full items-center justify-between">
                <Sun className="h-4 w-4 text-amber-500" />
                {theme === 'light' && <Badge variant="default">Active</Badge>}
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">Light Theme</p>
                <p className="text-xs text-muted-foreground">Clean daylight (#F4F6F9)</p>
              </div>
            </button>
          </CardContent>
        </Card>

        {/* Account settings */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCog className="h-4 w-4 text-primary" />
              Account Settings
            </CardTitle>
            <CardDescription>
              Signed in as {profile.fullName} ({profile.email})
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
              <div>
                <p className="text-sm font-medium text-foreground">Student Profile</p>
                <p className="text-xs text-muted-foreground">{profile.institution}</p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link to="/profile">Manage Profile</Link>
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-3.5">
              <div>
                <p className="text-sm font-medium text-foreground">
                  {appEnv.dataMode === 'api' ? 'Refresh Workspace' : 'Reset Demo Data'}
                </p>
                <p className="text-xs text-muted-foreground">
                  {appEnv.dataMode === 'api'
                    ? 'Reload documents, folders, reminders, and backups from backend.'
                    : 'Restore sample student files, folders, and reminders.'}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="h-4 w-4" />
                {appEnv.dataMode === 'api' ? 'Refresh' : 'Reset'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Notification preferences */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-primary" />
              Notification Preferences
            </CardTitle>
            <CardDescription>
              Control which deadline and vault alerts appear in your workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {[
              {
                key: 'expiryAlerts' as const,
                label: 'Document expiry alerts',
                desc: 'Warn 30 days before certificates or campus passes expire.',
              },
              {
                key: 'reminderEmails' as const,
                label: 'Reminder digests (Phase 2)',
                desc: 'Receive upcoming exam and scholarship reminders via email.',
              },
              {
                key: 'backupSummaries' as const,
                label: 'Backup snapshot summaries',
                desc: 'Notify when a scheduled recovery snapshot finishes.',
              },
              {
                key: 'securityNotices' as const,
                label: 'Account security notices',
                desc: 'Alert on sign-ins and password reset requests.',
              },
            ].map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between gap-4 border-b border-border last:border-none pb-3 last:pb-0"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={`pref-${item.key}`}>{item.label}</Label>
                  <p className="text-xs text-muted-foreground">{item.desc}</p>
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
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Shield className="h-4 w-4 text-accent" />
              Security Information
            </CardTitle>
            <CardDescription>
              Phase 1 frontend environment status and session controls.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-2.5 text-xs text-muted-foreground">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">Data Mode</span>
                <Badge variant={appEnv.dataMode === 'api' ? 'accent' : 'secondary'}>
                  {appEnv.dataMode === 'api' ? 'Backend API Mode' : 'Mock Mode (Local Demo)'}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">API Base URL</span>
                <code className="text-[11px] text-foreground">{appEnv.apiBaseUrl}</code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-foreground">Supabase Auth Config</span>
                <span>{isApiBackendConfigured() ? 'Configured' : 'Using Demo Mode'}</span>
              </div>
              <p>
                {appEnv.dataMode === 'mock'
                  ? 'Currently running in offline Mock Mode using browser localStorage. Set VITE_DATA_MODE=api and Supabase env vars in .env.local to connect to Spring Boot.'
                  : 'Running against the Spring Boot REST API with Supabase Auth Bearer JWTs.'}
              </p>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={checkingHealth}
                  onClick={handleCheckBackendHealth}
                >
                  <Activity className="h-3.5 w-3.5" />
                  {checkingHealth ? 'Checking...' : 'Check Backend Health'}
                </Button>
                {backendStatus && (
                  <span className="text-[11px] font-medium text-foreground">
                    {backendStatus}
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4">
              <div>
                <p className="text-sm font-semibold text-foreground">Sign out of session</p>
                <p className="text-xs text-muted-foreground">
                  Return to the DocBack login page.
                </p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                onClick={() => setLogoutConfirmOpen(true)}
              >
                <LogOut className="h-4 w-4" />
                Logout
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      <ConfirmationDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Reset demo workspace?"
        description="This restores the default sample student documents, folders, reminders, and profile."
        confirmLabel="Reset Data"
        onConfirm={resetDemoWorkspace}
      />

      <ConfirmationDialog
        open={logoutConfirmOpen}
        onOpenChange={setLogoutConfirmOpen}
        title="Sign out of DocBack?"
        description="You will be redirected to the login screen."
        confirmLabel="Logout"
        variant="destructive"
        onConfirm={() => {
          logoutDemo()
          navigate('/login')
        }}
      />
    </div>
  )
}
