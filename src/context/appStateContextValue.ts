import { createContext } from 'react'
import type { AuthProviderKind } from '@/services/supabaseAuthClient'
import type {
  ActivityLogItem,
  AppNotification,
  BackupRecord,
  BackupRestoreSummary,
  CategoryItem,
  DataMode,
  DocumentCategory,
  DocumentFileType,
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
  tagIds?: string[]
  localPreviewUrl?: string
  rawFile?: File
}

export interface UpdateDocumentInput {
  title: string
  category: DocumentCategory
  folderId: string | null
  issueDate?: string
  expiryDate?: string
  description?: string
  tagIds?: string[]
}

export interface AddReminderInput {
  title: string
  type: ReminderType
  dueAt: string
  linkedDocumentId: string | null
  notes?: string
}

export interface UpdateReminderInput {
  title: string
  type: ReminderType
  dueAt: string
  linkedDocumentId: string | null
  notes?: string
}

export interface AppStateContextValue {
  dataMode: DataMode
  isAuthenticated: boolean
  isLoadingData: boolean
  isWakingBackend: boolean
  dataError: string | null
  documents: DocumentItem[]
  folders: FolderItem[]
  categories: CategoryItem[]
  tags: TagItem[]
  reminders: ReminderItem[]
  backups: BackupRecord[]
  profile: StudentProfile
  notificationPrefs: NotificationPreferences
  notifications: AppNotification[]
  activityLogs: ActivityLogItem[]
  globalSearch: string
  toasts: ToastMessage[]
  setGlobalSearch: (value: string) => void
  pushToast: (toast: Omit<ToastMessage, 'id'>) => void
  dismissToast: (id: string) => void
  refreshWorkspaceData: () => Promise<void>

  // Auth Actions
  loginDemo: (email?: string) => void
  registerDemo: (name: string, email: string) => void
  loginApi: (email: string, password: string) => Promise<void>
  registerApi: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<{ requiresEmailConfirmation: boolean }>
  loginWithGoogleApi: () => Promise<void>
  completeGoogleOAuthApi: (callbackUrl: string) => Promise<string>
  logoutDemo: () => void
  authProvider: AuthProviderKind
  hasRecentReauth: boolean
  reauthenticateWithGoogle: () => Promise<void>
  deleteAccount: (options?: { password?: string }) => Promise<void>

  // Document Actions
  addDocument: (input: AddDocumentInput) => Promise<DocumentItem>
  updateDocument: (id: string, input: UpdateDocumentInput) => Promise<void>
  renameDocument: (id: string, newTitle: string) => Promise<void>
  moveDocument: (id: string, folderId: string | null) => Promise<void>
  setDocumentTags: (id: string, tagIds: string[]) => Promise<void>
  deleteDocument: (id: string) => Promise<void>
  simulateDownloadDocument: (doc: DocumentItem) => Promise<void>
  getDocumentSignedUrl: (docId: string) => Promise<string | null>

  // Folder & Category Actions
  createFolder: (
    name: string,
    description?: string,
    color?: FolderItem['color'],
  ) => Promise<FolderItem>
  renameFolder: (id: string, newName: string) => Promise<void>
  deleteFolder: (id: string) => Promise<void>
  createCategory: (name: string, description?: string) => Promise<CategoryItem>
  deleteCategory: (id: string) => Promise<void>

  // Tag Actions
  createTag: (name: string, color?: TagColor) => Promise<TagItem>
  updateTag: (id: string, input: { name?: string; color?: TagColor }) => Promise<void>
  deleteTag: (id: string) => Promise<void>

  // Reminder Actions
  addReminder: (input: AddReminderInput) => Promise<ReminderItem>
  updateReminder: (id: string, input: UpdateReminderInput) => Promise<void>
  toggleReminderCompleted: (id: string) => Promise<void>
  deleteReminder: (id: string) => Promise<void>

  // Backup Actions (API or Simulated)
  createSimulatedBackup: (customName?: string) => Promise<BackupRecord>
  simulateDownloadBackup: (backup: BackupRecord) => Promise<void>
  deleteBackup: (backup: BackupRecord) => Promise<void>
  simulateRestoreBackup: (backup: BackupRecord) => Promise<void>
  validateBackupArchive: (backup: BackupRecord) => Promise<number>
  restoreBackupArchive: (
    backup: BackupRecord,
    onConflict?: RestoreConflictMode,
  ) => Promise<BackupRestoreSummary>
  restoreBackupFromZipFile: (
    file: File,
    onConflict?: RestoreConflictMode,
  ) => Promise<BackupRestoreSummary>

  // Profile & Settings
  updateProfile: (updated: Omit<StudentProfile, 'avatarInitials'>) => Promise<void>
  updateNotificationPrefs: (prefs: NotificationPreferences) => Promise<void>
  markAllNotificationsRead: () => void
  resetDemoWorkspace: () => void
}

export const AppStateContext = createContext<AppStateContextValue | undefined>(undefined)
