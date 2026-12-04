import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  createInitials,
  formatBytes,
  getReminderStatus,
  getStorageUsagePercentage,
  resolveUniqueFileName,
  validateUploadFile,
} from './formatters.ts'

test('formatBytes formats sizes consistently', () => {
  assert.equal(formatBytes(0), '0 B')
  assert.equal(formatBytes(512), '512 B')
  assert.equal(formatBytes(1024), '1.0 KB')
  assert.equal(formatBytes(1048576), '1.0 MB')
})

test('resolveUniqueFileName appends counter on duplicate filenames', () => {
  const unique = resolveUniqueFileName('Notes.pdf', ['Resume.pdf'])
  assert.deepEqual(unique, { fileName: 'Notes.pdf', isDuplicate: false })

  const dup = resolveUniqueFileName('resume.pdf', ['Resume.pdf', 'Resume (2).pdf'])
  assert.deepEqual(dup, { fileName: 'resume (3).pdf', isDuplicate: true })
})

test('validateUploadFile rejects unsupported extensions, empty files, and >10MB files', () => {
  const validPdf = new File(['%PDF-1.4'], 'transcript.pdf', { type: 'application/pdf' })
  assert.equal(validateUploadFile(validPdf).valid, true)
  assert.equal(validateUploadFile(validPdf).fileType, 'PDF')

  const badType = new File(['hello'], 'notes.txt', { type: 'text/plain' })
  assert.equal(validateUploadFile(badType).valid, false)

  const emptyFile = new File([], 'empty.png', { type: 'image/png' })
  assert.equal(validateUploadFile(emptyFile).valid, false)

  const tooBig = { name: 'huge.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 } as File
  assert.equal(validateUploadFile(tooBig).valid, false)
})

test('getReminderStatus classifies upcoming, overdue, and completed accurately', () => {
  const now = new Date('2026-12-04T12:00:00Z')
  assert.equal(
    getReminderStatus(
      {
        id: '1',
        title: 'Done',
        type: 'General',
        dueAt: '2026-12-01T12:00:00Z',
        linkedDocumentId: null,
        completed: true,
      },
      now,
    ),
    'completed',
  )
  assert.equal(
    getReminderStatus(
      {
        id: '2',
        title: 'Late',
        type: 'General',
        dueAt: '2026-12-03T12:00:00Z',
        linkedDocumentId: null,
        completed: false,
      },
      now,
    ),
    'overdue',
  )
  assert.equal(
    getReminderStatus(
      {
        id: '3',
        title: 'Soon',
        type: 'General',
        dueAt: '2026-12-05T12:00:00Z',
        linkedDocumentId: null,
        completed: false,
      },
      now,
    ),
    'upcoming',
  )
})

test('getStorageUsagePercentage and createInitials handle boundaries', () => {
  assert.equal(getStorageUsagePercentage(0, 1000), 0)
  assert.equal(getStorageUsagePercentage(10, 10000), 1)
  assert.equal(getStorageUsagePercentage(2000, 1000), 100)
  assert.equal(createInitials('Aarav Mehta'), 'AM')
  assert.equal(createInitials(''), 'DB')
})
