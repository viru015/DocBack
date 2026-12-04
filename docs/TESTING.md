# DocBack Testing Guide

## 1. Frontend Tests, Lint & Build

```powershell
# Run formatter/validation, refresh-token, and cold-start retry unit tests (Node 26 native TypeScript test runner)
node --test src/utils/formatters.test.ts src/services/supabaseAuthClient.test.ts src/services/apiClient.test.ts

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
- `FileValidationServiceTest` (6 tests): valid PDF/PNG acceptance, MIME-spoofing rejection, unsupported extension rejection, oversized (`> 10 MB`) rejection, traversal filename rejection.
- `StructuralFileScanServiceTest` (2 tests): clean PDF acceptance and rejection of PE (`MZ`), ELF (`\x7FELF`), shebang (`#!`), and `<script` polyglot payloads.
- `ClamAvFileScanServiceTest` (1 test): verifies `zINSTREAM\0` TCP framing against a test `clamd` socket (`OK` clean vs `FOUND` rejection).
- `BackupArchiveServiceTest` (8 tests): ZIP manifest creation, path-traversal (`../`) rejection, cross-user backup restore rejection, ZIP-bomb size-limit rejection, missing referenced document payload rejection, unreferenced/smuggled entry & cyclic folder rejection, backward-compatible v1.0 manifests without `tags`/`tagIds`, and disk-backed streaming creation/validation within configured compressed bounds.
- `SecurityRateLimitFilterTest` (1 test): enforces tighter `fileRequestsPerMinute` quota with HTTP `429 Too Many Requests`, `Retry-After` header, and structured JSON body.
- `SupabaseJwtValidationTest` (4 tests): valid `ES256` JWKS token, expired token rejection, wrong issuer rejection, forged signature rejection.
- `DocBackApiIntegrationTest` (11 tests): public `/api/health` and `/api/health/ready`, HTTP security headers (`nosniff`, `DENY`, `Referrer-Policy`), `401` on missing token, cross-user IDOR blocking across documents/folders/downloads/backups/tags/categories, duplicate folder/category/tag `409 Conflict`, invalid dates/MIME `400 Bad Request`, storage quota enforcement on `POST /api/documents`, profile quota immutability, backup failure status tracking, signed backup download URL generation, full backup restoration & rollback on partial Storage failure, tags CRUD/filtering/backup-restore compatibility, custom category delete reassigning documents safely to `"Others"` while protecting system categories, and malicious `<script` polyglot upload/restore rejection.

## 3. Local Supabase Database & Live E2E Verification

With local Supabase running (`npx.cmd supabase start`):
- Database schema, `handle_new_user()` trigger, default category seeding, composite FKs, `ON DELETE SET NULL`, RLS ownership isolation, and private Storage bucket policies were verified against local Postgres 17 + GoTrue + PostgREST + Storage.
- Live Spring Boot JAR (`ddl-auto=validate`) was verified end-to-end against local Supabase PostgreSQL 17, Auth (`ES256` JWKS), and private Storage (`documents` + `backups`), including Tags CRUD/filtering/restore, legacy v1.0 ZIP upload without `tags`, custom category deletion reassigning documents to `"Others"`, and script polyglot rejection.
- Interactive Chromium browser QA under `VITE_DATA_MODE=api` verified login, custom category creation/deletion + reassignment, tag create/edit/delete/assign/filter, document upload, backup creation, document deletion, and `SKIP` backup restore with zero console errors.
