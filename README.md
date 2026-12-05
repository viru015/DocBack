# DocBack

**Every important document, always within reach.**

DocBack is a student-focused document management platform designed to help school and college students organize, preview, track, and back up their academic, identity, financial, career, and certificate records in one structured private workspace.

> **Current Status:**
> - **Frontend UI (`src/`):** Implemented and built (`npm.cmd run build`), supporting both offline `VITE_DATA_MODE=mock` (`localStorage` simulation) and live `VITE_DATA_MODE=api` wired to Supabase Auth (single-flight refresh-token rotation + cross-tab session sync) + Spring Boot REST endpoints (`195s` cold-start `GET` backoff, per-request `AbortController` timeouts, `X-Request-Id` correlation headers, `ErrorBoundary` crash recovery, dynamic quota display, upload up to `10 MB`, signed-URL preview, custom categories, tags, reminders, ZIP backups up to `45 MB`, conflict-aware restore, backup deletion, and reauthenticated account deletion).
> - **Backend (`backend/`):** Spring Boot 3.4 + Java 21 REST API tuned for free-tier containers (`512 MB` RAM), `ES256`/`RS256` JWKS security, strict API CSP/HSTS headers, `RecentAuthenticationValidator` (`5 min` `amr` window), `SecurityRateLimitFilter`, two-phase concurrency-safe `StorageQuotaService`, structural payload scan (`StructuralFileScanService`), streaming disk-backed backup/restore with per-entry SHA-256 verification (`45 MB` compressed / `60 MB` extracted via `StreamingStorageService`), and full JUnit + MockMvc suite.
> - **Database (`supabase/`):** 9-table PostgreSQL 17 schema with composite ownership FKs, RLS, hardened `handle_new_user()` trigger, and private storage buckets (`10 MB` docs, `45 MB` backups, `100 MB` default user quota) applied and verified across 4 migrations on hosted Supabase (`xwudgdxctxfvudxilwrg`, Security Advisor clean). Render Free & Vercel Hobby deployments remain pending publication.

---

## Project Overview & Problem Statement

Students manage semester marksheets, transcripts, campus IDs, resumes, certificates, and tuition receipts across scattered downloads and emails. DocBack centralizes these records with standardized categories, custom folders, issue/expiry metadata, split-screen previewing, deadline reminders, activity tracking, and private backup archives.

## Features

### Implemented & Tested
- **Frontend (React + TypeScript + Vite):** 16 lazy-loaded pages (Landing, Auth & OAuth Callback with single-flight refresh + cross-tab session sync, Dashboard with category breakdown & recent activity, Document Library with grid/list/category/folder/tag/sort filters, Folders, Categories with custom category creation/deletion & Document Tags CRUD, Multi-file & duplicate-safe Upload with optional tag selection, Split-Screen Preview using local blob URLs in mock mode and signed Storage URLs in API mode plus inline tag editing, Reminders, Backup & Recovery UI supporting ZIP creation/download/validation/deletion and conflict-aware restore, Profile, and Settings with Dark/Light themes and Danger Zone account deletion).
- **Backend (`backend/`):** Spring Boot REST API (`/api/profile` incl. `DELETE` with 5-minute recent-auth check, `/api/documents`, `/api/documents/{id}/tags`, `/api/folders`, `/api/categories` incl. `DELETE` reassigning documents to `"Others"`, `/api/tags`, `/api/reminders`, `/api/backups` incl. `DELETE /api/backups/{id}`, `/api/backups/{id}/download`, `/api/backups/{id}/validate-restore`, `/api/backups/{id}/restore`, `/api/backups/restore`, `/api/activity`, `/api/health`) with Supabase JWKS JWT authentication, user-ownership enforcement, two-phase quota reservation without holding DB connections across Storage I/O, magic-byte & structural script/executable payload screening, rate limiting, `X-Request-Id` tracing, and disk-streamed backup/restore verifying SHA-256 entry checksums while preserving manifest `1.0` backward compatibility.
- **Local Supabase:** Migrations for `profiles`, `folders`, `categories`, `documents`, `tags`, `document_tags`, `reminders`, `backup_records`, `activity_logs`, and private `documents` & `backups` buckets tested end-to-end with live API-mode browser QA.

### Pending / Free-Tier Limitations
- **External ClamAV Daemon & Distributed Rate Limiting:** `StructuralFileScanService` performs inline executable/polyglot signature screening and `SecurityRateLimitFilter` enforces per-node in-memory fixed-window limits (`20` file RPM / `90` general RPM); external ClamAV sidecar scanning (`DOCBACK_CLAMAV_ENABLED=true`) and distributed rate-limit counters require upgrading beyond single-node free hosting.
- **₹0/Month Free-Tier Bounds:** Configured for Vercel Hobby + Render Free (`512 MB` RAM, shared CPU, sleeps after 15 minutes of inactivity with up to `~2–3 min` cold boot) + Supabase Free (`500 MB` DB, `1 GB` Storage, `10 MB` per document upload, `45 MB` compressed / `60 MB` extracted backup ZIPs, `100 MB` default user quota, 7-day inactivity pause).
- **App Hosting:** Render Free backend and Vercel Hobby frontend deployments await final Git publication.

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Radix UI, Lucide React, React Router, React Hook Form, Zod
- **Backend:** Java 21, Spring Boot 3.4.2, Spring Security (OAuth2 Resource Server / JWKS), Spring Data JPA, Hibernate, PostgreSQL, Bean Validation, Maven Wrapper
- **Database & Storage:** PostgreSQL 17, Supabase Auth, Private Supabase Storage (`documents` & `backups`)

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [REST API Reference](docs/API.md)
- [Security Audit](docs/SECURITY.md)
- [Local Development](docs/DEVELOPMENT.md)
- [Testing Guide](docs/TESTING.md)
- [Deployment Checklist](docs/DEPLOYMENT.md)
- [Overnight Development Report](docs/OVERNIGHT_DEVELOPMENT_REPORT.md)

## Quick Start

```powershell
# Frontend (Mock Mode)
npm.cmd install
npm.cmd run dev

# Frontend checks
node --test src/utils/formatters.test.ts src/services/supabaseAuthClient.test.ts src/services/authRequestRunner.test.ts src/services/crossTabAuthSync.test.ts src/services/accountDeletionFlow.test.ts src/services/apiClient.test.ts
npm.cmd run lint
npm.cmd run build

# Backend checks (JDK 21)
cd backend
.\mvnw.cmd clean verify
```

See [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) for environment variables (`.env.example`, `backend/.env.example`) and local Supabase startup instructions.
