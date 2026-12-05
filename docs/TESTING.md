# DocBack Testing Guide

## 1. Frontend Tests, Lint & Build

```powershell
# Run formatter/validation, auth session/refresh, cross-tab sync, account-deletion flow, and API client tests (Node native TypeScript test runner)
node --test src/utils/formatters.test.ts src/services/supabaseAuthClient.test.ts src/services/authRequestRunner.test.ts src/services/crossTabAuthSync.test.ts src/services/accountDeletionFlow.test.ts src/services/apiClient.test.ts

# Run Oxlint
npm.cmd run lint

# Type-check & build production bundle
npm.cmd run build
```

## 2. Backend Tests (Unit, Security & MockMvc Integration)

Uses `application-test.yml` (in-memory H2 in PostgreSQL mode, mocked `StorageService` and `JwtDecoder` for MockMvc, plus real ECDSA `ES256` JWKS tests in `SupabaseJwtValidationTest`):

```powershell
$env:JAVA_HOME = "C:\Users\VIRU\.jdks\ms-21.0.13.0.2"
Push-Location backend
.\mvnw.cmd clean verify
Pop-Location
```

*(Note: Under JDK 21, Mockito emits a benign dynamic-agent self-attach warning during `DocBackApiIntegrationTest` because `@MockitoBean` uses ByteBuddy inline mocking. It does not affect test correctness; if upgrading to JDK 25+, configure `maven-surefire-plugin` with explicit `-javaagent` for `byte-buddy-agent`.)*

### Covered Scenarios
- `FileValidationServiceTest`: valid PDF/PNG acceptance, MIME-spoofing rejection, unsupported extension rejection, oversized (`> 10 MB`) rejection, traversal filename rejection.
- `StructuralFileScanServiceTest`: clean PDF acceptance and rejection of PE (`MZ`), ELF (`\x7FELF`), shebang (`#!`), and `<script` polyglot payloads.
- `ClamAvFileScanServiceTest`: verifies `zINSTREAM\0` TCP framing against a test `clamd` socket (`OK` clean vs `FOUND` rejection).
- `BackupArchiveServiceTest`: ZIP manifest creation, path-traversal (`../`) rejection, cross-user backup restore rejection, ZIP-bomb size-limit rejection, missing referenced document payload rejection, unreferenced/smuggled entry & cyclic folder rejection, backward-compatible v1.0 manifests without `tags`/`tagIds`, tampered/corrupted/missing `checksumSha256` rejection, and disk-backed streaming creation/validation within configured compressed bounds.
- `BackupServiceLimitsTest`: enforces compressed backup size caps and quota failure cleanup cleanly.
- `BackupServiceOrphanCleanupTest`: verifies `createBackup` deletes orphan Storage objects under `<userId>/` when final DB persistence fails and preserves original DB exceptions even if cleanup fails.
- `SecurityRateLimitFilterTest`: enforces tighter `fileRequestsPerMinute` quota with HTTP `429 Too Many Requests`, `Retry-After` header, and structured JSON body.
- `RequestCorrelationFilterTest`: echoes sanitized `X-Request-Id` headers into responses and SLF4J MDC, replacing malformed/CRLF headers with safe random IDs and cleaning MDC in `finally`.
- `SupabaseJwtValidationTest`: valid `ES256` JWKS token, expired token rejection, wrong issuer rejection, forged signature rejection.
- `RecentAuthenticationValidatorTest`: enforces 5-minute password/Google OAuth `amr` window, multi-entry `amr` evaluation, future clock skew bounds, and rejection of refresh-only or missing `amr` claims.
- `StorageQuotaServiceConcurrencyTest`: deterministic concurrent reserve & empty-ledger release interleaving, multi-reservation quota enforcement, transaction rollback release, user isolation, and missing `Profile` rejection (`ResourceNotFoundException`).
- `AccountDeletionServiceTest` & `AccountDeletionIntegrationTest`: end-to-end `DELETE /api/profile` JWT + 5-minute `RecentAuthenticationValidator` gate, Storage cleanup -> Supabase Auth deletion -> FK-ordered DB purge, UUID-prefix isolation across `documents` and `backups` buckets, and retry recovery after partial failures.
- `SupabaseAdminAuthClientTest`: admin delete behavior and non-2xx/5xx error handling.
- `BackendReliabilityAndSecurityTest`: concurrent quota reservation isolation under slow Storage calls, restore SHA-256/quota checks, and `DELETE /api/backups/{id}` ownership isolation + retry recovery.
- `DocBackApiIntegrationTest`: public `/api/health` and `/api/health/ready`, HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`, `Content-Security-Policy`, `X-Request-Id`), `401` on missing token, cross-user IDOR blocking, duplicate folder/category/tag `409 Conflict`, invalid dates/MIME `400 Bad Request`, storage quota enforcement, profile quota immutability, backup failure tracking, signed download URLs, full restoration & rollback, tags CRUD/filtering, custom category delete reassignment to `"Others"`, and `<script` polyglot rejection.

## 3. Local Supabase Database & Live E2E Verification

With local Supabase running (`npx.cmd supabase start`):
- Database schema, `handle_new_user()` trigger, default category seeding, composite FKs, `ON DELETE SET NULL`, RLS ownership isolation, and private Storage bucket policies were verified against local Postgres 17 + GoTrue + PostgREST + Storage.
- Live Spring Boot JAR (`ddl-auto=validate`) was verified end-to-end against local Supabase PostgreSQL 17, Auth (`ES256` JWKS), and private Storage (`documents` + `backups`), including Tags CRUD/filtering/restore, legacy v1.0 ZIP upload without `tags`, custom category deletion reassigning documents to `"Others"`, and script polyglot rejection.
- Interactive Chromium browser QA under `VITE_DATA_MODE=api` verified login, custom category creation/deletion + reassignment, tag create/edit/delete/assign/filter, document upload, backup creation, document deletion, and `SKIP` backup restore with zero console errors.
