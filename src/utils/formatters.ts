import { ACCEPTED_MIME_TYPES, MAX_UPLOAD_SIZE_BYTES, MAX_UPLOAD_SIZE_MB } from './constants.ts'
import type { DocumentFileType, ReminderItem, ReminderStatus } from '@/types'

export function formatBytes(bytes: number, decimals = 1): string {
  if (bytes <= 0) return '0 B'
  const k = 1024
  const dm = decimals < 0 ? 0 : decimals
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1)
  const value = bytes / Math.pow(k, i)
  return `${value.toFixed(i === 0 ? 0 : dm)} ${sizes[i]}`
}

export function formatDate(dateString?: string): string {
  if (!dateString) return 'Not set'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(date)
}

export function formatDateTime(dateString?: string): string {
  if (!dateString) return 'Not set'
  const date = new Date(dateString)
  if (Number.isNaN(date.getTime())) return 'Invalid date'
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)
}

export function getReminderStatus(reminder: ReminderItem, now = new Date()): ReminderStatus {
  if (reminder.completed) return 'completed'
  const due = new Date(reminder.dueAt)
  if (due.getTime() < now.getTime()) return 'overdue'
  return 'upcoming'
}

export function getRelativeDueLabel(dueAt: string, completed: boolean, now = new Date()): string {
  if (completed) return 'Completed'
  const due = new Date(dueAt)
  const diffMs = due.getTime() - now.getTime()
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24))

  if (diffMs < 0) {
    const overdueDays = Math.abs(diffDays)
    if (overdueDays === 0) return 'Overdue today'
    return overdueDays === 1 ? 'Overdue by 1 day' : `Overdue by ${overdueDays} days`
  }

  if (diffDays === 0) return 'Due today'
  if (diffDays === 1) return 'Due tomorrow'
  return `In ${diffDays} days`
}

export interface FileValidationResult {
  valid: boolean
  fileType?: DocumentFileType
  error?: string
}

export function validateUploadFile(file: File): FileValidationResult {
  const ext = file.name.split('.').pop()?.toUpperCase()
  const mimeMapped = ACCEPTED_MIME_TYPES[file.type.toLowerCase()]
  let detectedType: DocumentFileType | undefined = mimeMapped

  if (!detectedType && (ext === 'PDF' || ext === 'JPG' || ext === 'JPEG' || ext === 'PNG')) {
    detectedType = ext
  }

  if (!detectedType) {
    return {
      valid: false,
      error: `Unsupported file type "${file.name}". Please choose a PDF, JPG, JPEG, or PNG file.`,
    }
  }

  if (file.size > MAX_UPLOAD_SIZE_BYTES) {
    return {
      valid: false,
      error: `File exceeds the ${MAX_UPLOAD_SIZE_MB} MB limit (${formatBytes(file.size)} selected).`,
    }
  }

  if (file.size === 0) {
    return {
      valid: false,
      error: 'The selected file is empty (0 B).',
    }
  }

  return { valid: true, fileType: detectedType }
}

export function createInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'DB'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase()
}

export function getStorageUsagePercentage(usedBytes: number, quotaBytes: number): number {
  if (usedBytes <= 0 || quotaBytes <= 0) return 0
  return Math.min(100, Math.max(1, Math.round((usedBytes / quotaBytes) * 100)))
}

export function resolveUniqueFileName(
  desiredName: string,
  existingNames: string[],
): { fileName: string; isDuplicate: boolean } {
  const lowerExisting = new Set(existingNames.map((n) => n.trim().toLowerCase()))
  const normalized = desiredName.trim()
  if (!lowerExisting.has(normalized.toLowerCase())) {
    return { fileName: normalized, isDuplicate: false }
  }

  const lastDot = normalized.lastIndexOf('.')
  const base = lastDot > 0 ? normalized.slice(0, lastDot) : normalized
  const ext = lastDot > 0 ? normalized.slice(lastDot) : ''

  let counter = 2
  while (lowerExisting.has(`${base} (${counter})${ext}`.toLowerCase())) {
    counter += 1
  }
  return { fileName: `${base} (${counter})${ext}`, isDuplicate: true }
}

export function relTime(dateString?: string, nowMs = Date.now()): string {
  if (!dateString) return 'recently'
  const t = new Date(dateString).getTime()
  if (Number.isNaN(t)) return 'recently'
  const diff = nowMs - t
  const m = Math.round(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`
  const d = Math.round(h / 24)
  if (d === 1) return 'yesterday'
  if (d < 7) return `${d} days ago`
  return formatDate(dateString)
}

export function dayLabel(dateString: string, now = new Date()): string {
  const d = new Date(dateString)
  if (Number.isNaN(d.getTime())) return 'Unknown date'
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((startToday - start) / 86400000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 7) return d.toLocaleDateString('en-GB', { weekday: 'long' })
  return formatDate(dateString)
}

export type DueTone = 'danger' | 'warning' | 'primary' | 'neutral'

export function dueInfo(
  dueAt: string,
  now = new Date(),
): { label: string; tone: DueTone; days: number } {
  const due = new Date(dueAt)
  if (Number.isNaN(due.getTime())) {
    return { label: 'Unknown due date', tone: 'neutral', days: 0 }
  }
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startDue = new Date(due.getFullYear(), due.getMonth(), due.getDate()).getTime()
  const days = Math.round((startDue - startToday) / 86400000)
  const hh = String(due.getHours()).padStart(2, '0')
  const mm = String(due.getMinutes()).padStart(2, '0')

  if (days < 0) {
    return {
      label: days === -1 ? '1 day overdue' : `${-days} days overdue`,
      tone: 'danger',
      days,
    }
  }
  if (days === 0) return { label: `Today, ${hh}:${mm}`, tone: 'warning', days }
  if (days === 1) return { label: 'Tomorrow', tone: 'primary', days }
  if (days <= 30) return { label: `In ${days} days`, tone: 'neutral', days }
  return { label: formatDate(dueAt), tone: 'neutral', days }
}
