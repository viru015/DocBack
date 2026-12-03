import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  INITIAL_BACKUPS,
  INITIAL_DOCUMENTS,
  INITIAL_FOLDERS,
  INITIAL_NOTIFICATION_PREFS,
  INITIAL_NOTIFICATIONS,
  INITIAL_PROFILE,
  INITIAL_REMINDERS,
} from '@/mock/data'
import { storageService } from '@/services/storageService'
import type {
  AppNotification,
  BackupRecord,
  DocumentCategory,
  DocumentFileType,
  DocumentItem,
  FolderItem,
  NotificationPreferences,
  ReminderItem,
  ReminderType,
  StudentProfile,
} from '@/types'
import { createInitials } from '@/utils/formatters'

export interface ToastMessage {
  id: string
  title: string
  description?: string
  variant: 'default' | 'success' | 'warning' | 'destructive'
}

export interface AddDocumentInput {
  title: string
  fileName: string
  fileType: DocumentFileType
  fileSizeBytes: number
  category: DocumentCategory
  folderId: string | null
  issueDate?: string
  expiryDate?: string
  description?: string
  localPreviewUrl?: string
}

export interface UpdateDocumentInput {
  title: string
  category: DocumentCategory
  folderId: string | null
  issueDate?: string
  expiryDate?: string
  description?: string
}

export interface AddReminderInput {
  title: string
  type: ReminderType
  dueAt: string
  linkedDocumentId: string | null
  notes?: string
}

