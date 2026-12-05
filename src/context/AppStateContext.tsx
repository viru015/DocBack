import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { appEnv, getEnvConfigMismatchWarning } from '@/config/env'
import {
  AppStateContext,
  type AddDocumentInput,
  type AddReminderInput,
  type AppStateContextValue,
  type ToastMessage,
  type UpdateDocumentInput,
  type UpdateReminderInput,
} from '@/context/appStateContextValue'
import {
  INITIAL_ACTIVITY_LOGS,
  INITIAL_BACKUPS,
  INITIAL_DOCUMENTS,
  INITIAL_FOLDERS,
  INITIAL_NOTIFICATION_PREFS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILE,
  INITIAL_REMINDERS,
} from '@/mock/data'
import {
  ApiError,
  subscribeWakingState,
  wakeBackendHealth,
} from '@/services/apiClient'
import {
  ACCOUNT_DELETE_CONFIRMATION_TEXT,
  createAccountDeletionController,
} from '@/services/accountDeletionFlow'
import { createAuthRequestRunner, StaleAuthOperationError } from '@/services/authRequestRunner'
import { createCrossTabAuthSync } from '@/services/crossTabAuthSync'
import {
  docbackApi,
  type BackendActivityLog,
  type BackendBackupRecord,
  type BackendCategory,
  type BackendDocument,
  type BackendFolder,
  type BackendProfile,
  type BackendReminder,
  type BackendTag,
} from '@/services/docbackApi'
import { storageService } from '@/services/storageService'
import {
  SessionExpiredError,
  supabaseAuthClient,
  type AuthProviderKind,
} from '@/services/supabaseAuthClient'
import type {
  ActivityEntityType,
  ActivityLogItem,
  AppNotification,
  BackupRecord,
  BackupRestoreSummary,
  CategoryItem,
  DocumentItem,
  FolderItem,
  NotificationPreferences,
  ReminderItem,
  ReminderType,
  RestoreConflictMode,
  StudentProfile,
  TagColor,
  TagItem,
} from '@/types'
import { STORAGE_QUOTA_BYTES } from '@/utils/constants'
import { createInitials } from '@/utils/formatters'

const isApiMode = appEnv.dataMode === 'api'

const executeApiWithAuth = createAuthRequestRunner({
  ensureFreshSession: () => supabaseAuthClient.ensureFreshSession(),
  refreshSession: (failedAccessToken) => supabaseAuthClient.refreshSession(failedAccessToken),
  getGeneration: () => supabaseAuthClient.getSessionGeneration(),
})

const EMPTY_PROFILE: StudentProfile = {
  fullName: 'Student Account',
  email: '',
  educationLevel: 'Undergraduate',
  institution: '',
  academicYear: '',
  studentIdLabel: '',
  avatarInitials: 'DB',
  storageQuotaBytes: STORAGE_QUOTA_BYTES,
}

const DEFAULT_PREFS: NotificationPreferences = {
  expiryAlerts: true,
  reminderEmails: true,
  backupSummaries: true,
  securityNotices: true,
}

function mapBackendProfile(p: BackendProfile): {
  profile: StudentProfile
  prefs: NotificationPreferences
} {
  const fullName = p.fullName || 'DocBack Student'
  const rawPrefs = p.notificationPreferences ?? {}
  return {
    profile: {
      fullName,
      email: p.email ?? '',
      educationLevel: p.educationLevel ?? 'Undergraduate',
      institution: p.institution ?? '',
      academicYear: p.academicYear ?? '',
      studentIdLabel: p.studentIdLabel ?? '',
      avatarInitials: createInitials(fullName),
      storageQuotaBytes: p.storageQuotaBytes ?? STORAGE_QUOTA_BYTES,
    },
    prefs: {
      expiryAlerts: rawPrefs.expiryAlerts ?? true,
      reminderEmails: rawPrefs.reminderEmails ?? true,
      backupSummaries: rawPrefs.backupSummaries ?? true,
      securityNotices: rawPrefs.securityNotices ?? true,
    },
  }
}

function mapBackendCategory(c: BackendCategory): CategoryItem {
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    description: c.description ?? undefined,
    system: c.system,
    documentCount: c.documentCount,
  }
}

