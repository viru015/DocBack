# DocBack REST API Reference

Base URL (local default): `http://localhost:8080`

All endpoints except `GET /api/health` require `Authorization: Bearer <supabase_access_token>`.  
All errors return a consistent JSON `ApiErrorResponse`:

```json
{
  "timestamp": "2026-12-04T09:00:00Z",
  "status": 400,
  "error": "Bad Request",
  "message": "Validation failed for request payload.",
  "path": "/api/folders",
  "fieldErrors": { "name": "Folder name is required" }
}
```

## Health
- **`GET /api/health`** *(Public)* — Fast liveness endpoint returning `{"status":"UP","service":"docback-backend","timestamp":"..."}`.
- **`GET /api/health/ready`** *(Public)* — Readiness probe checking PostgreSQL `DataSource` connectivity, returning `200 OK` (`database: "UP"`) or `503 Service Unavailable`.

## Profile
- **`GET /api/profile`** — Returns authenticated student's `ProfileResponse` including `storageQuotaBytes` and computed `storageUsedBytes`.
- **`PUT /api/profile`** — Updates `fullName`, `educationLevel`, `institution`, `academicYear`, `studentIdLabel`, and `notificationPreferences`. Quota and `email` cannot be modified via this endpoint.

## Documents
- **`GET /api/documents`** — Query params: `search`, `categoryId`, `folderId`, `tagId`, `unfiledOnly` (`false`), `sortBy` (`date|name|size`), `sortDir` (`asc|desc`), `page` (`0`), `size` (`25`, max `100`). Returns `PagedResponse<DocumentResponse>` (each document includes `tags: TagSummary[]`).
- **`POST /api/documents`** (`multipart/form-data`) — Parts/params: `file` (PDF/JPG/JPEG/PNG, default `<= 10 MB`, magic-byte and structural/ClamAV scan verified, enforced against `storageQuotaBytes`), `title`, `categoryId`, optional `folderId`, `issueDate` (`YYYY-MM-DD`), `expiryDate` (`YYYY-MM-DD`), `description`, repeated `tagIds` UUID values. Returns `201 Created`.
- **`GET /api/documents/{id}`** — Returns `DocumentResponse` if owned by the authenticated user (`404` otherwise).
- **`PATCH /api/documents/{id}`** — Updates `title`, `categoryId`, `folderId` / `clearFolder`, `issueDate` / `clearIssueDate`, `expiryDate` / `clearExpiryDate`, `description`.
- **`DELETE /api/documents/{id}`** — Deletes object from private Supabase Storage and deletes database row (`204 No Content`).
- **`POST /api/documents/{id}/download`** — Verifies ownership and returns a short-lived `SignedDownloadResponse` (`signedUrl`, `expiresInSeconds`, `expiresAt`, `fileName`).
- **`POST /api/documents/{id}/tags/{tagId}`** — Associates an owned tag with an owned document (`200 OK`, idempotent).
- **`DELETE /api/documents/{id}/tags/{tagId}`** — Removes a tag association from an owned document (`200 OK`).
- **`PUT /api/documents/{id}/tags`** — Replaces the full tag set on an owned document via JSON `{ "tagIds": ["..."] }` (`200 OK`).

## Folders
- **`GET /api/folders`** — Lists user's folders with document counts.
- **`POST /api/folders`** — Creates folder (`name`, optional `description`, `color`, `parentFolderId`). Returns `409 Conflict` on duplicate name in the same parent.
- **`PATCH /api/folders/{id}`** — Renames, changes color/description, or moves folder (rejects self-parenting).
- **`DELETE /api/folders/{id}`** — Deletes folder; documents inside remain intact with `folderId = null`.

## Categories
- **`GET /api/categories`** — Lists user's categories (system + custom) with document counts.
- **`POST /api/categories`** — Creates a custom category (`is_system = false`). Rejects duplicate names/slugs (`409 Conflict`).
- **`DELETE /api/categories/{id}`** — Deletes a custom (`system = false`) category owned by the user (`204 No Content`), atomically reassigning any documents in that category to the user's `"Others"` category. Rejects deleting system categories (`400 Bad Request`).

## Tags
- **`GET /api/tags`** — Lists user's tags with assigned document counts.
- **`POST /api/tags`** — Creates a tag (`name`, optional `color`: `blue|teal|indigo|amber|slate`). Returns `409 Conflict` on case-insensitive duplicate name.
- **`PATCH /api/tags/{id}`** — Renames and/or updates badge color on an owned tag.
- **`DELETE /api/tags/{id}`** — Deletes an owned tag and cleans up its document-tag associations without deleting documents (`204 No Content`).

## Reminders
- **`GET /api/reminders`** — Lists user's reminders ordered by `dueAt`.
- **`POST /api/reminders`** — Creates reminder (`title`, `reminderType`, `dueAt`, optional `documentId`, `notes`). Verifies linked document belongs to user.
- **`PATCH /api/reminders/{id}`** — Edits fields and/or toggles `completed` (maintains `completedAt`).
- **`DELETE /api/reminders/{id}`** — Deletes reminder (`204 No Content`).

## Backups
- **`GET /api/backups`** — Lists user's `BackupResponse` history.
- **`POST /api/backups`** — Downloads user's documents from private storage, builds a ZIP archive with `manifest.json`, uploads to private `backups` bucket, and records `completed` (or records `failed` and returns `502 Bad Gateway` if storage fails).
- **`POST /api/backups/{id}/download`** — Verifies backup ownership and `completed`/`restored` status, then returns a short-lived `SignedDownloadResponse` (`signedUrl`, `expiresInSeconds`, `expiresAt`, `fileName`).
- **`POST /api/backups/{id}/validate-restore`** — Downloads the user's backup ZIP from private storage, verifies ZIP-bomb limits, archive entry paths (`../` / absolute path rejection), `manifest.json` user ownership, and file magic bytes, returning `BackupRestoreValidationResponse`.
- **`POST /api/backups/{id}/restore`** — Optional JSON `{ "onConflict": "SKIP" | "FAIL" }`. Validates archive structure, ownership, quota, and every file payload, skips existing records (or returns `409 Conflict` when `onConflict=FAIL`) without overwriting user data, uploads restored files to private Storage with rollback on partial failure, commits restored categories/folders/documents + `"restored"` status in one transaction, and returns `BackupRestoreResponse`.
- **`POST /api/backups/restore`** (`multipart/form-data`) — Parts/params: `file` (`.zip` backup archive up to `45 MB` compressed / `60 MB` extracted on free-tier defaults, streamed via disk temp files), optional `onConflict` (`SKIP` | `FAIL`). Runs archive structure/bounds/ownership checks, magic-byte & structural scans per restored file, non-destructive conflict resolution (preserving compatibility with `1.0` manifests lacking `tags`/`tagIds`), Storage upload rollback, and atomic DB transaction returning `BackupRestoreResponse` (including `tagsRestored` / `tagsSkipped`).

## Activity
- **`GET /api/activity`** — Query params: `page` (`0`), `size` (`20`, max `100`). Returns `PagedResponse<ActivityLogResponse>`.
