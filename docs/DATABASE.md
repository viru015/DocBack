# DocBack Database Schema

## Overview

The database schema is defined in four versioned Supabase migrations targeting PostgreSQL 17:

1. `supabase/migrations/20261204015337_initial_docback_schema.sql`
2. `supabase/migrations/20261204015452_private_storage_buckets.sql`
3. `supabase/migrations/20261205010000_free_tier_quotas_and_bucket_limits.sql`
4. `supabase/migrations/20261205020600_revoke_handle_new_user_execute.sql`

Supabase Auth manages user identities and credentials in `auth.users`. DocBack does **not** duplicate password storage.

## Tables (9 Application Tables)

| Table | Purpose | Ownership & Deletion Rules |
| --- | --- | --- |
| `public.profiles` | Student profile, education level, `100 MB` default quota (`104857600` bytes), notification JSONB | `id` PK → `auth.users(id) ON DELETE CASCADE`; column-level `GRANT` blocks client edits to `storage_quota_bytes` and `email` |
| `public.folders` | Hierarchical document folders with color & description | `UNIQUE (id, user_id)`; self-FK `(parent_folder_id, user_id) ON DELETE SET NULL (parent_folder_id)` |
| `public.categories` | Per-user categories (6 system defaults seeded on signup) | `UNIQUE (id, user_id)`, `UNIQUE (user_id, slug)`; RLS locks `is_system = true` rows from client updates/deletes |
| `public.documents` | Document metadata, size/type constraints, dates, storage path | `UNIQUE (id, user_id)`; `(folder_id, user_id) ON DELETE SET NULL (folder_id)`; `(category_id, user_id) ON DELETE RESTRICT` |
| `public.tags` | Per-user custom document tags | `UNIQUE (id, user_id)`, case-insensitive unique name per user |
| `public.document_tags` | Many-to-many document/tag mapping | Composite PK `(document_id, tag_id)`; composite FKs to both `documents(id, user_id)` and `tags(id, user_id)` `ON DELETE CASCADE` |
| `public.reminders` | Deadlines, renewals, exam & scholarship alerts | `UNIQUE (id, user_id)`; `(document_id, user_id) ON DELETE SET NULL (document_id)` |
| `public.backup_records` | Backup snapshot history & ZIP archive metadata | `UNIQUE (id, user_id)`; `storage_bucket = 'backups'`, user-prefixed `storage_path` |
| `public.activity_logs` | Append-only audit log of user actions | `SELECT` and `INSERT` RLS policies only; no `UPDATE`/`DELETE` policies for `authenticated` |

## Database Triggers

- **`public.set_updated_at()`** (`BEFORE UPDATE` on `profiles`, `folders`, `categories`, `documents`, `tags`, `reminders`, `backup_records`): maintains UTC `updated_at`.
- **`public.handle_new_user()`** (`AFTER INSERT ON auth.users`, `SECURITY DEFINER SET search_path = ''`, `EXECUTE` revoked from `PUBLIC`, `anon`, and `authenticated`): automatically creates the user's `profiles` row (`100 MB` default quota) and seeds the 6 default `is_system = true` categories (`Academic`, `Identity`, `Certificates`, `Career`, `Financial`, `Others`).

## Storage Buckets (Private Only)

| Bucket | `public` | Size Limit | Allowed MIME Types | Path Policy |
| --- | --- | --- | --- | --- |
| `documents` | `false` | 10 MB (`10485760`) | `application/pdf`, `image/jpeg`, `image/jpg`, `image/png` | `(storage.foldername(name))[1] = auth.uid()::text` |
| `backups` | `false` | 45 MB (`47185920`) | `application/zip`, `application/x-zip-compressed`, `application/gzip` | User read/delete only under `auth.uid()::text`; uploads reserved for backend `service_role` |

## Entity-Relationship Diagram

```mermaid
erDiagram
    PROFILES ||--o{ FOLDERS : owns
    PROFILES ||--o{ CATEGORIES : owns
    PROFILES ||--o{ DOCUMENTS : owns
    PROFILES ||--o{ TAGS : owns
    PROFILES ||--o{ REMINDERS : owns
    PROFILES ||--o{ BACKUP_RECORDS : owns
    PROFILES ||--o{ ACTIVITY_LOGS : owns
    FOLDERS ||--o{ FOLDERS : parent_folder
    FOLDERS ||--o{ DOCUMENTS : contains
    CATEGORIES ||--o{ DOCUMENTS : classifies
    DOCUMENTS ||--o{ DOCUMENT_TAGS : tagged
    TAGS ||--o{ DOCUMENT_TAGS : applied_to
    DOCUMENTS ||--o{ REMINDERS : referenced_by
```
