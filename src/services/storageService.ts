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
import type {
  ActivityLogItem,
  AppNotification,
  BackupRecord,
  CategoryItem,
  DocumentItem,
  FolderItem,
  NotificationPreferences,
  ReminderItem,
  StudentProfile,
  TagItem,
  ThemeDirection,
  ThemeMode,
} from '@/types'
import { CATEGORY_DESCRIPTIONS, DOCUMENT_CATEGORIES } from '@/utils/constants'

const DEFAULT_CATEGORY_ITEMS: CategoryItem[] = DOCUMENT_CATEGORIES.map((name) => ({
  id: `sys-${name.toLowerCase()}`,
  name,
  slug: name.toLowerCase(),
  description: CATEGORY_DESCRIPTIONS[name],
  system: true,
}))

const STORAGE_KEYS = {
  THEME: 'docback_theme_v1',
  DIRECTION: 'docback_direction_v1',
  AUTH: 'docback_demo_auth_v1',
  SIDEBAR_COLLAPSED: 'docback_sidebar_collapsed_v1',
  DOCUMENTS: 'docback_documents_v1',
  FOLDERS: 'docback_folders_v1',
  CATEGORIES: 'docback_categories_v1',
  TAGS: 'docback_tags_v1',
  REMINDERS: 'docback_reminders_v1',
  BACKUPS: 'docback_backups_v1',
  PROFILE: 'docback_profile_v1',
  NOTIFICATION_PREFS: 'docback_notification_prefs_v1',
  NOTIFICATIONS: 'docback_notifications_v1',
  ACTIVITY_LOGS: 'docback_activity_logs_v1',
} as const

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota or private mode failures gracefully
  }
}

/**
 * Isolated storage service for Phase 1 frontend state.
 * Can be replaced with REST API client calls (Spring Boot + Supabase) in Phase 2.
 */
export const storageService = {
  getTheme(): ThemeMode {
    const saved = window.localStorage.getItem(STORAGE_KEYS.THEME)
    return saved === 'dark' ? 'dark' : 'light'
  },
  setTheme(theme: ThemeMode): void {
    try {
      window.localStorage.setItem(STORAGE_KEYS.THEME, theme)
    } catch {
      // ignore
    }
  },
  getDirection(): ThemeDirection {
    const saved = window.localStorage.getItem(STORAGE_KEYS.DIRECTION)
    if (saved === 'graphite' || saved === 'sandstone') return saved
    return 'archive'
  },
  setDirection(direction: ThemeDirection): void {
    try {
      window.localStorage.setItem(STORAGE_KEYS.DIRECTION, direction)
    } catch {
      // ignore
    }
  },

  getSidebarCollapsed(): boolean {
    return safeReadJson<boolean>(STORAGE_KEYS.SIDEBAR_COLLAPSED, false)
  },
  setSidebarCollapsed(collapsed: boolean): void {
    safeWriteJson(STORAGE_KEYS.SIDEBAR_COLLAPSED, collapsed)
  },

  getDemoAuthenticated(): boolean {
    return safeReadJson<boolean>(STORAGE_KEYS.AUTH, true)
  },
  setDemoAuthenticated(authenticated: boolean): void {
    safeWriteJson(STORAGE_KEYS.AUTH, authenticated)
  },

  getDocuments(): DocumentItem[] {
    return safeReadJson<DocumentItem[]>(STORAGE_KEYS.DOCUMENTS, INITIAL_DOCUMENTS)
  },
  saveDocuments(documents: DocumentItem[]): void {
    // Strip ephemeral blob URLs before serializing across reloads
    const serializable = documents.map(({ localPreviewUrl: _omit, ...rest }) => rest)
    safeWriteJson(STORAGE_KEYS.DOCUMENTS, serializable)
  },

  getFolders(): FolderItem[] {
    return safeReadJson<FolderItem[]>(STORAGE_KEYS.FOLDERS, INITIAL_FOLDERS)
  },
  saveFolders(folders: FolderItem[]): void {
    safeWriteJson(STORAGE_KEYS.FOLDERS, folders)
  },

  getCategories(): CategoryItem[] {
    return safeReadJson<CategoryItem[]>(STORAGE_KEYS.CATEGORIES, DEFAULT_CATEGORY_ITEMS)
  },
  saveCategories(categories: CategoryItem[]): void {
    safeWriteJson(STORAGE_KEYS.CATEGORIES, categories)
  },

  getTags(): TagItem[] {
    return safeReadJson<TagItem[]>(STORAGE_KEYS.TAGS, [])
  },
  saveTags(tags: TagItem[]): void {
    safeWriteJson(STORAGE_KEYS.TAGS, tags)
  },

  getReminders(): ReminderItem[] {
    return safeReadJson<ReminderItem[]>(STORAGE_KEYS.REMINDERS, INITIAL_REMINDERS)
  },
  saveReminders(reminders: ReminderItem[]): void {
    safeWriteJson(STORAGE_KEYS.REMINDERS, reminders)
  },

  getBackups(): BackupRecord[] {
    return safeReadJson<BackupRecord[]>(STORAGE_KEYS.BACKUPS, INITIAL_BACKUPS)
  },
  saveBackups(backups: BackupRecord[]): void {
    safeWriteJson(STORAGE_KEYS.BACKUPS, backups)
  },

  getProfile(): StudentProfile {
    return safeReadJson<StudentProfile>(STORAGE_KEYS.PROFILE, INITIAL_PROFILE)
  },
  saveProfile(profile: StudentProfile): void {
    safeWriteJson(STORAGE_KEYS.PROFILE, profile)
  },

  getNotificationPrefs(): NotificationPreferences {
    return safeReadJson<NotificationPreferences>(
      STORAGE_KEYS.NOTIFICATION_PREFS,
      INITIAL_NOTIFICATION_PREFS,
    )
  },
  saveNotificationPrefs(prefs: NotificationPreferences): void {
    safeWriteJson(STORAGE_KEYS.NOTIFICATION_PREFS, prefs)
  },

  getNotifications(): AppNotification[] {
    return safeReadJson<AppNotification[]>(STORAGE_KEYS.NOTIFICATIONS, INITIAL_NOTIFICATIONS)
  },
  saveNotifications(notifications: AppNotification[]): void {
    safeWriteJson(STORAGE_KEYS.NOTIFICATIONS, notifications)
  },

  getActivityLogs(): ActivityLogItem[] {
    return safeReadJson<ActivityLogItem[]>(STORAGE_KEYS.ACTIVITY_LOGS, INITIAL_ACTIVITY_LOGS)
  },
  saveActivityLogs(logs: ActivityLogItem[]): void {
    safeWriteJson(STORAGE_KEYS.ACTIVITY_LOGS, logs.slice(0, 50))
  },

  resetDemoData(): void {
    Object.values(STORAGE_KEYS).forEach((key) => {
      if (key !== STORAGE_KEYS.THEME) {
        window.localStorage.removeItem(key)
      }
    })
  },
}