function mapBackendFolder(f: BackendFolder): FolderItem {
  return {
    id: f.id,
    name: f.name,
    description: f.description ?? undefined,
    color: f.color,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
}

function mapBackendTag(t: BackendTag): TagItem {
  return {
    id: t.id,
    name: t.name,
    color: t.color,
    documentCount: t.documentCount,
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  }
}

function mapBackendDocument(d: BackendDocument): DocumentItem {
  return {
    id: d.id,
    title: d.title,
    fileName: d.fileName,
    fileType: d.fileType,
    fileSizeBytes: d.fileSizeBytes,
    category: d.categoryName,
    folderId: d.folderId,
    tags: d.tags?.map((t) => ({ id: t.id, name: t.name, color: t.color })) ?? [],
    uploadDate: d.uploadedAt,
    issueDate: d.issueDate ?? undefined,
    expiryDate: d.expiryDate ?? undefined,
    pages: d.pageCount ?? undefined,
    description: d.description ?? undefined,
  }
}

function mapBackendReminder(r: BackendReminder): ReminderItem {
  return {
    id: r.id,
    title: r.title,
    type: r.reminderType as ReminderType,
    dueAt: r.dueAt,
    linkedDocumentId: r.documentId,
    completed: r.completed,
    notes: r.notes ?? undefined,
  }
}

function mapBackendBackup(b: BackendBackupRecord): BackupRecord {
  const normalizedStatus: BackupRecord['status'] =
    b.status === 'processing' ||
    b.status === 'failed' ||
    b.status === 'completed' ||
    b.status === 'restored'
      ? b.status
      : 'completed'
  return {
    id: b.id,
    name: b.name,
    createdAt: b.createdAt,
    documentCount: b.documentCount,
    folderCount: b.folderCount,
    totalSizeBytes: b.totalSizeBytes,
    status: normalizedStatus,
    format: b.format.toUpperCase() + ' Archive',
    errorMessage: b.errorMessage ?? undefined,
  }
}

function formatBackendActivitySummary(a: BackendActivityLog): string {
  const nameOrTitle =
    (typeof a.metadata?.title === 'string' && a.metadata.title) ||
    (typeof a.metadata?.name === 'string' && a.metadata.name) ||
    ''
  return nameOrTitle ? `${a.action}: ${nameOrTitle}` : a.action
}

function mapBackendActivity(a: BackendActivityLog): ActivityLogItem {
  return {
    id: a.id,
    entityType: (a.entityType as ActivityEntityType) || 'document',
    entityId: a.entityId ?? undefined,
    action: a.action,
    summary: formatBackendActivitySummary(a),
    timestamp: a.createdAt,
  }
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    isApiMode
      ? supabaseAuthClient.hasValidOrRefreshableSession()
      : storageService.getDemoAuthenticated(),
  )
  const [authProvider, setAuthProvider] = useState<AuthProviderKind>(() =>
    isApiMode ? supabaseAuthClient.getAuthProvider() : 'password',
  )
  const [hasRecentReauth, setHasRecentReauth] = useState<boolean>(() =>
    isApiMode ? supabaseAuthClient.hasRecentReauthentication() : false,
  )
  const deletingAccountRef = useRef(false)
  const crossTabAuthSyncRef = useRef<ReturnType<typeof createCrossTabAuthSync> | null>(null)
  const activeAuthIdentityRef = useRef<{ userId: string; authOrigin: string } | null>(null)
  const isAuthenticatedRef = useRef(isAuthenticated)
  useEffect(() => {
    isAuthenticatedRef.current = isAuthenticated
  }, [isAuthenticated])

  const syncAuthMetadata = useCallback(() => {
    if (!isApiMode) return
    const session = supabaseAuthClient.getStoredSession()
    activeAuthIdentityRef.current = session
      ? { userId: session.user.id, authOrigin: session.authOrigin || appEnv.supabaseUrl }
      : null
    setAuthProvider(supabaseAuthClient.getAuthProvider())
    setHasRecentReauth(supabaseAuthClient.hasRecentReauthentication())
  }, [])
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false)
  const [isWakingBackend, setIsWakingBackend] = useState<boolean>(false)
  const [dataError, setDataError] = useState<string | null>(null)

  useEffect(() => {
    if (!isApiMode) return
    return subscribeWakingState(setIsWakingBackend)
  }, [])

  const [documents, setDocuments] = useState<DocumentItem[]>(() =>
    isApiMode ? [] : storageService.getDocuments(),
  )
  const [folders, setFolders] = useState<FolderItem[]>(() =>
    isApiMode ? [] : storageService.getFolders(),
  )
  const [categories, setCategories] = useState<CategoryItem[]>(() =>
    isApiMode ? [] : storageService.getCategories(),
  )
  const [tags, setTags] = useState<TagItem[]>(() =>
    isApiMode ? [] : storageService.getTags(),
  )
  const [reminders, setReminders] = useState<ReminderItem[]>(() =>
    isApiMode ? [] : storageService.getReminders(),
  )
  const [backups, setBackups] = useState<BackupRecord[]>(() =>
    isApiMode ? [] : storageService.getBackups(),
  )
  const [profile, setProfile] = useState<StudentProfile>(() =>
    isApiMode ? EMPTY_PROFILE : storageService.getProfile(),
  )
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    isApiMode ? DEFAULT_PREFS : storageService.getNotificationPrefs(),
  )
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    isApiMode ? [] : storageService.getNotifications(),
  )
  const [activityLogs, setActivityLogs] = useState<ActivityLogItem[]>(() =>
    isApiMode ? [] : storageService.getActivityLogs(),
  )
  const [globalSearch, setGlobalSearch] = useState('')
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  // Persist demo data only when operating in mock mode
  useEffect(() => {
    if (!isApiMode) storageService.setDemoAuthenticated(isAuthenticated)
  }, [isAuthenticated])

  useEffect(() => {
    if (!isApiMode) storageService.saveDocuments(documents)
  }, [documents])

  useEffect(() => {
    if (!isApiMode) storageService.saveFolders(folders)
  }, [folders])

  useEffect(() => {
    if (!isApiMode) storageService.saveCategories(categories)
  }, [categories])

  useEffect(() => {
    if (!isApiMode) storageService.saveTags(tags)
  }, [tags])

  useEffect(() => {
    if (!isApiMode) storageService.saveReminders(reminders)
  }, [reminders])

  useEffect(() => {
    if (!isApiMode) storageService.saveBackups(backups)
  }, [backups])

  useEffect(() => {
    if (!isApiMode) storageService.saveProfile(profile)
  }, [profile])

  useEffect(() => {
    if (!isApiMode) storageService.saveNotificationPrefs(notificationPrefs)
  }, [notificationPrefs])

  useEffect(() => {
    if (!isApiMode) storageService.saveNotifications(notifications)
  }, [notifications])

  useEffect(() => {
    if (!isApiMode) storageService.saveActivityLogs(activityLogs)
  }, [activityLogs])

  const recordActivity = useCallback(
    (entityType: ActivityEntityType, action: string, summary: string, entityId?: string) => {
      const entry: ActivityLogItem = {
        id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        entityType,
        entityId,
        action,
        summary,
        timestamp: new Date().toISOString(),
      }
      setActivityLogs((prev) => [entry, ...prev].slice(0, 50))
    },
    [],
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const pushToast = useCallback((toast: Omit<ToastMessage, 'id'>) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((prev) => [...prev, { ...toast, id }])
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id))
    }, 4500)
  }, [])

  const clearApiState = useCallback(() => {
    setDocuments([])
    setFolders([])
    setCategories([])
    setTags([])
    setReminders([])
    setBackups([])
    setProfile(EMPTY_PROFILE)
    setNotificationPrefs(DEFAULT_PREFS)
    setNotifications([])
    setActivityLogs([])
    setDataError(null)
  }, [])

  const handleApiFailure = useCallback(
    (error: unknown, fallbackMessage: string) => {
      if (error instanceof StaleAuthOperationError) {
        return
      }
      if (
        (error instanceof ApiError && error.status === 401) ||
        error instanceof SessionExpiredError
      ) {
        const envMismatch = getEnvConfigMismatchWarning(appEnv)
        const current = supabaseAuthClient.getStoredSession()
        const identity = current
          ? { userId: current.user.id, authOrigin: current.authOrigin || appEnv.supabaseUrl }
          : activeAuthIdentityRef.current
        supabaseAuthClient.clearLocalAuthState()
        syncAuthMetadata()
        setIsAuthenticated(false)
        clearApiState()
        if (identity) {
          crossTabAuthSyncRef.current?.broadcastSignedOut(identity.userId, identity.authOrigin)
        }
        pushToast({
          title: envMismatch ? 'Environment configuration mismatch' : 'Session expired',
          description: envMismatch || 'Please sign in again to continue.',
          variant: 'destructive',
        })
        return
      }
      const message = error instanceof Error ? error.message : fallbackMessage
      pushToast({
        title: fallbackMessage,
        description: message,
        variant: 'destructive',
      })
    },
    [clearApiState, pushToast, syncAuthMetadata],
  )

  const runWithAuth = useCallback(
    <T,>(operation: (token: string) => Promise<T>): Promise<T> => executeApiWithAuth(operation),
    [],
  )

  const refreshWorkspaceData = useCallback(async () => {
    if (!isApiMode) return
    if (!supabaseAuthClient.hasValidOrRefreshableSession()) {
      setIsAuthenticated(false)
      clearApiState()
      return
    }
    const syncGeneration = supabaseAuthClient.getSessionGeneration()
    setIsLoadingData(true)
    setDataError(null)
    try {
      await wakeBackendHealth()
      if (supabaseAuthClient.getSessionGeneration() !== syncGeneration) return
      const [
        remoteProfile,
        remoteCategories,
        remoteTags,
        remoteFolders,
        remoteDocs,
        remoteReminders,
        remoteBackups,
        remoteActivity,
      ] = await runWithAuth((token) =>
        Promise.all([
          docbackApi.getProfile(token),
          docbackApi.listCategories(token),
          docbackApi.listTags(token),
          docbackApi.listFolders(token),
          docbackApi.listDocuments(token, { size: 100 }),
          docbackApi.listReminders(token),
          docbackApi.listBackups(token),
          docbackApi.listActivity(token, 0, 50),
        ]),
      )
      if (supabaseAuthClient.getSessionGeneration() !== syncGeneration) return

      const mappedProfile = mapBackendProfile(remoteProfile)
      setProfile(mappedProfile.profile)
      setNotificationPrefs(mappedProfile.prefs)
      setCategories(remoteCategories.map(mapBackendCategory))
      setTags(remoteTags.map(mapBackendTag))
      setFolders(remoteFolders.map(mapBackendFolder))
      setDocuments(remoteDocs.items.map(mapBackendDocument))
      setReminders(remoteReminders.map(mapBackendReminder))
      setBackups(remoteBackups.map(mapBackendBackup))
      setActivityLogs(remoteActivity.items.map(mapBackendActivity))
    } catch (error) {
      if (
        supabaseAuthClient.getSessionGeneration() !== syncGeneration ||
        error instanceof StaleAuthOperationError
      ) {
        return
      }
      const message =
        error instanceof Error ? error.message : 'Unable to load workspace from backend.'
      setDataError(message)
      handleApiFailure(error, 'Failed to sync workspace')
    } finally {
      if (supabaseAuthClient.getSessionGeneration() === syncGeneration) {
        setIsLoadingData(false)
      }
    }
  }, [clearApiState, handleApiFailure, runWithAuth])

  useEffect(() => {
    if (!isApiMode || !isAuthenticated) return
    const timer = window.setTimeout(() => {
      void refreshWorkspaceData()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [isAuthenticated, refreshWorkspaceData])

  // Synchronize explicit sign-out / session invalidation across tabs via non-token BroadcastChannel events
  useEffect(() => {
    if (!isApiMode || typeof window === 'undefined') return
    const initial = supabaseAuthClient.getStoredSession()
    if (initial) {
      activeAuthIdentityRef.current = {
        userId: initial.user.id,
        authOrigin: initial.authOrigin || appEnv.supabaseUrl,
      }
    }
    const sync = createCrossTabAuthSync({
      getCurrentSession: () => supabaseAuthClient.getStoredSession(),
      getConfiguredAuthOrigin: () => appEnv.supabaseUrl,
      onRemoteSignedOut: () => {
        if (!isAuthenticatedRef.current && !supabaseAuthClient.getStoredSession()) return
        supabaseAuthClient.clearLocalAuthState()
        syncAuthMetadata()
        setIsAuthenticated(false)
        clearApiState()
      },
    })
    crossTabAuthSyncRef.current = sync
    return () => {
      sync.close()
      if (crossTabAuthSyncRef.current === sync) {
        crossTabAuthSyncRef.current = null
      }
    }
  }, [clearApiState, syncAuthMetadata])

  const loginDemo = useCallback(
    (email?: string) => {
      setIsAuthenticated(true)
      if (email) {
        setProfile((prev) => ({ ...prev, email }))
      }
      pushToast({
        title: 'Signed in (Demo Mode)',
        description: 'Frontend preview session activated. No real server authentication used.',
        variant: 'success',
      })
    },
    [pushToast],
  )

  const registerDemo = useCallback(
    (name: string, email: string) => {
      setIsAuthenticated(true)
      setProfile((prev) => ({
        ...prev,
        fullName: name,
        email,
        avatarInitials: createInitials(name),
      }))
      pushToast({
        title: 'Account created (Demo Mode)',
        description: `Welcome to DocBack, ${name}. Demo workspace initialized.`,
        variant: 'success',
      })
    },
    [pushToast],
  )

  const loginApi = useCallback(
    async (email: string, password: string) => {
      await supabaseAuthClient.signInWithPassword(email, password)
      syncAuthMetadata()
      setIsAuthenticated(true)
      pushToast({
        title: 'Signed in',
        description: 'Connected cleanly to your DocBack account.',
        variant: 'success',
      })
    },
    [pushToast, syncAuthMetadata],
  )

  const registerApi = useCallback(
    async (
      fullName: string,
      email: string,
      password: string,
    ): Promise<{ requiresEmailConfirmation: boolean }> => {
      const session = await supabaseAuthClient.signUp(fullName, email, password)
      if (!session) {
        pushToast({
          title: 'Account created',
          description: 'Please confirm your email address before signing in.',
          variant: 'success',
        })
        return { requiresEmailConfirmation: true }
      }
      syncAuthMetadata()
      setIsAuthenticated(true)
      pushToast({
        title: 'Account created',
        description: `Welcome to DocBack, ${fullName}.`,
        variant: 'success',
      })
      return { requiresEmailConfirmation: false }
    },
    [pushToast, syncAuthMetadata],
  )

  const loginWithGoogleApi = useCallback(async () => {
    if (!isApiMode) {
      throw new Error('Google OAuth requires API mode.')
    }
    await supabaseAuthClient.startGoogleOAuth()
  }, [])

  const completeGoogleOAuthApi = useCallback(
    async (callbackUrl: string): Promise<string> => {
      if (!isApiMode) {
        throw new Error('Google OAuth callback handling requires API mode.')
      }
      await supabaseAuthClient.completeOAuthCallback(callbackUrl)
      const targetRoute = supabaseAuthClient.getPostOAuthRedirect(callbackUrl)
      const postOAuthGeneration = supabaseAuthClient.getSessionGeneration()
      syncAuthMetadata()
      if (isAuthenticatedRef.current) {
        await refreshWorkspaceData()
        if (supabaseAuthClient.getSessionGeneration() !== postOAuthGeneration) {
          return targetRoute
        }
      } else {
        setIsAuthenticated(true)
      }
      pushToast(
        targetRoute.startsWith('/settings')
          ? {
              title: 'Google identity verified',
              description: 'Recent authentication confirmed. You can finish deleting your account.',
              variant: 'success',
            }
          : {
              title: 'Signed in with Google',
              description: 'Connected cleanly to your DocBack account.',
              variant: 'success',
            },
      )
      return targetRoute
    },
    [pushToast, refreshWorkspaceData, syncAuthMetadata],
  )

  const reauthenticateWithGoogle = useCallback(async () => {
    if (!isApiMode) {
      throw new Error('Google reauthentication requires API mode.')
    }
    await supabaseAuthClient.startGoogleReauthentication('/settings?reauth=delete-account')
  }, [])

  const deleteAccount = useCallback(
    async (options?: { password?: string }) => {
      if (deletingAccountRef.current) {
        throw new Error('Account deletion is already in progress.')
      }
      deletingAccountRef.current = true
      try {
        if (!isApiMode) {
          storageService.resetDemoData()
          setDocuments(INITIAL_DOCUMENTS)
          setFolders(INITIAL_FOLDERS)
          setCategories(storageService.getCategories())
          setTags(storageService.getTags())
          setReminders(INITIAL_REMINDERS)
          setBackups(INITIAL_BACKUPS)
          setProfile(INITIAL_PROFILE)
          setNotificationPrefs(INITIAL_NOTIFICATION_PREFS)
          setNotifications(INITIAL_NOTIFICATIONS)
          setActivityLogs(INITIAL_ACTIVITY_LOGS)
          setIsAuthenticated(false)
          pushToast({
            title: 'Demo account deleted',
            description: 'Local demo workspace cleared and signed out.',
            variant: 'default',
          })
          return
        }

        let reauthCompleted = false
        const current = supabaseAuthClient.getStoredSession()
        const deletionIdentity = current
          ? { userId: current.user.id, authOrigin: current.authOrigin || appEnv.supabaseUrl }
          : activeAuthIdentityRef.current
        const controller = createAccountDeletionController({
          getAuthProvider: () => supabaseAuthClient.getAuthProvider(),
          hasRecentReauthentication: () => supabaseAuthClient.hasRecentReauthentication(),
          reauthenticateWithPassword: async (pwd) => {
            const res = await supabaseAuthClient.reauthenticateWithPassword(pwd)
            reauthCompleted = true
            return res
          },
          deleteProfileWithAuth: () => {
            reauthCompleted = true
            return runWithAuth((token) => docbackApi.deleteProfile(token))
          },
          clearLocalAuthState: () => supabaseAuthClient.clearLocalAuthState(),
          onWorkspaceCleared: clearApiState,
          onAuthenticatedChange: setIsAuthenticated,
          onAuthMetadataChange: syncAuthMetadata,
        })

        try {
          await controller.executeAccountDeletion({
            confirmationText: ACCOUNT_DELETE_CONFIRMATION_TEXT,
            password: options?.password,
          })
        } catch (error) {
          if (error instanceof SessionExpiredError && error.superseded) {
            throw new StaleAuthOperationError()
          }
          if (reauthCompleted || error instanceof SessionExpiredError || error instanceof ApiError) {
            handleApiFailure(error, 'Account deletion failed')
          }
          syncAuthMetadata()
          if (error instanceof ApiError && error.status === 403) {
            setHasRecentReauth(false)
          }
          throw error
        }

        if (deletionIdentity) {
          crossTabAuthSyncRef.current?.broadcastSignedOut(
            deletionIdentity.userId,
            deletionIdentity.authOrigin,
          )
        }
        activeAuthIdentityRef.current = null
        pushToast({
          title: 'Account deleted',
          description: 'Your DocBack account, stored files, and backups have been permanently deleted.',
          variant: 'success',
        })
      } finally {
        deletingAccountRef.current = false
      }
    },
    [clearApiState, handleApiFailure, pushToast, runWithAuth, syncAuthMetadata],
  )

  const logoutDemo = useCallback(() => {
    if (isApiMode) {
      const session = supabaseAuthClient.getStoredSession()
      const identity = session
        ? { userId: session.user.id, authOrigin: session.authOrigin || appEnv.supabaseUrl }
        : activeAuthIdentityRef.current
      // signOut synchronously clears PKCE + sessionStorage and advances sessionGeneration before remote logout runs.
      void supabaseAuthClient.signOut(session?.accessToken)
      syncAuthMetadata()
      setIsAuthenticated(false)
      clearApiState()
      if (identity) {
        crossTabAuthSyncRef.current?.broadcastSignedOut(identity.userId, identity.authOrigin)
      }
      pushToast({
        title: 'Signed out',
        description: 'Your Supabase session has been closed.',
        variant: 'default',
      })
      return
    }
    setIsAuthenticated(false)
    pushToast({
      title: 'Signed out',
      description: 'You have been logged out of the DocBack demo session.',
      variant: 'default',
    })
  }, [clearApiState, pushToast, syncAuthMetadata])

  const resolveCategoryId = useCallback(
    (categoryName: string): string | undefined => {
      const exact = categories.find(
        (c) => c.name.toLowerCase() === categoryName.toLowerCase(),
      )
      return exact?.id ?? categories[0]?.id
    },
    [categories],
  )

  const addDocument = useCallback(
    async (input: AddDocumentInput): Promise<DocumentItem> => {
      if (isApiMode) {
        if (!input.rawFile) {
          throw new Error('A real File object is required when uploading in API mode.')
        }
        const rawFile = input.rawFile
        const categoryId = resolveCategoryId(input.category)
        if (!categoryId) {
          throw new Error('No document categories available from backend.')
        }
        try {
          const uploaded = await runWithAuth((token) =>
            docbackApi.uploadDocument(token, {
              file: rawFile,
              title: input.title.trim(),
              categoryId,
              folderId: input.folderId,
              issueDate: input.issueDate,
              expiryDate: input.expiryDate,
              description: input.description,
              tagIds: input.tagIds,
            }),
          )
          const mapped = mapBackendDocument(uploaded)
          setDocuments((prev) => [mapped, ...prev])
          pushToast({
            title: 'Document uploaded',
            description: `"${mapped.title}" stored securely in private storage.`,
            variant: 'success',
          })
          void refreshWorkspaceData()
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Document upload failed')
          throw error
        }
      }

      const selectedTags = input.tagIds?.length
        ? tags.filter((t) => input.tagIds?.includes(t.id))
        : []
      const now = new Date().toISOString()
      const created: DocumentItem = {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.title.trim(),
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        category: input.category,
        folderId: input.folderId,
        tags: selectedTags,
        uploadDate: now,
        issueDate: input.issueDate || undefined,
        expiryDate: input.expiryDate || undefined,
        pages: input.fileType === 'PDF' ? 1 : undefined,
        description:
          input.description?.trim() ||
          'Uploaded in local browser demo mode.',
        localPreviewUrl: input.localPreviewUrl,
        mockPreviewSummary: {
          issuer: 'Local Frontend Upload Simulation',
          referenceCode: `LOCAL-${Math.floor(1000 + Math.random() * 9000)}`,
          statusLabel: 'Stored in Local Demo State',
          highlights: [
            { label: 'Original File', value: input.fileName },
            { label: 'Category', value: input.category },
            { label: 'Issue Date', value: input.issueDate || 'Not specified' },
            { label: 'Expiry Date', value: input.expiryDate || 'No expiry set' },
          ],
          notes:
            'This file was added via frontend simulation. Enable API mode to store in Supabase private storage.',
        },
      }
      setDocuments((prev) => [created, ...prev])
      recordActivity(
        'document',
        'document.uploaded',
        `Uploaded "${created.title}" (${created.fileName})`,
        created.id,
      )
      pushToast({
        title: 'Document added (Simulated Upload)',
        description: `"${created.title}" is now available in your local document library.`,
        variant: 'success',
      })
      return created
    },
    [
      handleApiFailure,
      pushToast,
      recordActivity,
      refreshWorkspaceData,
      resolveCategoryId,
      runWithAuth,
      tags,
    ],
  )

  const updateDocument = useCallback(
    async (id: string, input: UpdateDocumentInput) => {
      if (isApiMode) {
        const categoryId = resolveCategoryId(input.category)
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateDocument(token, id, {
              title: input.title.trim(),
              categoryId,
              folderId: input.folderId ?? undefined,
              clearFolder: input.folderId === null,
              issueDate: input.issueDate || undefined,
              clearIssueDate: !input.issueDate,
              expiryDate: input.expiryDate || undefined,
              clearExpiryDate: !input.expiryDate,
              description: input.description ?? '',
            }),
          )
          const mapped = mapBackendDocument(updated)
          setDocuments((prev) => prev.map((d) => (d.id === id ? mapped : d)))
          pushToast({
            title: 'Document updated',
            description: 'Changes saved to backend.',
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update document')
        }
        return
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? {
                ...doc,
                title: input.title.trim(),
                category: input.category,
                folderId: input.folderId,
                issueDate: input.issueDate || undefined,
                expiryDate: input.expiryDate || undefined,
                description: input.description?.trim(),
              }
            : doc,
        ),
      )
      pushToast({
        title: 'Document details updated',
        description: 'Changes saved to local demo state.',
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, resolveCategoryId, runWithAuth],
  )

  const renameDocument = useCallback(
    async (id: string, newTitle: string) => {
      const trimmed = newTitle.trim()
      if (!trimmed) return

      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateDocument(token, id, { title: trimmed }),
          )
          const mapped = mapBackendDocument(updated)
          setDocuments((prev) => prev.map((d) => (d.id === id ? mapped : d)))
          pushToast({
            title: 'Document renamed',
            description: `Renamed to "${trimmed}".`,
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to rename document')
        }
        return
      }

      setDocuments((prev) =>
        prev.map((doc) => (doc.id === id ? { ...doc, title: trimmed } : doc)),
      )
      pushToast({
        title: 'Document renamed',
        description: `Renamed to "${trimmed}".`,
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const moveDocument = useCallback(
    async (id: string, folderId: string | null) => {
      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateDocument(token, id, {
              folderId: folderId ?? undefined,
              clearFolder: folderId === null,
            }),
          )
          const mapped = mapBackendDocument(updated)
          setDocuments((prev) => prev.map((d) => (d.id === id ? mapped : d)))
          const targetFolder = folders.find((f) => f.id === folderId)
          pushToast({
            title: 'Document moved',
            description: targetFolder
              ? `Moved to "${targetFolder.name}".`
              : 'Moved to Unfiled Root.',
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to move document')
        }
        return
      }

      setDocuments((prev) => prev.map((doc) => (doc.id === id ? { ...doc, folderId } : doc)))
      const targetFolder = folders.find((f) => f.id === folderId)
      pushToast({
        title: 'Document moved',
        description: targetFolder
          ? `Moved to "${targetFolder.name}".`
          : 'Moved to Unfiled Root.',
        variant: 'success',
      })
    },
    [folders, handleApiFailure, pushToast, runWithAuth],
  )

  const setDocumentTags = useCallback(
    async (id: string, tagIds: string[]) => {
      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.replaceDocumentTags(token, id, tagIds),
          )
          const mapped = mapBackendDocument(updated)
          setDocuments((prev) => prev.map((d) => (d.id === id ? mapped : d)))
          pushToast({
            title: 'Tags updated',
            description: 'Document tags saved.',
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update document tags')
          if (error instanceof StaleAuthOperationError) {
            return
          }
          throw error
        }
        return
      }

      const nextTags = tags.filter((t) => tagIds.includes(t.id))
      setDocuments((prev) => prev.map((doc) => (doc.id === id ? { ...doc, tags: nextTags } : doc)))
      pushToast({
        title: 'Tags updated',
        description: 'Document tags updated in local workspace.',
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, runWithAuth, tags],
  )

  const deleteDocument = useCallback(
    async (id: string) => {
      const target = documents.find((d) => d.id === id)
      if (isApiMode) {
        try {
          await runWithAuth((token) => docbackApi.deleteDocument(token, id))
          setDocuments((prev) => prev.filter((doc) => doc.id !== id))
          setReminders((prev) =>
            prev.map((rem) =>
              rem.linkedDocumentId === id ? { ...rem, linkedDocumentId: null } : rem,
            ),
          )
          pushToast({
            title: 'Document deleted',
            description: target ? `"${target.title}" deleted.` : undefined,
            variant: 'default',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to delete document')
        }
        return
      }

      setDocuments((prev) => prev.filter((doc) => doc.id !== id))
      setReminders((prev) =>
        prev.map((rem) =>
          rem.linkedDocumentId === id ? { ...rem, linkedDocumentId: null } : rem,
        ),
      )
      if (target) {
        recordActivity(
          'document',
          'document.deleted',
          `Deleted document "${target.title}"`,
          id,
        )
      }
      pushToast({
        title: 'Document deleted',
        description: target ? `"${target.title}" removed from demo library.` : undefined,
        variant: 'default',
      })
    },
    [documents, handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const getDocumentSignedUrl = useCallback(
    async (docId: string): Promise<string | null> => {
      if (!isApiMode) return null
      try {
        const signed = await runWithAuth((token) => docbackApi.createDownloadLink(token, docId))
        return signed.signedUrl
      } catch (error) {
        handleApiFailure(error, 'Failed to generate download link')
        return null
      }
    },
    [handleApiFailure, runWithAuth],
  )

  const simulateDownloadDocument = useCallback(
    async (doc: DocumentItem) => {
      if (isApiMode) {
        const signedUrl = await getDocumentSignedUrl(doc.id)
        if (signedUrl) {
          window.open(signedUrl, '_blank', 'noopener,noreferrer')
          pushToast({
            title: 'Signed download link opened',
            description: `Temporary secure URL issued for "${doc.fileName}".`,
            variant: 'success',
          })
        }
        return
      }

      pushToast({
        title: 'Simulated download started',
        description: `Demo preview download for "${doc.fileName}" (no remote file transfer).`,
        variant: 'default',
      })
    },
    [getDocumentSignedUrl, pushToast],
  )

  const createFolder = useCallback(
    async (
      name: string,
      description?: string,
      color: FolderItem['color'] = 'blue',
    ): Promise<FolderItem> => {
      if (isApiMode) {
        try {
          const created = await runWithAuth((token) =>
            docbackApi.createFolder(token, {
              name: name.trim(),
              description: description?.trim() || undefined,
              color,
            }),
          )
          const mapped = mapBackendFolder(created)
          setFolders((prev) => [mapped, ...prev])
          pushToast({
            title: 'Folder created',
            description: `"${mapped.name}" is ready for your documents.`,
            variant: 'success',
          })
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Failed to create folder')
          throw error
        }
      }

      const now = new Date().toISOString()
      const created: FolderItem = {
        id: `fld-${Date.now()}`,
        name: name.trim(),
        description: description?.trim() || undefined,
        color,
        createdAt: now,
        updatedAt: now,
      }
      setFolders((prev) => [created, ...prev])
      recordActivity('folder', 'folder.created', `Created folder "${created.name}"`, created.id)
      pushToast({
        title: 'Folder created',
        description: `"${created.name}" is ready for your documents.`,
        variant: 'success',
      })
      return created
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const renameFolder = useCallback(
    async (id: string, newName: string) => {
      const trimmed = newName.trim()
      if (!trimmed) return

      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateFolder(token, id, { name: trimmed }),
          )
          const mapped = mapBackendFolder(updated)
          setFolders((prev) => prev.map((f) => (f.id === id ? mapped : f)))
          pushToast({
            title: 'Folder renamed',
            description: `Updated folder name to "${trimmed}".`,
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to rename folder')
        }
        return
      }

      setFolders((prev) =>
        prev.map((folder) =>
          folder.id === id
            ? { ...folder, name: trimmed, updatedAt: new Date().toISOString() }
            : folder,
        ),
      )
      pushToast({
        title: 'Folder renamed',
        description: `Updated folder name to "${trimmed}".`,
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const deleteFolder = useCallback(
    async (id: string) => {
      const target = folders.find((f) => f.id === id)
      if (isApiMode) {
        try {
          await runWithAuth((token) => docbackApi.deleteFolder(token, id))
          setFolders((prev) => prev.filter((f) => f.id !== id))
          setDocuments((prev) =>
            prev.map((doc) => (doc.folderId === id ? { ...doc, folderId: null } : doc)),
          )
          pushToast({
            title: 'Folder deleted',
            description: target
              ? `"${target.name}" removed. Documents inside were moved to Unfiled.`
              : undefined,
            variant: 'default',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to delete folder')
        }
        return
      }

      setFolders((prev) => prev.filter((f) => f.id !== id))
      setDocuments((prev) =>
        prev.map((doc) => (doc.folderId === id ? { ...doc, folderId: null } : doc)),
      )
      pushToast({
        title: 'Folder deleted',
        description: target
          ? `"${target.name}" removed. Documents inside were moved to Unfiled.`
          : undefined,
        variant: 'default',
      })
    },
    [folders, handleApiFailure, pushToast, runWithAuth],
  )

  const createCategory = useCallback(
    async (name: string, description?: string): Promise<CategoryItem> => {
      const trimmed = name.trim()
      if (!trimmed) {
        throw new Error('Category name is required.')
      }

      if (isApiMode) {
        try {
          const created = await runWithAuth((token) =>
            docbackApi.createCategory(token, {
              name: trimmed,
              description: description?.trim() || undefined,
            }),
          )
          const mapped = mapBackendCategory(created)
          setCategories((prev) => [...prev, mapped])
          pushToast({
            title: 'Category created',
            description: `"${mapped.name}" is now available when organizing documents.`,
            variant: 'success',
          })
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Failed to create category')
          throw error
        }
      }

      const duplicate = categories.some(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase(),
      )
      if (duplicate) {
        pushToast({
          title: 'Category already exists',
          description: `A category named "${trimmed}" already exists.`,
          variant: 'warning',
        })
        throw new Error(`Category "${trimmed}" already exists.`)
      }

      const slug = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      const created: CategoryItem = {
        id: `cat-${Date.now()}`,
        name: trimmed,
        slug: slug || `cat-${Date.now()}`,
        description: description?.trim() || 'Custom student document category.',
        system: false,
      }
      setCategories((prev) => [...prev, created])
      recordActivity('category', 'category.created', `Created category "${created.name}"`, created.id)
      pushToast({
        title: 'Category created',
        description: `"${created.name}" added to your workspace categories.`,
        variant: 'success',
      })
      return created
    },
    [categories, handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const deleteCategory = useCallback(
    async (id: string) => {
      const target = categories.find((c) => c.id === id)
      if (target?.system) {
        const msg = 'System categories cannot be deleted.'
        pushToast({ title: 'Protected category', description: msg, variant: 'warning' })
        throw new Error(msg)
      }

      if (isApiMode) {
        const opGeneration = supabaseAuthClient.getSessionGeneration()
        try {
          await runWithAuth((token) => docbackApi.deleteCategory(token, id))
          await refreshWorkspaceData()
          if (supabaseAuthClient.getSessionGeneration() !== opGeneration) {
            return
          }
          pushToast({
            title: 'Category deleted',
            description: target
              ? `"${target.name}" removed. Documents were safely reassigned to "Others".`
              : 'Custom category removed. Documents reassigned to "Others".',
            variant: 'default',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to delete category')
          if (error instanceof StaleAuthOperationError) {
            return
          }
          throw error
        }
        return
      }

      setCategories((prev) => prev.filter((c) => c.id !== id))
      if (target) {
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.category === target.name ? { ...doc, category: 'Others' } : doc,
          ),
        )
        recordActivity(
          'category',
          'category.deleted',
          `Deleted category "${target.name}" (reassigned documents to Others)`,
          id,
        )
      }
      pushToast({
        title: 'Category deleted',
        description: target
          ? `"${target.name}" removed. Documents moved to "Others".`
          : undefined,
        variant: 'default',
      })
    },
    [categories, handleApiFailure, pushToast, recordActivity, refreshWorkspaceData, runWithAuth],
  )

  const createTag = useCallback(
    async (name: string, color: TagColor = 'slate'): Promise<TagItem> => {
      const trimmed = name.trim()
      if (!trimmed) {
        throw new Error('Tag name is required.')
      }

      if (isApiMode) {
        try {
          const created = await runWithAuth((token) =>
            docbackApi.createTag(token, { name: trimmed, color }),
          )
          const mapped = mapBackendTag(created)
          setTags((prev) => [...prev, mapped].sort((a, b) => a.name.localeCompare(b.name)))
          pushToast({
            title: 'Tag created',
            description: `"${mapped.name}" is ready to tag documents.`,
            variant: 'success',
          })
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Failed to create tag')
          throw error
        }
      }

      if (tags.some((t) => t.name.toLowerCase() === trimmed.toLowerCase())) {
        throw new Error(`Tag "${trimmed}" already exists.`)
      }
      const now = new Date().toISOString()
      const created: TagItem = {
        id: `tag-${Date.now()}`,
        name: trimmed,
        color,
        documentCount: 0,
        createdAt: now,
        updatedAt: now,
      }
      setTags((prev) => [...prev, created].sort((a, b) => a.name.localeCompare(b.name)))
      recordActivity('tag', 'tag.created', `Created tag "${created.name}"`, created.id)
      pushToast({
        title: 'Tag created',
        description: `"${created.name}" added to your workspace tags.`,
        variant: 'success',
      })
      return created
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth, tags],
  )

  const updateTag = useCallback(
    async (id: string, input: { name?: string; color?: TagColor }) => {
      const trimmedName = input.name?.trim()
      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateTag(token, id, {
              name: trimmedName,
              color: input.color,
            }),
          )
          const mapped = mapBackendTag(updated)
          setTags((prev) =>
            prev.map((t) => (t.id === id ? mapped : t)).sort((a, b) => a.name.localeCompare(b.name)),
          )
          setDocuments((prev) =>
            prev.map((doc) =>
              doc.tags?.some((t) => t.id === id)
                ? {
                    ...doc,
                    tags: doc.tags.map((t) =>
                      t.id === id ? { ...t, name: mapped.name, color: mapped.color } : t,
                    ),
                  }
                : doc,
            ),
          )
          pushToast({
            title: 'Tag updated',
            description: `"${mapped.name}" saved.`,
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update tag')
          throw error
        }
        return
      }

      if (
        trimmedName &&
        tags.some((t) => t.id !== id && t.name.toLowerCase() === trimmedName.toLowerCase())
      ) {
        throw new Error(`Tag "${trimmedName}" already exists.`)
      }
      setTags((prev) =>
        prev
          .map((t) =>
            t.id === id
              ? {
                  ...t,
                  name: trimmedName || t.name,
                  color: input.color ?? t.color,
                  updatedAt: new Date().toISOString(),
                }
              : t,
          )
          .sort((a, b) => a.name.localeCompare(b.name)),
      )
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.tags?.some((t) => t.id === id)
            ? {
                ...doc,
                tags: doc.tags.map((t) =>
                  t.id === id
                    ? {
                        ...t,
                        name: trimmedName || t.name,
                        color: input.color ?? t.color,
                      }
                    : t,
                ),
              }
            : doc,
        ),
      )
      pushToast({
        title: 'Tag updated',
        description: 'Tag changes saved in local workspace.',
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, runWithAuth, tags],
  )

  const deleteTag = useCallback(
    async (id: string) => {
      const target = tags.find((t) => t.id === id)
      if (isApiMode) {
        try {
          await runWithAuth((token) => docbackApi.deleteTag(token, id))
          setTags((prev) => prev.filter((t) => t.id !== id))
          setDocuments((prev) =>
            prev.map((doc) =>
              doc.tags ? { ...doc, tags: doc.tags.filter((t) => t.id !== id) } : doc,
            ),
          )
          pushToast({
            title: 'Tag deleted',
            description: target ? `"${target.name}" removed from documents.` : undefined,
            variant: 'default',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to delete tag')
          if (error instanceof StaleAuthOperationError) {
            return
          }
          throw error
        }
        return
      }

      setTags((prev) => prev.filter((t) => t.id !== id))
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.tags ? { ...doc, tags: doc.tags.filter((t) => t.id !== id) } : doc,
        ),
      )
      if (target) {
        recordActivity('tag', 'tag.deleted', `Deleted tag "${target.name}"`, id)
      }
      pushToast({
        title: 'Tag deleted',
        description: target ? `"${target.name}" removed from documents.` : undefined,
        variant: 'default',
      })
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth, tags],
  )

  const addReminder = useCallback(
    async (input: AddReminderInput): Promise<ReminderItem> => {
      if (isApiMode) {
        try {
          const created = await runWithAuth((token) =>
            docbackApi.createReminder(token, {
              title: input.title.trim(),
              reminderType: input.type,
              dueAt: input.dueAt,
              documentId: input.linkedDocumentId,
              notes: input.notes?.trim() || undefined,
            }),
          )
          const mapped = mapBackendReminder(created)
          setReminders((prev) => [mapped, ...prev])
          pushToast({
            title: 'Reminder created',
            description: `"${mapped.title}" added to your schedule.`,
            variant: 'success',
          })
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Failed to create reminder')
          throw error
        }
      }

      const created: ReminderItem = {
        id: `rem-${Date.now()}`,
        title: input.title.trim(),
        type: input.type,
        dueAt: input.dueAt,
        linkedDocumentId: input.linkedDocumentId,
        completed: false,
        notes: input.notes?.trim() || undefined,
      }
      setReminders((prev) => [created, ...prev])
      recordActivity(
        'reminder',
        'reminder.created',
        `Scheduled reminder "${created.title}"`,
        created.id,
      )
      pushToast({
        title: 'Reminder created',
        description: `"${created.title}" added to your schedule.`,
        variant: 'success',
      })
      return created
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const updateReminder = useCallback(
    async (id: string, input: UpdateReminderInput) => {
      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateReminder(token, id, {
              title: input.title.trim(),
              reminderType: input.type,
              dueAt: input.dueAt,
              documentId: input.linkedDocumentId ?? undefined,
              clearDocument: input.linkedDocumentId === null,
              notes: input.notes?.trim() ?? '',
            }),
          )
          const mapped = mapBackendReminder(updated)
          setReminders((prev) => prev.map((r) => (r.id === id ? mapped : r)))
          pushToast({
            title: 'Reminder updated',
            description: `"${mapped.title}" saved.`,
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update reminder')
        }
        return
      }

      setReminders((prev) =>
        prev.map((rem) =>
          rem.id === id
            ? {
                ...rem,
                title: input.title.trim(),
                type: input.type,
                dueAt: input.dueAt,
                linkedDocumentId: input.linkedDocumentId,
                notes: input.notes?.trim() || undefined,
              }
            : rem,
        ),
      )
      recordActivity(
        'reminder',
        'reminder.updated',
        `Updated reminder "${input.title.trim()}"`,
        id,
      )
      pushToast({
        title: 'Reminder updated',
        description: `"${input.title.trim()}" saved.`,
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const toggleReminderCompleted = useCallback(
    async (id: string) => {
      const target = reminders.find((r) => r.id === id)
      if (!target) return
      const nextCompleted = !target.completed

      if (isApiMode) {
        try {
          const updated = await runWithAuth((token) =>
            docbackApi.updateReminder(token, id, {
              completed: nextCompleted,
            }),
          )
          const mapped = mapBackendReminder(updated)
          setReminders((prev) => prev.map((r) => (r.id === id ? mapped : r)))
        } catch (error) {
          handleApiFailure(error, 'Failed to update reminder status')
        }
        return
      }

      setReminders((prev) =>
        prev.map((rem) => (rem.id === id ? { ...rem, completed: nextCompleted } : rem)),
      )
    },
    [handleApiFailure, reminders, runWithAuth],
  )

  const deleteReminder = useCallback(
    async (id: string) => {
      if (isApiMode) {
        try {
          await runWithAuth((token) => docbackApi.deleteReminder(token, id))
          setReminders((prev) => prev.filter((rem) => rem.id !== id))
          pushToast({
            title: 'Reminder deleted',
            variant: 'default',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to delete reminder')
        }
        return
      }

      setReminders((prev) => prev.filter((rem) => rem.id !== id))
      pushToast({
        title: 'Reminder deleted',
        variant: 'default',
      })
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const createSimulatedBackup = useCallback(
    async (customName?: string): Promise<BackupRecord> => {
      if (isApiMode) {
        try {
          const created = await runWithAuth((token) =>
            docbackApi.createBackup(token, customName?.trim() || undefined),
          )
          const mapped = mapBackendBackup(created)
          setBackups((prev) => [mapped, ...prev])
          pushToast({
            title: 'Backup archive created',
            description: `"${mapped.name}" ZIP stored in private backups bucket.`,
            variant: 'success',
          })
          return mapped
        } catch (error) {
          handleApiFailure(error, 'Backup creation failed')
          throw error
        }
      }

      const totalSizeBytes = documents.reduce((sum, doc) => sum + doc.fileSizeBytes, 0)
      const now = new Date()
      const label =
        customName?.trim() ||
        `DocBack Snapshot — ${now.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })}`
      const record: BackupRecord = {
        id: `bkp-${Date.now()}`,
        name: label,
        createdAt: now.toISOString(),
        documentCount: documents.length,
        folderCount: folders.length,
        totalSizeBytes,
        status: 'Completed (Simulated)',
        format: 'ZIP Archive (Demo)',
      }
      setBackups((prev) => [record, ...prev])
      recordActivity(
        'backup',
        'backup.simulated',
        `Created simulated backup "${record.name}"`,
        record.id,
      )
      pushToast({
        title: 'Simulated backup recorded',
        description:
          'Frontend preview only — no real encrypted archive or server backup was created.',
        variant: 'warning',
      })
      return record
    },
    [documents, folders.length, handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const simulateDownloadBackup = useCallback(
    async (backup: BackupRecord) => {
      if (isApiMode) {
        try {
          const signed = await runWithAuth((token) =>
            docbackApi.createBackupDownloadLink(token, backup.id),
          )
          window.open(signed.signedUrl, '_blank', 'noopener,noreferrer')
          pushToast({
            title: 'Backup download ready',
            description: `Signed ZIP download link opened for "${signed.fileName}".`,
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Backup download failed')
        }
        return
      }

      pushToast({
        title: 'Backup download simulated',
        description: `Demo action for "${backup.name}". Real archive downloads require backend integration.`,
        variant: 'default',
      })
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const deleteBackup = useCallback(
    async (backup: BackupRecord) => {
      if (!isApiMode) {
        setBackups((prev) => prev.filter((b) => b.id !== backup.id))
        recordActivity(
          'backup',
          'backup.deleted',
          `Deleted simulated backup "${backup.name}"`,
          backup.id,
        )
        pushToast({
          title: 'Backup deleted',
          description: `"${backup.name}" removed from demo history.`,
          variant: 'default',
        })
        return
      }

      const opGeneration = supabaseAuthClient.getSessionGeneration()
      try {
        await runWithAuth((token) => docbackApi.deleteBackup(token, backup.id))
        if (supabaseAuthClient.getSessionGeneration() !== opGeneration) {
          throw new StaleAuthOperationError()
        }
        setBackups((prev) => prev.filter((b) => b.id !== backup.id))
        pushToast({
          title: 'Backup deleted',
          description: `"${backup.name}" removed from private backups storage and history.`,
          variant: 'default',
        })
      } catch (error) {
        handleApiFailure(error, 'Failed to delete backup')
        throw error
      }
    },
    [handleApiFailure, pushToast, recordActivity, runWithAuth],
  )

  const restoreBackupArchive = useCallback(
    async (
      backup: BackupRecord,
      onConflict: RestoreConflictMode = 'SKIP',
    ): Promise<BackupRestoreSummary> => {
      if (!isApiMode) {
        setBackups((prev) =>
          prev.map((b) => (b.id === backup.id ? { ...b, status: 'Restored (Simulated)' } : b)),
        )
        pushToast({
          title: 'Simulated restore completed',
          description: `Demo restore previewed from "${backup.name}". Local workspace preserved.`,
          variant: 'warning',
        })
        return {
          backupId: backup.id,
          backupName: backup.name,
          manifestVersion: 'demo',
          conflictMode: onConflict,
          categoriesRestored: 0,
          categoriesSkipped: 0,
          foldersRestored: 0,
          foldersSkipped: 0,
          documentsRestored: 0,
          documentsSkipped: backup.documentCount,
          bytesRestored: 0,
          skippedDocumentTitles: [],
          restoredAt: new Date().toISOString(),
        }
      }

      const opGeneration = supabaseAuthClient.getSessionGeneration()
      try {
        const result = await runWithAuth((token) =>
          docbackApi.restoreBackup(token, backup.id, onConflict),
        )
        await refreshWorkspaceData()
        if (supabaseAuthClient.getSessionGeneration() !== opGeneration) {
          throw new StaleAuthOperationError()
        }
        pushToast({
          title: 'Backup restored',
          description: `Restored ${result.documentsRestored} document(s), ${result.foldersRestored} folder(s), and skipped ${result.documentsSkipped} existing document(s).`,
          variant: 'success',
        })
        return result
      } catch (error) {
        handleApiFailure(error, 'Backup restoration failed')
        throw error
      }
    },
    [handleApiFailure, pushToast, refreshWorkspaceData, runWithAuth],
  )

  const simulateRestoreBackup = useCallback(
    async (backup: BackupRecord) => {
      await restoreBackupArchive(backup, 'SKIP')
    },
    [restoreBackupArchive],
  )

  const validateBackupArchive = useCallback(
    async (backup: BackupRecord): Promise<number> => {
      if (!isApiMode) {
        return backup.documentCount
      }
      const opGeneration = supabaseAuthClient.getSessionGeneration()
      try {
        const validation = await runWithAuth((token) =>
          docbackApi.validateBackupRestore(token, backup.id),
        )
        if (supabaseAuthClient.getSessionGeneration() !== opGeneration) {
          throw new StaleAuthOperationError()
        }
        setBackups((prev) =>
          prev.map((b) =>
            b.id === backup.id ? { ...b, status: 'Validated (Ready)' } : b,
          ),
        )
        pushToast({
          title: 'Archive integrity verified',
          description: `Manifest ${validation.manifestVersion} valid (${validation.fileCount} archived files verified).`,
          variant: 'success',
        })
        return validation.fileCount
      } catch (error) {
        if (error instanceof StaleAuthOperationError) {
          return 0
        }
        handleApiFailure(error, 'Archive validation failed')
        throw error
      }
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const restoreBackupFromZipFile = useCallback(
    async (
      file: File,
      onConflict: RestoreConflictMode = 'SKIP',
    ): Promise<BackupRestoreSummary> => {
      if (!isApiMode) {
        throw new Error('ZIP file restoration requires API mode (VITE_DATA_MODE=api).')
      }
      const opGeneration = supabaseAuthClient.getSessionGeneration()
      try {
        const result = await runWithAuth((token) =>
          docbackApi.restoreUploadedBackup(token, file, onConflict),
        )
        await refreshWorkspaceData()
        if (supabaseAuthClient.getSessionGeneration() !== opGeneration) {
          throw new StaleAuthOperationError()
        }
        pushToast({
          title: 'ZIP archive restored',
          description: `Restored ${result.documentsRestored} document(s), ${result.foldersRestored} folder(s), and skipped ${result.documentsSkipped} existing document(s).`,
          variant: 'success',
        })
        return result
      } catch (error) {
        handleApiFailure(error, 'ZIP archive restoration failed')
        throw error
      }
    },
    [handleApiFailure, pushToast, refreshWorkspaceData, runWithAuth],
  )

  const updateProfile = useCallback(
    async (updated: Omit<StudentProfile, 'avatarInitials'>) => {
      if (isApiMode) {
        try {
          const saved = await runWithAuth((token) =>
            docbackApi.updateProfile(token, {
              fullName: updated.fullName,
              educationLevel: updated.educationLevel,
              institution: updated.institution,
              academicYear: updated.academicYear,
              studentIdLabel: updated.studentIdLabel,
            }),
          )
          const mapped = mapBackendProfile(saved)
          setProfile(mapped.profile)
          pushToast({
            title: 'Profile updated',
            description: 'Student profile saved to backend.',
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update profile')
        }
        return
      }

      setProfile({
        ...updated,
        avatarInitials: createInitials(updated.fullName),
      })
      pushToast({
        title: 'Profile updated',
        description: 'Student profile changes saved locally.',
        variant: 'success',
      })
    },
    [handleApiFailure, pushToast, runWithAuth],
  )

  const updateNotificationPrefs = useCallback(
    async (prefs: NotificationPreferences) => {
      if (isApiMode) {
        try {
          const saved = await runWithAuth((token) =>
            docbackApi.updateProfile(token, {
              fullName: profile.fullName || 'DocBack Student',
              educationLevel: profile.educationLevel,
              institution: profile.institution,
              academicYear: profile.academicYear,
              studentIdLabel: profile.studentIdLabel,
              notificationPreferences: { ...prefs },
            }),
          )
          const mapped = mapBackendProfile(saved)
          setNotificationPrefs(mapped.prefs)
          pushToast({
            title: 'Preferences updated',
            description: 'Notification settings saved to backend.',
            variant: 'success',
          })
        } catch (error) {
          handleApiFailure(error, 'Failed to update notification settings')
        }
        return
      }

      setNotificationPrefs(prefs)
      pushToast({
        title: 'Preferences updated',
        description: 'Notification settings saved to local demo state.',
        variant: 'success',
      })
    },
    [
      handleApiFailure,
      profile.academicYear,
      profile.educationLevel,
      profile.fullName,
      profile.institution,
      profile.studentIdLabel,
      pushToast,
      runWithAuth,
    ],
  )

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  const resetDemoWorkspace = useCallback(() => {
    if (isApiMode) {
      void refreshWorkspaceData()
      pushToast({
        title: 'Workspace refreshed',
        description: 'Reloaded live workspace data from the backend API.',
        variant: 'default',
      })
      return
    }
    storageService.resetDemoData()
    setDocuments(INITIAL_DOCUMENTS)
    setFolders(INITIAL_FOLDERS)
    setCategories(storageService.getCategories())
    setTags(storageService.getTags())
    setReminders(INITIAL_REMINDERS)
    setBackups(INITIAL_BACKUPS)
    setProfile(INITIAL_PROFILE)
    setNotificationPrefs(INITIAL_NOTIFICATION_PREFS)
    setNotifications(INITIAL_NOTIFICATIONS)
    setActivityLogs(INITIAL_ACTIVITY_LOGS)
    pushToast({
      title: 'Demo workspace reset',
      description: 'Restored default sample student documents, folders, and reminders.',
      variant: 'default',
    })
  }, [pushToast, refreshWorkspaceData])

  const value = useMemo<AppStateContextValue>(
    () => ({
      dataMode: appEnv.dataMode,
      isAuthenticated,
      isLoadingData,
      isWakingBackend,
      dataError,
      documents,
      folders,
      categories,
      tags,
      reminders,
      backups,
      profile,
      notificationPrefs,
      notifications,
      activityLogs,
      globalSearch,
      toasts,
      setGlobalSearch,
      pushToast,
      dismissToast,
      refreshWorkspaceData,
      loginDemo,
      registerDemo,
      loginApi,
      registerApi,
      loginWithGoogleApi,
      completeGoogleOAuthApi,
      logoutDemo,
      authProvider,
      hasRecentReauth,
      reauthenticateWithGoogle,
      deleteAccount,
      addDocument,
      updateDocument,
      renameDocument,
      moveDocument,
      setDocumentTags,
      deleteDocument,
      simulateDownloadDocument,
      getDocumentSignedUrl,
      createFolder,
      renameFolder,
      deleteFolder,
      createCategory,
      deleteCategory,
      createTag,
      updateTag,
      deleteTag,
      addReminder,
      updateReminder,
      toggleReminderCompleted,
      deleteReminder,
      createSimulatedBackup,
      simulateDownloadBackup,
      deleteBackup,
      simulateRestoreBackup,
      validateBackupArchive,
      restoreBackupArchive,
      restoreBackupFromZipFile,
      updateProfile,
      updateNotificationPrefs,
      markAllNotificationsRead,
      resetDemoWorkspace,
    }),
    [
      isAuthenticated,
      isLoadingData,
      isWakingBackend,
      dataError,
      documents,
      folders,
      categories,
      tags,
      reminders,
      backups,
      profile,
      notificationPrefs,
      notifications,
      activityLogs,
      globalSearch,
      toasts,
      pushToast,
      dismissToast,
      refreshWorkspaceData,
      loginDemo,
      registerDemo,
      loginApi,
      registerApi,
      loginWithGoogleApi,
      completeGoogleOAuthApi,
      logoutDemo,
      authProvider,
      hasRecentReauth,
      reauthenticateWithGoogle,
      deleteAccount,
      addDocument,
      updateDocument,
      renameDocument,
      moveDocument,
      setDocumentTags,
      deleteDocument,
      simulateDownloadDocument,
      getDocumentSignedUrl,
      createFolder,
      renameFolder,
      deleteFolder,
      createCategory,
      deleteCategory,
      createTag,
      updateTag,
      deleteTag,
      addReminder,
      updateReminder,
      toggleReminderCompleted,
      deleteReminder,
      createSimulatedBackup,
      simulateDownloadBackup,
      deleteBackup,
      simulateRestoreBackup,
      validateBackupArchive,
      restoreBackupArchive,
      restoreBackupFromZipFile,
      updateProfile,
      updateNotificationPrefs,
      markAllNotificationsRead,
      resetDemoWorkspace,
    ],
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}
