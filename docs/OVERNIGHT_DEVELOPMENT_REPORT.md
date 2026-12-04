# DocBack — Overnight Development Report

**Generated:** 2026-12-04  
**Repository:** `C:\Users\VIRU\Documents\Projects\DocBack`  
**Branch:** `main` (tracking `origin/main`, latest commit `1757aaf`)

---

## A. Work Completed

1. **Frontend Enhancements, Custom Categories & Code Splitting:**
   - Added **Category Breakdown** and **Recent Activity** panels to [DashboardPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/DashboardPage.tsx), driven dynamically by [AppStateContext.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/context/AppStateContext.tsx).
   - Implemented **Edit Reminder** workflow across [ReminderCard.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/components/common/ReminderCard.tsx) and [RemindersPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/RemindersPage.tsx) with Zod validation and `updateReminder` persistence.
   - Upgraded [UploadDropzone.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/components/common/UploadDropzone.tsx), [UploadDocumentPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/UploadDocumentPage.tsx), and [formatters.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/utils/formatters.ts) to support multi-file queue selection, automatic duplicate-filename detection (`resolveUniqueFileName`), and eliminated the React Compiler `watch('folderId')` warning in `UploadDocumentPage.tsx`.
   - Added **Custom Category Creation** across [CategoriesPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/CategoriesPage.tsx), [CategoryBadge.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/components/common/CategoryBadge.tsx), [CategoryFilter.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/components/common/CategoryFilter.tsx), [MyDocumentsPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/MyDocumentsPage.tsx), [DocumentPreviewPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/DocumentPreviewPage.tsx), and [storageService.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/services/storageService.ts) (persisted locally in mock mode and via `/api/categories` in API mode).
   - Added route-level `React.lazy` + `<Suspense>` code splitting in [App.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/App.tsx) (initial `index` JS chunk `459.00 kB` / `146.41 kB` gzip vs original `704.58 kB` / `212.53 kB`).
   - Added Node built-in unit tests in [formatters.test.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/utils/formatters.test.ts).

