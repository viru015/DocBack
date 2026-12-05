import { DEFAULT_BACKUP_OPERATION_TIMEOUT_MS, apiRequest } from './apiClient.ts'

export interface BackendPagedResponse<T> {
  items: T[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface BackendProfile {
  id: string
  fullName: string
  email: string | null
  educationLevel: 'High School' | 'Undergraduate' | 'Postgraduate' | 'Doctoral'
  institution: string | null
  academicYear: string | null
  studentIdLabel: string | null
  storageQuotaBytes: number
  storageUsedBytes: number
  notificationPreferences: Record<string, boolean>
  updatedAt: string
}

export interface BackendFolder {
  id: string
  parentFolderId: string | null
  name: string
  description: string | null
  color: 'blue' | 'teal' | 'indigo' | 'amber' | 'slate'
  documentCount: number
  createdAt: string
  updatedAt: string
}

export interface BackendCategory {
  id: string
  name: string
  slug: string
  description: string | null
  system: boolean
  documentCount: number
  createdAt: string
}

export interface BackendTag {
  id: string
  name: string
  color: 'blue' | 'teal' | 'indigo' | 'amber' | 'slate'
  documentCount: number
  createdAt: string
  updatedAt: string
}

export interface BackendTagSummary {
  id: string
  name: string
  color: 'blue' | 'teal' | 'indigo' | 'amber' | 'slate'
}

export interface BackendDocument {
  id: string
  folderId: string | null
  folderName: string | null
  categoryId: string
  categoryName: string
  title: string
  fileName: string
  fileType: 'PDF' | 'JPG' | 'JPEG' | 'PNG'
  mimeType: string
  fileSizeBytes: number
  pageCount: number | null
  issueDate: string | null
  expiryDate: string | null
  description: string | null
  archived: boolean
  tags?: BackendTagSummary[]
  uploadedAt: string
  updatedAt: string
}

export interface BackendSignedDownload {
  signedUrl: string
  expiresInSeconds: number
  expiresAt: string
  fileName: string
}

export interface BackendReminder {
  id: string
  documentId: string | null
  documentTitle: string | null
  title: string
  reminderType: string
  dueAt: string
  completed: boolean
  completedAt: string | null
  notes: string | null
  createdAt: string
  updatedAt: string
}

export interface BackendBackupRecord {
  id: string
  name: string
  status: string
  format: string
  documentCount: number
  folderCount: number
  totalSizeBytes: number
  errorMessage: string | null
  completedAt: string | null
  createdAt: string
}

export interface BackendBackupRestoreValidation {
  backupId: string
  manifestVersion: string
  fileCount: number
  fileEntries: string[]
  valid: boolean
}

export interface BackendBackupRestoreResponse {
  backupId: string | null
  backupName: string
  manifestVersion: string
  conflictMode: 'SKIP' | 'FAIL'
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

export interface BackendActivityLog {
  id: string
  entityType: string
  entityId: string | null
  action: string
  metadata: Record<string, unknown>
  createdAt: string
}

export function createDocbackApi(requestImpl: typeof apiRequest = apiRequest) {
  return {
    checkHealth(): Promise<{ status: string; service: string; timestamp: string }> {
      return requestImpl('/api/health')
    },

  getProfile(token: string): Promise<BackendProfile> {
    return requestImpl('/api/profile', { token })
  },
    updateProfile(
      token: string,
      payload: {
        fullName: string
        educationLevel: string
        institution?: string
        academicYear?: string
        studentIdLabel?: string
        notificationPreferences?: Record<string, boolean>
      },
    ): Promise<BackendProfile> {
      return requestImpl('/api/profile', { method: 'PUT', token, body: payload })
    },
    deleteProfile(token: string): Promise<void> {
      return requestImpl('/api/profile', { method: 'DELETE', token })
    },

  listDocuments(
    token: string,
    params: {
      search?: string
      categoryId?: string
      folderId?: string
      tagId?: string
      unfiledOnly?: boolean
      sortBy?: 'name' | 'date' | 'size'
      sortDir?: 'asc' | 'desc'
      page?: number
      size?: number
    } = {},
  ): Promise<BackendPagedResponse<BackendDocument>> {
    const q = new URLSearchParams()
    if (params.search) q.set('search', params.search)
    if (params.categoryId) q.set('categoryId', params.categoryId)
    if (params.folderId) q.set('folderId', params.folderId)
    if (params.tagId) q.set('tagId', params.tagId)
    if (params.unfiledOnly) q.set('unfiledOnly', 'true')
    if (params.sortBy) q.set('sortBy', params.sortBy)
    if (params.sortDir) q.set('sortDir', params.sortDir)
    if (params.page !== undefined) q.set('page', String(params.page))
    if (params.size !== undefined) q.set('size', String(params.size))
    const suffix = q.toString() ? `?${q.toString()}` : ''
    return requestImpl(`/api/documents${suffix}`, { token })
  },

  uploadDocument(
    token: string,
    payload: {
      file: File
      title: string
      categoryId: string
      folderId?: string | null
      issueDate?: string
      expiryDate?: string
      description?: string
      tagIds?: string[]
    },
  ): Promise<BackendDocument> {
    const formData = new FormData()
    formData.append('file', payload.file)
    formData.append('title', payload.title)
    formData.append('categoryId', payload.categoryId)
    if (payload.folderId) formData.append('folderId', payload.folderId)
    if (payload.issueDate) formData.append('issueDate', payload.issueDate)
    if (payload.expiryDate) formData.append('expiryDate', payload.expiryDate)
    if (payload.description) formData.append('description', payload.description)
    if (payload.tagIds && payload.tagIds.length > 0) {
      payload.tagIds.forEach((tagId) => formData.append('tagIds', tagId))
    }

    return requestImpl('/api/documents', {
      method: 'POST',
      token,
      body: formData,
      isMultipart: true,
    })
  },

  getDocument(token: string, id: string): Promise<BackendDocument> {
    return requestImpl(`/api/documents/${encodeURIComponent(id)}`, { token })
  },

  updateDocument(
    token: string,
    id: string,
    payload: Record<string, unknown>,
  ): Promise<BackendDocument> {
    return requestImpl(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    })
  },

  deleteDocument(token: string, id: string): Promise<void> {
    return requestImpl(`/api/documents/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    })
  },

  createDownloadLink(token: string, id: string): Promise<BackendSignedDownload> {
    return requestImpl(`/api/documents/${encodeURIComponent(id)}/download`, {
      method: 'POST',
      token,
    })
  },

  listFolders(token: string): Promise<BackendFolder[]> {
    return requestImpl('/api/folders', { token })
  },
  createFolder(
    token: string,
    payload: { name: string; description?: string; color?: string; parentFolderId?: string | null },
  ): Promise<BackendFolder> {
    return requestImpl('/api/folders', { method: 'POST', token, body: payload })
  },
  updateFolder(
    token: string,
    id: string,
    payload: Record<string, unknown>,
  ): Promise<BackendFolder> {
    return requestImpl(`/api/folders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    })
  },
  deleteFolder(token: string, id: string): Promise<void> {
    return requestImpl(`/api/folders/${encodeURIComponent(id)}`, { method: 'DELETE', token })
  },

  listCategories(token: string): Promise<BackendCategory[]> {
    return requestImpl('/api/categories', { token })
  },
  createCategory(
    token: string,
    payload: { name: string; description?: string },
  ): Promise<BackendCategory> {
    return requestImpl('/api/categories', { method: 'POST', token, body: payload })
  },
  deleteCategory(token: string, id: string): Promise<void> {
    return requestImpl(`/api/categories/${encodeURIComponent(id)}`, { method: 'DELETE', token })
  },

  listTags(token: string): Promise<BackendTag[]> {
    return requestImpl('/api/tags', { token })
  },
  createTag(
    token: string,
    payload: { name: string; color?: string },
  ): Promise<BackendTag> {
    return requestImpl('/api/tags', { method: 'POST', token, body: payload })
  },
  updateTag(
    token: string,
    id: string,
    payload: { name?: string; color?: string },
  ): Promise<BackendTag> {
    return requestImpl(`/api/tags/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    })
  },
  deleteTag(token: string, id: string): Promise<void> {
    return requestImpl(`/api/tags/${encodeURIComponent(id)}`, { method: 'DELETE', token })
  },
  attachDocumentTag(token: string, documentId: string, tagId: string): Promise<BackendDocument> {
    return requestImpl(
      `/api/documents/${encodeURIComponent(documentId)}/tags/${encodeURIComponent(tagId)}`,
      { method: 'POST', token },
    )
  },
  detachDocumentTag(token: string, documentId: string, tagId: string): Promise<BackendDocument> {
    return requestImpl(
      `/api/documents/${encodeURIComponent(documentId)}/tags/${encodeURIComponent(tagId)}`,
      { method: 'DELETE', token },
    )
  },
  replaceDocumentTags(
    token: string,
    documentId: string,
    tagIds: string[],
  ): Promise<BackendDocument> {
    return requestImpl(`/api/documents/${encodeURIComponent(documentId)}/tags`, {
      method: 'PUT',
      token,
      body: { tagIds },
    })
  },

  listReminders(token: string): Promise<BackendReminder[]> {
    return requestImpl('/api/reminders', { token })
  },
  createReminder(
    token: string,
    payload: {
      title: string
      reminderType: string
      dueAt: string
      documentId?: string | null
      notes?: string
    },
  ): Promise<BackendReminder> {
    return requestImpl('/api/reminders', { method: 'POST', token, body: payload })
  },
  updateReminder(
    token: string,
    id: string,
    payload: Record<string, unknown>,
  ): Promise<BackendReminder> {
    return requestImpl(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      token,
      body: payload,
    })
  },
  deleteReminder(token: string, id: string): Promise<void> {
    return requestImpl(`/api/reminders/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    })
  },

  listBackups(token: string): Promise<BackendBackupRecord[]> {
    return requestImpl('/api/backups', { token })
  },
  createBackup(token: string, name?: string): Promise<BackendBackupRecord> {
    return requestImpl('/api/backups', {
      method: 'POST',
      token,
      body: name ? { name } : {},
      timeoutMs: DEFAULT_BACKUP_OPERATION_TIMEOUT_MS,
    })
  },
  createBackupDownloadLink(token: string, id: string): Promise<BackendSignedDownload> {
    return requestImpl(`/api/backups/${encodeURIComponent(id)}/download`, {
      method: 'POST',
      token,
    })
  },
  deleteBackup(token: string, id: string): Promise<void> {
    return requestImpl(`/api/backups/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      token,
    })
  },
  validateBackupRestore(
    token: string,
    id: string,
  ): Promise<BackendBackupRestoreValidation> {
    return requestImpl(`/api/backups/${encodeURIComponent(id)}/validate-restore`, {
      method: 'POST',
      token,
      timeoutMs: DEFAULT_BACKUP_OPERATION_TIMEOUT_MS,
    })
  },
  restoreBackup(
    token: string,
    id: string,
    onConflict: 'SKIP' | 'FAIL' = 'SKIP',
  ): Promise<BackendBackupRestoreResponse> {
    return requestImpl(`/api/backups/${encodeURIComponent(id)}/restore`, {
      method: 'POST',
      token,
      body: { onConflict },
      timeoutMs: DEFAULT_BACKUP_OPERATION_TIMEOUT_MS,
    })
  },
  restoreUploadedBackup(
    token: string,
    file: File,
    onConflict: 'SKIP' | 'FAIL' = 'SKIP',
  ): Promise<BackendBackupRestoreResponse> {
    const formData = new FormData()
    formData.append('file', file)
    return requestImpl(
      `/api/backups/restore?onConflict=${encodeURIComponent(onConflict)}`,
      {
        method: 'POST',
        token,
        body: formData,
        isMultipart: true,
      },
    )
  },

  listActivity(
    token: string,
    page = 0,
    size = 20,
  ): Promise<BackendPagedResponse<BackendActivityLog>> {
    return requestImpl(`/api/activity?page=${page}&size=${size}`, { token })
  },
  }
}

export const docbackApi = createDocbackApi()
