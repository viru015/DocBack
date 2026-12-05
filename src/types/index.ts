export type SystemDocumentCategory =
  | 'Academic'
  | 'Identity'
  | 'Certificates'
  | 'Career'
  | 'Financial'
  | 'Others'

export type DocumentCategory = SystemDocumentCategory | (string & {})

export interface CategoryItem {
  id: string
  name: string
  slug: string
  description?: string
  system: boolean
  documentCount?: number
}

export type TagColor = 'blue' | 'teal' | 'indigo' | 'amber' | 'slate'

export interface TagItem {
  id: string
  name: string
  color: TagColor
  documentCount?: number
  createdAt?: string
  updatedAt?: string
}

export type DocumentFileType = 'PDF' | 'JPG' | 'JPEG' | 'PNG'

export interface DocumentItem {
  id: string
  title: string
  fileName: string
  fileType: DocumentFileType
  fileSizeBytes: number
  category: DocumentCategory
  folderId: string | null
  tags?: TagItem[]
  uploadDate: string // ISO date string
  issueDate?: string
  expiryDate?: string
  pages?: number
  description?: string
  /** Optional local object URL for files uploaded in the current browser session */
  localPreviewUrl?: string
  /** Safe neutral mock preview lines for sample documents */
  mockPreviewSummary?: {
    issuer: string
    referenceCode: string
    statusLabel: string
    highlights: { label: string; value: string }[]
    notes: string
  }
}

export interface FolderItem {
  id: string
  name: string
  description?: string
  color: 'blue' | 'teal' | 'indigo' | 'amber' | 'slate'
  createdAt: string
  updatedAt: string
}

export type ReminderType =
  | 'Exam & Academic'
  | 'Document Renewal'
  | 'Scholarship & Aid'
  | 'Career & Internship'
  | 'Fee Deadline'
  | 'General'

export type ReminderStatus = 'upcoming' | 'overdue' | 'completed'

export interface ReminderItem {
  id: string
  title: string
  type: ReminderType
  dueAt: string // ISO datetime string
  linkedDocumentId: string | null
  completed: boolean
  notes?: string
}

export type BackupStatus =
  | 'Completed (Simulated)'
  | 'Restored (Simulated)'
  | 'completed'
  | 'processing'
  | 'failed'
  | 'restored'
  | 'Validated (Ready)'

export type RestoreConflictMode = 'SKIP' | 'FAIL'

export interface BackupRestoreSummary {
  backupId: string | null
  backupName: string
  manifestVersion: string
  conflictMode: RestoreConflictMode
  categoriesRestored: number
  categoriesSkipped: number
  foldersRestored: number
  foldersSkipped: number
  tagsRestored?: number
  tagsSkipped?: number
  documentsRestored: number
  documentsSkipped: number
  bytesRestored: number
  skippedDocumentTitles: string[]
  restoredAt: string
}

export interface BackupRecord {
  id: string
  name: string
  createdAt: string
  documentCount: number
  folderCount: number
  totalSizeBytes: number
  status: BackupStatus
  format: string
  errorMessage?: string
}

export interface StudentProfile {
  fullName: string
  email: string
  educationLevel: 'High School' | 'Undergraduate' | 'Postgraduate' | 'Doctoral'
  institution: string
  academicYear: string
  studentIdLabel: string
  avatarInitials: string
  storageQuotaBytes?: number
}

export interface NotificationPreferences {
  expiryAlerts: boolean
  reminderEmails: boolean
  backupSummaries: boolean
  securityNotices: boolean
}

export interface AppNotification {
  id: string
  title: string
  message: string
  timestamp: string
  read: boolean
  linkTo?: string
}

export type ThemeMode = 'dark' | 'light'

export type ThemeDirection = 'archive' | 'graphite' | 'sandstone'

export type DataMode = 'mock' | 'api'

export type ActivityEntityType =
  | 'profile'
  | 'folder'
  | 'category'
  | 'tag'
  | 'document'
  | 'reminder'
  | 'backup'
  | 'auth'

export interface ActivityLogItem {
  id: string
  entityType: ActivityEntityType
  entityId?: string
  action: string
  summary: string
  timestamp: string
}

export interface SortOption {
  field: 'name' | 'date' | 'size'
  direction: 'asc' | 'desc'
}