2. **Full Frontend Dual-Mode Wiring (`VITE_DATA_MODE=mock` vs `api`):**
   - Built [env.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/config/env.ts), [apiClient.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/services/apiClient.ts), [supabaseAuthClient.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/services/supabaseAuthClient.ts), and [docbackApi.ts](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/services/docbackApi.ts).
   - Updated [AppStateContext.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/context/AppStateContext.tsx) so `api` mode never mixes mock data: authentication initializes from session storage (`supabaseAuthClient.getStoredSession()`), fetches live user-scoped data from `/api/*`, routes uploads, downloads (signed URLs), folder/category/reminder/profile CRUD, and ZIP backups/restore-validation to the Spring Boot API, and resets cleanly on `401` or logout.
   - Updated [LoginPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/auth/LoginPage.tsx), [RegisterPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/auth/RegisterPage.tsx), [BackupRecoveryPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/BackupRecoveryPage.tsx), [BackupCard.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/components/common/BackupCard.tsx), [UploadDocumentPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/UploadDocumentPage.tsx), [DocumentPreviewPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/DocumentPreviewPage.tsx), and [SettingsPage.tsx](file:///c:/Users/VIRU/Documents/Projects/DocBack/src/pages/app/SettingsPage.tsx) to adapt labels, validations, and actions cleanly to the active data mode.

3. **Spring Boot Backend (`backend/`):**
   - Created Java 21 + Spring Boot 3.4.2 backend with Maven Wrapper (`backend/mvnw.cmd`, Maven 3.9.9).
   - Implemented Supabase JWKS JWT authentication (`ES256` & `RS256`, issuer, audience, expiration, UUID subject verification).
   - Implemented 9 JPA entities matching the Supabase PostgreSQL 17 migrations, user-scoped Spring Data repositories, Bean-validated DTOs, centralized exception handling, magic-byte upload validation (`FileValidationService`), private Supabase Storage client (`SupabaseStorageService`), ZIP archive builder/validator (`BackupArchiveService`), and signed backup ZIP download + archive restore-validation endpoints (`POST /api/backups/{id}/download`, `POST /api/backups/{id}/validate-restore`).

4. **Documentation & Environment Templates:**
   - Created [.env.example](file:///c:/Users/VIRU/Documents/Projects/DocBack/.env.example), [backend/.env.example](file:///c:/Users/VIRU/Documents/Projects/DocBack/backend/.env.example), [ARCHITECTURE.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/ARCHITECTURE.md), [DATABASE.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/DATABASE.md), [API.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/API.md), [SECURITY.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/SECURITY.md), [DEVELOPMENT.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/DEVELOPMENT.md), [TESTING.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/TESTING.md), [DEPLOYMENT.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/docs/DEPLOYMENT.md), and updated [README.md](file:///c:/Users/VIRU/Documents/Projects/DocBack/README.md).

---

## B. Files Changed

### Modified (Tracked — 27 files)
- `.gitignore`, `README.md`, `package.json`, `package-lock.json`, `tsconfig.app.json`
- `src/App.tsx`, `src/context/AppStateContext.tsx`, `src/mock/data.ts`, `src/services/storageService.ts`, `src/types/index.ts`, `src/utils/constants.ts`, `src/utils/formatters.ts`
- `src/components/common/`: `BackupCard.tsx`, `CategoryBadge.tsx`, `CategoryFilter.tsx`, `ReminderCard.tsx`, `UploadDropzone.tsx`
- `src/pages/app/`: `BackupRecoveryPage.tsx`, `CategoriesPage.tsx`, `DashboardPage.tsx`, `DocumentPreviewPage.tsx`, `MyDocumentsPage.tsx`, `RemindersPage.tsx`, `SettingsPage.tsx`, `UploadDocumentPage.tsx`
- `src/pages/auth/`: `LoginPage.tsx`, `RegisterPage.tsx`

### Created (Untracked — Not Committed)
- **Frontend API, Types & Tests:** `.env.example`, `src/config/env.ts`, `src/services/apiClient.ts`, `src/services/docbackApi.ts`, `src/services/supabaseAuthClient.ts`, `src/types/supabase.ts`, `src/utils/formatters.test.ts`
- **Backend (`backend/`):** `.env.example`, `pom.xml`, `mvnw`, `mvnw.cmd`, `mvnwDebug`, `mvnwDebug.cmd`, `.mvn/wrapper/maven-wrapper.properties`, `src/main/resources/application.yml`, `src/test/resources/application-test.yml`, 70 Java main source classes under `src/main/java/com/docback/`, and 4 test classes under `src/test/java/com/docback/` (`DocBackApiIntegrationTest`, `SupabaseJwtValidationTest`, `BackupArchiveServiceTest`, `FileValidationServiceTest`).
- **Supabase (`supabase/`):** `.gitignore`, `config.jsonc`, `migrations/20261204015337_initial_docback_schema.sql`, `migrations/20261204015452_private_storage_buckets.sql`
- **Docs (`docs/`):** `ARCHITECTURE.md`, `DATABASE.md`, `API.md`, `SECURITY.md`, `DEVELOPMENT.md`, `TESTING.md`, `DEPLOYMENT.md`, `OVERNIGHT_DEVELOPMENT_REPORT.md`

---

## C. Backend Status

- **Implemented & Tested:**
  - **Security:** `SecurityConfig`, `SupabaseJwtConfig` (`ES256`/`RS256` JWKS + issuer + audience + UUID `sub`), `CurrentUserService`, JSON 401/403 handlers.
  - **Entities & Repositories:** `Profile`, `Folder`, `Category`, `Document`, `Tag`, `DocumentTag`, `DocumentTagId`, `Reminder`, `BackupRecord`, `ActivityLog` and all 9 user-scoped repositories.
  - **Controllers & Services:** `HealthController` (`GET /api/health`), `ProfileController` (`GET`/`PUT /api/profile`), `DocumentController` (`GET`/`POST`/`GET {id}`/`PATCH {id}`/`DELETE {id}`/`POST {id}/download`), `FolderController` (`GET`/`POST`/`PATCH`/`DELETE`), `CategoryController` (`GET`/`POST`), `ReminderController` (`GET`/`POST`/`PATCH`/`DELETE`), `BackupController` (`GET`/`POST`/`POST {id}/download`/`POST {id}/validate-restore`), `ActivityController` (`GET`).
  - **Storage & Backup:** `SupabaseStorageService` (private `documents` and `backups` buckets, signed URLs, rollback cleanup on DB insert failure), `FileValidationService` (20 MB + magic bytes), `BackupArchiveService` (ZIP manifest creation & path-traversal / owner validation).

---

## D. Frontend Status

- All 16 pages build cleanly and load via `React.lazy`.
- **Default Mock Mode (`VITE_DATA_MODE=mock`):** Full workspace simulation backed by `localStorage`, including custom category creation (`CategoriesPage`), reminder editing (`RemindersPage`), multi-file & duplicate-safe upload queueing (`UploadDocumentPage`), Category Breakdown & Recent Activity (`DashboardPage`), and Backend Health inspection (`SettingsPage`).
- **Live API Mode (`VITE_DATA_MODE=api`):** Wired end-to-end through `supabaseAuthClient` + `docbackApi` in `AppStateContext`, `LoginPage`, `RegisterPage`, `UploadDocumentPage`, `MyDocumentsPage`, `DocumentPreviewPage`, `CategoriesPage`, `DashboardPage`, and `BackupRecoveryPage`, without mixing mock data.

---

## E. Database & Supabase Status

- **Local Supabase (`127.0.0.1:54322` / `54321`):** Both SQL migrations applied via `npx.cmd supabase db reset --yes` and verified earlier against local Postgres 17, GoTrue (`v2.199.0`), PostgREST (`v16.6`), and Storage (`v1.100.1`), then reset cleanly.
- **Note on Current Session:** Docker Desktop's engine pipe (`//./pipe/dockerDesktopLinuxEngine`) was offline during the second-pass verification run (`docker desktop status` exited 1), so the extended live-container E2E run covering the two newly added backup endpoints did not execute yet.
- **Hosted Supabase (`xwudgdxctxfvudxilwrg`) & Diskey (`hdogcjzapqplzdpabwwp`):** **Completely untouched.** No remote migrations were pushed or executed.

---

## F. Tests

1. **Frontend Unit Tests:**
   - **Command:** `node --test src/utils/formatters.test.ts`
   - **Result:** **PASS** (`5` passed, `0` failed, `156.63ms`).
2. **Frontend Linter:**
   - **Command:** `npm.cmd run lint` (`oxlint`)
   - **Result:** **PASS** (`0` errors, `2` non-blocking Fast Refresh warnings: `react(only-export-components)` for `useTheme` and `useAppState`; `UploadDocumentPage.tsx` & `AppStateContext.tsx` effect warnings cleared).
3. **Frontend Production Build:**
   - **Command:** `npm.cmd run build` (`tsc -b && vite build`)
   - **Result:** **PASS** (`2455` modules transformed in `836ms`; initial `index` JS chunk `459.00 kB` / `146.41 kB` gzip).
4. **Backend Maven Unit, Security & MockMvc Integration Tests:**
   - **Command:** `$env:JAVA_HOME = "C:\Users\VIRU\.jdks\ms-21.0.13.0.2"; cd backend; .\mvnw.cmd test`
   - **Result:** **PASS** (`18` tests run, `0` failures, `0` errors, `0` skipped in `17.866s`: `DocBackApiIntegrationTest` 5, `SupabaseJwtValidationTest` 4, `BackupArchiveServiceTest` 3, `FileValidationServiceTest` 6; Hibernate 6.6.5 on H2 2.3.232 in PostgreSQL mode).
   - **New Test Coverage Added:** Verified `POST /api/backups` ZIP creation, `POST /api/backups/{id}/download` signed URL generation, `POST /api/backups/{id}/validate-restore` manifest verification, and cross-user `404` isolation in `DocBackApiIntegrationTest`.
   - **Warnings:** Standard JDK 21 Mockito dynamic agent loading warning and intentional `BackupService` failure test log line (`Storage offline`).
5. **Browser Production QA Verification (`vite preview --port 4173`):**
   - **Target:** `http://localhost:4173/` (Mock Mode, verified on the latest production build after all `src/` edits).
   - **Result:** **PASS** (`0` console errors and `0` uncaught page errors across `/`, `/login`, `/dashboard`, `/categories` including custom `"Lab Research"` creation, `/upload` dropdown showing `"Lab Research"`, `/backup`, and `/settings`).
   - **Observed Minor UI/Routing Notes:** Navigating directly to `/backups` (plural) redirects to `/` because the app route is `/backup` (singular); on `/categories`, Playwright `.click()` on `"New Category"` needed keyboard `Enter` focus activation in headless Chromium, which opened the dialog cleanly.
6. **Live Spring Boot + Local Supabase Container E2E:**
   - **Initial Run (Pass 1):** **PASS** (`8/8` checks against live Postgres 17 + GoTrue `ES256` JWKS + Storage).
   - **Extended Run (Pass 2, adding `/api/backups/{id}/download` & `/api/backups/{id}/validate-restore`):** **NOT RUN** in this pass because Docker Desktop engine was not running (`//./pipe/dockerDesktopLinuxEngine` unavailable).

---

## G. Security

- **Implemented:** ES256/RS256 JWKS signature + issuer + audience + UUID `sub` validation; JWT-only `userId` extraction; RLS on all 9 tables; composite ownership FKs; column-level `profiles` quota protection; backend magic-byte + size + filename sanitization; private-only buckets with short-lived signed URLs; ZIP path-traversal and cross-user manifest rejection; zero mock data seeded in `api` mode.
- **Pending Hardening:** Rate limiting, malware scanning, full entity-recreation restore transaction (beyond archive validation), and live browser verification under `VITE_DATA_MODE=api` once Docker Desktop + Spring Boot are launched locally.

---

## H. Known Limitations

1. Hosted Supabase project `xwudgdxctxfvudxilwrg` port `5432` TLS resets (`ECONNRESET`) from the current Wi-Fi network; migrations remain local-only.
2. Live container E2E re-verification (including the two new backup endpoints against real Supabase Storage) and interactive `VITE_DATA_MODE=api` browser E2E require Docker Desktop to be running.
3. No tags controller or destructive full-restore mutation endpoint is implemented yet (the `Tag` / `DocumentTag` entities and non-destructive `validate-restore` check are ready).

---

## I. Manual Verification Checklist

1. Start Docker Desktop from the Windows GUI and wait for Linux Engine readiness (`docker info`), then run `npx.cmd supabase start`.
2. Re-run `.\mvnw.cmd test` inside `backend/` with `JAVA_HOME=C:\Users\VIRU\.jdks\ms-21.0.13.0.2`.
3. Start the backend (`.\mvnw.cmd spring-boot:run`) and test `VITE_DATA_MODE=api` with a `.env.local` pointing to local Supabase (`http://127.0.0.1:54321`) and `http://localhost:8080`.
4. Test `npx.cmd supabase migration list --remote --password $env:SUPABASE_DB_PASSWORD` from a mobile hotspot/VPN before any hosted deployment.

---

## J. Recommended Next Steps

1. **Run Live Local Stack E2E with Docker Desktop Started:** Verify `api` mode browser flows (Sign Up, Login, PDF upload, custom category creation, ZIP backup creation + download + validate-restore) end-to-end against local Supabase + Spring Boot.
2. **Resolve Hosted Connectivity & Push Migrations:** Verify port `5432` TLS over mobile hotspot/VPN (or via manual `workflow_dispatch` GitHub Actions), inspect `migration list --remote` & `db push --remote --dry-run`, then deploy to `xwudgdxctxfvudxilwrg` after approval.
3. **Commit Curated Changes:** Review `git status` and commit frontend, `supabase/`, `backend/`, and `docs/` changes cleanly.

---

## K. Git Status

- **Branch:** `main` (up to date with `origin/main`)
- **Latest Commit:** `1757aaf chore: initialize DocBack frontend (Phase 1)`
- **Working Tree:** Dirty (uncommitted changes per safety rule 12): `27` modified tracked files plus untracked `.env.example`, `backend/`, `docs/`, `src/config/`, `src/services/apiClient.ts`, `src/services/docbackApi.ts`, `src/services/supabaseAuthClient.ts`, `src/types/supabase.ts`, `src/utils/formatters.test.ts`, and `supabase/`.