interface AppStateContextValue {
  isAuthenticated: boolean
  documents: DocumentItem[]
  folders: FolderItem[]
  reminders: ReminderItem[]
  backups: BackupRecord[]
  profile: StudentProfile
  notificationPrefs: NotificationPreferences
  notifications: AppNotification[]
  globalSearch: string
  toasts: ToastMessage[]
  setGlobalSearch: (value: string) => void
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: string) => void

  // Demo Auth Actions
  loginDemo: (email?: string) => void
  registerDemo: (name: string, email: string) => void
  logoutDemo: () => void

  // Document Actions
  addDocument: (input: AddDocumentInput) => DocumentItem
  updateDocument: (id: string, input: UpdateDocumentInput) => void
  renameDocument: (id: string, newTitle: string) => void
  moveDocument: (id: string, folderId: string | null) => void
  deleteDocument: (id: string) => void
  simulateDownloadDocument: (doc: DocumentItem) => void

  // Folder Actions
  createFolder: (name: string, description?: string, color?: FolderItem['color']) => FolderItem
  renameFolder: (id: string, newName: string) => void
  deleteFolder: (id: string) => void

  // Reminder Actions
  addReminder: (input: AddReminderInput) => ReminderItem
  toggleReminderCompleted: (id: string) => void
  deleteReminder: (id: string) => void

  // Backup Actions (Simulated)
  createSimulatedBackup: (customName?: string) => BackupRecord
  simulateDownloadBackup: (backup: BackupRecord) => void
  simulateRestoreBackup: (backup: BackupRecord) => void

  // Profile & Settings
  updateProfile: (updated: Omit<StudentProfile, 'avatarInitials'>) => void
  updateNotificationPrefs: (prefs: NotificationPreferences) => void
  markAllNotificationsRead: () => void
  resetDemoWorkspace: () => void
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined)

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() =>
    storageService.getDemoAuthenticated(),
  )
  const [documents, setDocuments] = useState<DocumentItem[]>(() => storageService.getDocuments())
  const [folders, setFolders] = useState<FolderItem[]>(() => storageService.getFolders())
  const [reminders, setReminders] = useState<ReminderItem[]>(() => storageService.getReminders())
  const [backups, setBackups] = useState<BackupRecord[]>(() => storageService.getBackups())
  const [profile, setProfile] = useState<StudentProfile>(() => storageService.getProfile())
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPreferences>(() =>
    storageService.getNotificationPrefs(),
  )
  const [notifications, setNotifications] = useState<AppNotification[]>(() =>
    storageService.getNotifications(),
  )
  const [globalSearch, setGlobalSearch] = useState('')
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  useEffect(() => {
    storageService.setDemoAuthenticated(isAuthenticated)
  }, [isAuthenticated])

  useEffect(() => {
    storageService.saveDocuments(documents)
  }, [documents])

  useEffect(() => {
    storageService.saveFolders(folders)
  }, [folders])

  useEffect(() => {
    storageService.saveReminders(reminders)
  }, [reminders])

  useEffect(() => {
    storageService.saveBackups(backups)
  }, [backups])

  useEffect(() => {
    storageService.saveProfile(profile)
  }, [profile])

  useEffect(() => {
    storageService.saveNotificationPrefs(notificationPrefs)
  }, [notificationPrefs])

  useEffect(() => {
    storageService.saveNotifications(notifications)
  }, [notifications])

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

  const logoutDemo = useCallback(() => {
    setIsAuthenticated(false)
    pushToast({
      title: 'Signed out',
      description: 'You have been logged out of the DocBack demo session.',
      variant: 'default',
    })
  }, [pushToast])

  const addDocument = useCallback(
    (input: AddDocumentInput): DocumentItem => {
      const now = new Date().toISOString()
      const created: DocumentItem = {
        id: `doc-${Date.now()}`,
        title: input.title.trim(),
        fileName: input.fileName,
        fileType: input.fileType,
        fileSizeBytes: input.fileSizeBytes,
        category: input.category,
        folderId: input.folderId,
        uploadDate: now,
        issueDate: input.issueDate || undefined,
        expiryDate: input.expiryDate || undefined,
        pages: input.fileType === 'PDF' ? 1 : undefined,
        description:
          input.description?.trim() ||
          'Uploaded in local browser simulation mode for Phase 1 frontend preview.',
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
            'This file was added via frontend simulation. Connect the Spring Boot API in Phase 2 for persistent cloud storage.',
        },
      }
      setDocuments((prev) => [created, ...prev])
      pushToast({
        title: 'Document added (Simulated Upload)',
        description: `"${created.title}" is now available in your local document library.`,
        variant: 'success',
      })
      return created
    },
    [pushToast],
  )

  const updateDocument = useCallback(
    (id: string, input: UpdateDocumentInput) => {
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
    [pushToast],
  )

  const renameDocument = useCallback(
    (id: string, newTitle: string) => {
      const trimmed = newTitle.trim()
      if (!trimmed) return
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === id ? { ...doc, title: trimmed } : doc)),
      )
      pushToast({
        title: 'Document renamed',
        description: `Renamed to "${trimmed}".`,
        variant: 'success',
      })
    },
    [pushToast],
  )

  const moveDocument = useCallback(
    (id: string, folderId: string | null) => {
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
    [folders, pushToast],
  )

  const deleteDocument = useCallback(
    (id: string) => {
      const target = documents.find((d) => d.id === id)
      setDocuments((prev) => prev.filter((doc) => doc.id !== id))
      setReminders((prev) =>
        prev.map((rem) =>
          rem.linkedDocumentId === id ? { ...rem, linkedDocumentId: null } : rem,
        ),
      )
      pushToast({
        title: 'Document deleted',
        description: target ? `"${target.title}" removed from demo library.` : undefined,
        variant: 'default',
      })
    },
    [documents, pushToast],
  )

  const simulateDownloadDocument = useCallback(
    (doc: DocumentItem) => {
      pushToast({
        title: 'Simulated download started',
        description: `Mock download for "${doc.fileName}" (Phase 1 frontend demo — no remote file transfer).`,
        variant: 'default',
      })
    },
    [pushToast],
  )

  const createFolder = useCallback(
    (name: string, description?: string, color: FolderItem['color'] = 'blue'): FolderItem => {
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
      pushToast({
        title: 'Folder created',
        description: `"${created.name}" is ready for your documents.`,
        variant: 'success',
      })
      return created
    },
    [pushToast],
  )

  const renameFolder = useCallback(
    (id: string, newName: string) => {
      const trimmed = newName.trim()
      if (!trimmed) return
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
    [pushToast],
  )

  const deleteFolder = useCallback(
    (id: string) => {
      const target = folders.find((f) => f.id === id)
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
    [folders, pushToast],
  )

  const addReminder = useCallback(
    (input: AddReminderInput): ReminderItem => {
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
      pushToast({
        title: 'Reminder created',
        description: `"${created.title}" added to your schedule.`,
        variant: 'success',
      })
      return created
    },
    [pushToast],
  )

  const toggleReminderCompleted = useCallback((id: string) => {
    setReminders((prev) =>
      prev.map((rem) => (rem.id === id ? { ...rem, completed: !rem.completed } : rem)),
    )
  }, [])

  const deleteReminder = useCallback(
    (id: string) => {
      setReminders((prev) => prev.filter((rem) => rem.id !== id))
      pushToast({
        title: 'Reminder deleted',
        variant: 'default',
      })
    },
    [pushToast],
  )

  const createSimulatedBackup = useCallback(
    (customName?: string): BackupRecord => {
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
      pushToast({
        title: 'Simulated backup recorded',
        description:
          'Frontend preview only — no real encrypted archive or server backup was created.',
        variant: 'warning',
      })
      return record
    },
    [documents, folders.length, pushToast],
  )

  const simulateDownloadBackup = useCallback(
    (backup: BackupRecord) => {
      pushToast({
        title: 'Backup download simulated',
        description: `Demo action for "${backup.name}". Real archive downloads require backend integration.`,
        variant: 'default',
      })
    },
    [pushToast],
  )

  const simulateRestoreBackup = useCallback(
    (backup: BackupRecord) => {
      setBackups((prev) =>
        prev.map((b) => (b.id === backup.id ? { ...b, status: 'Restored (Simulated)' } : b)),
      )
      pushToast({
        title: 'Simulated restore completed',
        description: `Demo restore previewed from "${backup.name}". Local workspace preserved.`,
        variant: 'warning',
      })
    },
    [pushToast],
  )

  const updateProfile = useCallback(
    (updated: Omit<StudentProfile, 'avatarInitials'>) => {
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
    [pushToast],
  )

  const updateNotificationPrefs = useCallback(
    (prefs: NotificationPreferences) => {
      setNotificationPrefs(prefs)
      pushToast({
        title: 'Preferences updated',
        description: 'Notification settings saved to local demo state.',
        variant: 'success',
      })
    },
    [pushToast],
  )

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  const resetDemoWorkspace = useCallback(() => {
    storageService.resetDemoData()
    setDocuments(INITIAL_DOCUMENTS)
    setFolders(INITIAL_FOLDERS)
    setReminders(INITIAL_REMINDERS)
    setBackups(INITIAL_BACKUPS)
    setProfile(INITIAL_PROFILE)
    setNotificationPrefs(INITIAL_NOTIFICATION_PREFS)
    setNotifications(INITIAL_NOTIFICATIONS)
    pushToast({
      title: 'Demo workspace reset',
      description: 'Restored default sample student documents, folders, and reminders.',
      variant: 'default',
    })
  }, [pushToast])

  const value = useMemo<AppStateContextValue>(
    () => ({
      isAuthenticated,
      documents,
      folders,
      reminders,
      backups,
      profile,
      notificationPrefs,
      notifications,
      globalSearch,
      toasts,
      setGlobalSearch,
      pushToast,
      dismissToast,
      loginDemo,
      registerDemo,
      logoutDemo,
      addDocument,
      updateDocument,
      renameDocument,
      moveDocument,
      deleteDocument,
      simulateDownloadDocument,
      createFolder,
      renameFolder,
      deleteFolder,
      addReminder,
      toggleReminderCompleted,
      deleteReminder,
      createSimulatedBackup,
      simulateDownloadBackup,
      simulateRestoreBackup,
      updateProfile,
      updateNotificationPrefs,
      markAllNotificationsRead,
      resetDemoWorkspace,
    }),
    [
      isAuthenticated,
      documents,
      folders,
      reminders,
      backups,
      profile,
      notificationPrefs,
      notifications,
      globalSearch,
      toasts,
      pushToast,
      dismissToast,
      loginDemo,
      registerDemo,
      logoutDemo,
      addDocument,
      updateDocument,
      renameDocument,
      moveDocument,
      deleteDocument,
      simulateDownloadDocument,
      createFolder,
      renameFolder,
      deleteFolder,
      addReminder,
      toggleReminderCompleted,
      deleteReminder,
      createSimulatedBackup,
      simulateDownloadBackup,
      simulateRestoreBackup,
      updateProfile,
      updateNotificationPrefs,
      markAllNotificationsRead,
      resetDemoWorkspace,
    ],
  )

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>
}

export function useAppState(): AppStateContextValue {
  const context = useContext(AppStateContext)
  if (!context) {
    throw new Error('useAppState must be used within an AppStateProvider')
  }
  return context
}
