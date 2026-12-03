export type DocumentCategory =
  | 'Academic'
  | 'Identity'
  | 'Certificates'
  | 'Career'
  | 'Financial'
  | 'Others'

export type DocumentFileType = 'PDF' | 'JPG' | 'JPEG' | 'PNG'

export interface DocumentItem {
  id: string
  title: string
  fileName: string
  fileType: DocumentFileType
  fileSizeBytes: number
  category: DocumentCategory
  folderId: string | null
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

export type BackupStatus = 'Completed (Simulated)' | 'Restored (Simulated)'

export interface BackupRecord {
  id: string
  name: string
  createdAt: string
  documentCount: number
  folderCount: number
  totalSizeBytes: number
  status: BackupStatus
  format: 'ZIP Archive (Demo)'
}

export interface StudentProfile {
  fullName: string
  email: string
  educationLevel: 'High School' | 'Undergraduate' | 'Postgraduate' | 'Doctoral'
  institution: string
  academicYear: string
  studentIdLabel: string
  avatarInitials: string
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

export interface SortOption {
  field: 'name' | 'date' | 'size'
  direction: 'asc' | 'desc'
}
