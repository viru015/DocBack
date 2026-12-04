# DocBack Security Architecture & Audit

## Implemented Controls

1. **Identity & JWT Verification (`SupabaseJwtConfig.java`, `SecurityConfig.java`):**
   - Stateless Bearer JWT resource server (`SessionCreationPolicy.STATELESS`).
   - Validates `ES256` (ECDSA P-256) and `RS256` signatures via Supabase JWKS (`/.well-known/jwks.json`).
   - Enforces `iss` (expected issuer), `exp`/`nbf` timestamps, `aud` contains `"authenticated"`, and `sub` is a valid UUID.
   - `CurrentUserService` reads identity solely from the validated JWT `sub` claim; client-supplied `user_id` values are never trusted.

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
   - Enforces maximum compressed bytes (`45 MB`), uncompressed bytes (`60 MB`), entry count (`1,000`), `manifest.json` size (`5 MB`), and per-file entry size (`10 MB`).
   - Rejects entries containing `..`, leading `/`, `\`, Windows drive prefixes (`C:`), null bytes, missing manifests, mismatched `userId`, unreferenced files, and cyclic folder parent references; cleans up temporary files and directories in `finally`.

5. **Payload Screening, ClamAV Adapter, Quota & Rate Limiting (`StructuralFileScanService.java`, `ClamAvFileScanService.java`, `SecurityRateLimitFilter.java`):**
   - Every uploaded or restored document payload passes `FileScanService`: `StructuralFileScanService` (default) rejects Windows PE (`MZ`), ELF (`0x7F ELF`), shebang (`#!`), and active `<script` / `<!doctype html` / `<svg` polyglot payloads. When `DOCBACK_CLAMAV_ENABLED=true`, `ClamAvFileScanService` runs structural screening first and streams bytes over TCP (`zINSTREAM\0`) to `clamd`, failing closed if a signature is matched or `clamd` is unreachable.
   - Both `DocumentService.uploadDocument` and `BackupService` restore enforce `profile.storageQuotaBytes` before writing to private Storage.
   - `SecurityRateLimitFilter` enforces fixed-window per-user/IP quotas (`20 req/min` default on file/backup `POST` endpoints, `90 req/min` general `/api/**`, excluding `/api/health` and `/api/health/**`) and returns structured JSON `429 Too Many Requests` with `Retry-After` (exposed in CORS headers).
   - `SecurityConfig` configures stateless JWT auth, explicit `DOCBACK_CORS_ORIGINS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(), microphone=(), geolocation=()`, while `application-prod.yml` enables `server.forward-headers-strategy: framework` for reverse proxies.

## Remaining Production Considerations & Risks

- **External ClamAV Daemon Operational Dependency:** When `DOCBACK_CLAMAV_ENABLED=false` (default when no `clamd` sidecar is deployed), inline structural screening runs without virus signature definitions. Deploy a `clamd` sidecar container with signature updates (`freshclam`) and set `DOCBACK_CLAMAV_ENABLED=true` for full signature scanning.
- **Distributed Rate Limiting:** `SecurityRateLimitFilter` maintains bounded in-memory fixed windows suitable for single-instance deployments; multi-replica deployments should also enforce API gateway or Redis-backed rate limits at the ingress layer.
- **Database Credential Rotation & Backup Retention:** Rotate Supabase DB and `service_role` keys immediately if compromised; add scheduled `DELETE /api/backups/{id}` cleanup or retention lifecycle rules if older backup snapshots should be purged periodically.
- **Hosted Deployment Pending:** Hosted Supabase project `xwudgdxctxfvudxilwrg` does not yet have the migrations applied due to an ISP/network TLS reset on port 5432.
