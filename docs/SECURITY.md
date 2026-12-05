# DocBack Security Architecture & Audit

## Implemented Controls

1. **Identity & JWT Verification (`SupabaseJwtConfig.java`, `SecurityConfig.java`):**
   - Stateless Bearer JWT resource server (`SessionCreationPolicy.STATELESS`).
   - Validates `ES256` (ECDSA P-256) and `RS256` signatures via Supabase JWKS (`/.well-known/jwks.json`).
   - Enforces `iss` (expected issuer), `exp`/`nbf` timestamps, `aud` contains `"authenticated"`, and `sub` is a valid UUID.
   - `CurrentUserService` reads identity solely from the validated JWT `sub` claim; client-supplied `user_id` values are never trusted.
   - `RecentAuthenticationValidator` protects `DELETE /api/profile` by inspecting Supabase JWT `amr` entries (`password`, `oauth`) and requiring a non-future interactive authentication timestamp within **5 minutes** (`refresh` or `token` grants alone cannot reset freshness).

2. **Database Isolation & Composite Ownership (`initial_docback_schema.sql`):**
   - Row Level Security (`ENABLE ROW LEVEL SECURITY`) is active on all 9 tables, scoped `TO authenticated` using `(SELECT auth.uid())`.
   - Composite foreign keys (`(folder_id, user_id)`, `(category_id, user_id)`, `(document_id, user_id)`, `(tag_id, user_id)`) make cross-user linking impossible at the database level.
   - Column-level `REVOKE`/`GRANT` on `public.profiles` prevents authenticated users from modifying `storage_quota_bytes` or `email` directly via PostgREST.
   - `activity_logs` has `SELECT` and `INSERT` RLS policies only (append-only).

3. **Private Storage & File Upload Hardening (`private_storage_buckets.sql`, `free_tier_quotas_and_bucket_limits.sql`, `FileValidationService.java`):**
   - Both `documents` (free-tier default `10 MB`) and `backups` (`45 MB`) buckets are strictly `public = false`.
   - Storage RLS policies enforce `NOT starts_with(name, '/')`, `position('..' in name) = 0`, and `(storage.foldername(name))[1] = auth.uid()::text`.
   - Backend validates file size (`<= DOCBACK_MAX_UPLOAD_BYTES`, default `10 MB`), filename safety (strips directories, blocks `..` and control chars), extension, declared MIME type, **and magic-byte headers** (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47 0D 0A 1A 0A`) to prevent MIME spoofing.
   - Signed download URLs expire after `120` seconds and are generated only after verifying ownership. Service-role credentials and signed URLs are never logged or exposed to the frontend.

4. **Backup Archive Traversal, Streaming & Bounds Protection (`BackupArchiveService.java`, `StreamingStorageService.java`):**
   - Builds and extracts backup archives via bounded disk temporary files rather than buffering entire compressed/uncompressed archives into JVM heap, supporting free-tier archives up to `45 MB` compressed / `60 MB` extracted while keeping normal document uploads capped at `10 MB`.
   - Enforces maximum compressed bytes (`45 MB`), uncompressed bytes (`60 MB`), entry count (`1,000`), `manifest.json` size (`5 MB`), per-file entry size (`10 MB`), and per-document **`checksumSha256`** verification during validation and restoration (streaming SHA-256 digests without full-archive heap buffering).
   - Rejects entries containing `..`, leading `/`, `\`, Windows drive prefixes (`C:`), null bytes, missing manifests, mismatched `userId`, tampered/missing checksums, unreferenced files, and cyclic folder parent references; cleans up temporary files and directories in `finally`.

5. **Payload Screening, Atomic Quota, Rate Limiting & Headers (`StructuralFileScanService.java`, `ClamAvFileScanService.java`, `StorageQuotaService.java`, `SecurityRateLimitFilter.java`, `SecurityConfig.java`, `RequestCorrelationFilter.java`):**
   - Every uploaded or restored document payload passes `FileScanService`: `StructuralFileScanService` (default) rejects Windows PE (`MZ`), ELF (`0x7F ELF`), shebang (`#!`), and active `<script` / `<!doctype html` / `<html>` / `<svg` / `<?php` polyglot payloads. When `DOCBACK_CLAMAV_ENABLED=true`, `ClamAvFileScanService` runs structural screening first and streams bytes over TCP (`zINSTREAM\0`) to `clamd`, failing closed if a signature is matched or `clamd` is unreachable.
   - Both `DocumentService.uploadDocument` and `BackupService` restore enforce `profile.storageQuotaBytes` via two-phase `StorageQuotaService` (`PESSIMISTIC_WRITE` row lock + per-user in-flight reservation ledger, released automatically after Storage HTTP I/O cleanly inside short DB transactions).
   - `SecurityRateLimitFilter` enforces fixed-window per-user/IP quotas (`20 req/min` default on file/backup `POST` endpoints, `90 req/min` general `/api/**`, excluding `/api/health` and `/api/health/**`) and returns structured JSON `429 Too Many Requests` with `Retry-After` (exposed alongside `X-Request-Id` in CORS headers).
   - `SecurityConfig` configures stateless JWT auth, explicit `DOCBACK_CORS_ORIGINS`, strict API `Content-Security-Policy` (`default-src 'none'; frame-ancestors 'none'`), HSTS (`max-age=31536000; includeSubDomains`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`, while `vercel.json` and `public/_headers` enforce frontend CSP allowing only `'self'`, Google Fonts, Supabase HTTPS/WSS (`frame-src` + `blob:` for PDF previews), and the Render backend origin.
   - **Account Deletion Isolation (`AccountDeletionService.java`):** Enforces a validated 5-minute recent interactive authentication `amr` claim (`RecentAuthenticationValidator`) alongside frontend `DELETE` confirmation, verifies UUID path prefixes on both `documents` and `backups` buckets, deletes private Storage objects first (so failed Storage cleanups preserve the Auth identity and DB paths for safe idempotent retry), then deletes the Supabase Auth user via Admin API, and finally runs FK-ordered PostgreSQL cleanup (`document_tags`, `reminders`, `documents`, `folders`, `tags`, `categories`, `backup_records`, `activity_logs`, `profiles`).

## Remaining Production Considerations & Risks

- **External ClamAV Daemon Operational Dependency:** When `DOCBACK_CLAMAV_ENABLED=false` (default on Render Free `512 MB` RAM where no `clamd` sidecar is deployed), inline structural screening runs without virus signature definitions. Deploy a `clamd` sidecar container with signature updates (`freshclam`) and set `DOCBACK_CLAMAV_ENABLED=true` for full signature scanning.
- **Distributed Rate Limiting:** `SecurityRateLimitFilter` maintains bounded in-memory fixed windows suitable for single-instance deployments; multi-replica deployments should also enforce API gateway or Redis-backed rate limits at the ingress layer.
- **Database Credential Rotation & Backup Retention:** Rotate Supabase DB and `service_role` keys immediately if compromised; users can prune snapshots anytime via `DELETE /api/backups/{id}`, and scheduled retention rules can be layered cleanly if auto-expiration is desired later.
- **Production Hosting Architecture:** Supabase database migrations and RLS policies are applied cleanly; production static hosting (Vercel) and container deployment (Render Free) use [render.yaml](../render.yaml), [backend/Dockerfile](../backend/Dockerfile), and [vercel.json](../vercel.json) with strict origin CORS and CSP headers.
