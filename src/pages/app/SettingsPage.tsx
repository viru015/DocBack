import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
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
import { useAppState } from '@/context/AppStateContext'
import { useTheme } from '@/context/ThemeContext'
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
                <p className="text-sm font-medium text-foreground">Reset Demo Data</p>
                <p className="text-xs text-muted-foreground">
                  Restore sample student files, folders, and reminders.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setResetConfirmOpen(true)}
              >
                <RotateCcw className="h-4 w-4" />
                Reset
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
            <div className="rounded-xl border border-border bg-muted/25 p-4 space-y-2 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span className="font-medium text-foreground">Authentication Mode</span>
                <Badge variant="secondary">Frontend Demo Session</Badge>
              </div>
              <p>
                No real credentials, Supabase tokens, or remote private storage buckets are
                connected in Phase 1. Data changes are stored locally in browser storage.
              </p>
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
