import type { DocumentCategory, DocumentFileType, ReminderType } from '@/types'

/**
 * Configurable upload limit in megabytes.
 * Adjust here or override via environment config when backend API is connected.
 */
export const MAX_UPLOAD_SIZE_MB = 20
export const MAX_UPLOAD_SIZE_BYTES = MAX_UPLOAD_SIZE_MB * 1024 * 1024

export const ACCEPTED_FILE_TYPES: DocumentFileType[] = ['PDF', 'JPG', 'JPEG', 'PNG']

export const ACCEPTED_MIME_TYPES: Record<string, DocumentFileType> = {
  'application/pdf': 'PDF',
  'image/jpeg': 'JPEG',
  'image/jpg': 'JPG',
  'image/png': 'PNG',
}

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  'Academic',
  'Identity',
  'Certificates',
  'Career',
  'Financial',
  'Others',
]

export const REMINDER_TYPES: ReminderType[] = [
  'Exam & Academic',
  'Document Renewal',
  'Scholarship & Aid',
  'Career & Internship',
  'Fee Deadline',
  'General',
]

export const EDUCATION_LEVELS = [
  'High School',
  'Undergraduate',
  'Postgraduate',
  'Doctoral',
] as const

export const STORAGE_QUOTA_BYTES = 2 * 1024 * 1024 * 1024 // 2 GB student vault quota (demo)

export const CATEGORY_DESCRIPTIONS: Record<DocumentCategory, string> = {
  Academic: 'Marksheets, transcripts, admit cards, and semester grade reports.',
  Identity: 'University ID cards, library passes, and neutral verification records.',
  Certificates: 'Course completions, hackathon awards, and merit certificates.',
  Career: 'Resumes, CVs, internship offer letters, and recommendation letters.',
  Financial: 'Tuition receipts, scholarship letters, and hostel fee statements.',
  Others: 'Miscellaneous academic forms, schedules, and personal reference files.',
}
