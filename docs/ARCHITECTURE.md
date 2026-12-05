# DocBack Architecture

**Tagline:** Every important document, always within reach.

## 1. System Overview

DocBack uses a three-tier SaaS architecture tailored for school and college students:

```text
+---------------------------+        HTTPS / Bearer JWT         +----------------------------------+
|  Frontend (React + Vite)  |  -------------------------------> |  Backend (Java 21 + Spring Boot) |
|  - TypeScript, Tailwind   |                                   |  - Spring Security (ES256 JWKS)  |
|  - React Router, RHF, Zod |                                   |  - JPA / Hibernate (validate)    |
|  - Mock Mode / API Layer  |                                   |  - Magic-byte & ZIP validation   |
+-------------+-------------+                                   +--------+----------------+--------+
              |                                                          |                |
              | Auth (Signup / Sign-In / Refresh)                        | JDBC (TLS)     | Service-Role
              v                                                          v                v
+---------------------------+                                   +----------------+ +------------------+
|      Supabase Auth        |                                   |  PostgreSQL 17 | | Supabase Storage |
|  - auth.users             |                                   |  - 9 tables    | | - documents (prv)|
|  - ES256 JWKS signing     |                                   |  - RLS + FKs   | | - backups (prv)  |
+---------------------------+                                   +----------------+ +------------------+
```

## 2. Repository Layout

```text
DocBack/
├── src/                        # React + TypeScript + Vite frontend
│   ├── config/env.ts           # Frontend env config (VITE_DATA_MODE, VITE_API_BASE_URL, Supabase anon)
│   ├── components/             # Reusable UI primitives, common components, layouts
│   ├── context/                # ThemeContext & AppStateContext
│   ├── mock/                   # Centralized sample student mock dataset
│   ├── pages/                  # Route-level lazy-loaded pages (Landing, Auth, App)
│   ├── services/               # storageService (local mock), apiClient, supabaseAuthClient, docbackApi
│   ├── types/                  # App types + generated Supabase Database types (supabase.ts)
│   └── utils/                  # Constants, formatters, validation & Node unit tests
├── backend/                    # Spring Boot 3.4 + Java 21 REST API
│   ├── pom.xml                 # Maven build & dependencies
│   ├── mvnw / mvnw.cmd         # Maven Wrapper (Maven 3.9.9)
│   └── src/main/java/com/docback/
│       ├── config/             # SecurityConfig, RequestCorrelationFilter, DocBackProperties
│       ├── security/           # SupabaseJwtConfig, RecentAuthenticationValidator, CurrentUserService, SecurityRateLimitFilter
│       ├── entity/             # 9 JPA entities matching Supabase migrations
│       ├── repository/         # User-scoped Spring Data JPA repositories (incl. grouped N+1 count projections)
│       ├── dto/                # Bean-validated request & response DTOs
│       ├── service/            # DocumentService, BackupService, StorageQuotaService, AccountDeletionService, FileValidationService, StreamingStorageService, BackupArchiveService
│       ├── controller/         # REST endpoints under /api/*
│       └── exception/          # Centralized GlobalExceptionHandler & typed exceptions
├── supabase/
│   ├── config.jsonc            # Local Supabase CLI stack configuration
│   └── migrations/             # Versioned PostgreSQL + private storage migrations
└── docs/                       # Technical documentation & overnight report
```

## 3. Authentication & Data Flows

1. **Authentication & Session Lifecycle:** The client signs in via Supabase password or Google OAuth PKCE (`supabaseAuthClient.ts`), keeping session tokens in `sessionStorage` while `authRequestRunner.ts` enforces generation-checked single-flight token refresh and `crossTabAuthSync.ts` broadcasts non-token `auth:signed-out` events (`userId` + `authOrigin`) across tabs via `BroadcastChannel`.
2. **Backend Authorization & Correlation:** Every API request carries `X-Request-Id` (`RequestCorrelationFilter` MDC tracing) and `Authorization: Bearer <token>`. `SupabaseJwtConfig` validates `ES256`/`RS256` JWKS signature, `exp`/`nbf`, `iss`, `aud: "authenticated"`, and UUID `sub`. For `DELETE /api/profile`, `RecentAuthenticationValidator` additionally requires a password or OAuth `amr` timestamp within `5 minutes`.
3. **Upload & Quota Flow:** Frontend posts `multipart/form-data` to `POST /api/documents`. Spring Boot validates & scans to a temp file (`FileValidationService`, `FileScanService`), reserves quota via `StorageQuotaService` (`PESSIMISTIC_WRITE` + in-flight ledger without holding a DB connection across Storage HTTP), streams `<userId>/<documentId>/<safeFilename>` to the private `documents` bucket, and commits metadata in a short PostgreSQL transaction (rolling back Storage on DB failure).
4. **Backup, Verification & Account Deletion Flows:** `BackupService` streams ZIP creation/extraction on disk (`StreamingStorageService`, `BackupArchiveService`) and verifies per-document SHA-256 checksums on restore validation & execution (cleaning up uploaded backup objects if final metadata persistence fails). `DELETE /api/backups/{id}` purges Storage objects and DB records atomically, and `DELETE /api/profile` cleans UUID-prefixed objects across `documents` and `backups` buckets first, deletes the Supabase Auth identity, and then runs FK-ordered PostgreSQL cleanup.

```mermaid
sequenceDiagram
    participant UI as React SPA (Vercel)
    participant Auth as Supabase Auth (GoTrue)
    participant API as Spring Boot API (Render)
    participant DB as PostgreSQL 17
    participant Store as Private Storage

    UI->>Auth: Password or Google OAuth PKCE login
    Auth-->>UI: ES256 Access JWT (amr claim) + Refresh Token
    UI->>API: POST /api/documents (Bearer JWT + X-Request-Id)
    API->>DB: Reserve quota (short PESSIMISTIC_WRITE TX)
    API->>Store: Stream validated/scanned file outside DB TX
    API->>DB: Commit Document metadata & ActivityLog
    API-->>UI: 201 Created + X-Request-Id
```

## 4. Feature Implementation Status

| Component | Status |
| --- | --- |
| React + Vite UI (16 pages, Dark/Light themes, ErrorBoundary, lazy routes) | **Implemented and verified** (`npm.cmd run lint`, `npm.cmd run build`, Node tests) |
| Frontend API Layer & Dual-Mode Context (`AppStateContext`, `authRequestRunner`, `docbackApi`, `supabaseAuthClient`) | **Implemented & verified** (single-flight refresh, cross-tab logout sync, timeouts, `X-Request-Id`) |
| Local & Hosted PostgreSQL Schema + Private Storage Buckets (`xwudgdxctxfvudxilwrg`) | **Applied & Verified** (`4` migrations, 9 tables with RLS, Security Advisor `0` issues) |
| Spring Boot REST API (JWKS, Quota Ledger, Tags, Category Delete, SHA-256 Backup/Restore/Delete, Reauthenticated Account Deletion) | **Implemented & verified** (`mvnw.cmd test` JUnit + MockMvc suite) |
