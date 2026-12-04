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
│       ├── config/             # SecurityConfig, DocBackProperties
│       ├── security/           # SupabaseJwtConfig (JWKS ES256/RS256), CurrentUserService, handlers
│       ├── entity/             # 9 JPA entities matching Supabase migrations
│       ├── repository/         # User-scoped Spring Data JPA repositories
│       ├── dto/                # Bean-validated request & response DTOs
│       ├── service/            # Business logic, FileValidationService, StorageService, BackupArchiveService
│       ├── controller/         # REST endpoints under /api/*
│       └── exception/          # Centralized GlobalExceptionHandler & typed exceptions
├── supabase/
│   ├── config.jsonc            # Local Supabase CLI stack configuration
│   └── migrations/             # Versioned PostgreSQL + private storage migrations
└── docs/                       # Technical documentation & overnight report
```

## 3. Authentication & Data Flow

1. **Authentication:** The client signs in with Supabase Auth (`POST /auth/v1/token?grant_type=password`), receiving an `ES256` signed JWT containing `sub` (user UUID), `iss`, `aud: "authenticated"`, and `exp`.
2. **Backend Authorization:** The frontend sends `Authorization: Bearer <token>` to Spring Boot. `SupabaseJwtConfig` fetches public keys from Supabase's JWKS endpoint and validates signature, expiration, issuer, audience, and UUID `sub`. `CurrentUserService` extracts `userId` exclusively from the validated JWT.
3. **Upload Flow:** Frontend posts `multipart/form-data` to `POST /api/documents`. Spring Boot validates file size (`<= 10 MB`), extension, MIME type, and file magic bytes (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`), constructs `<userId>/<documentId>/<safeFilename>`, uploads to the private `documents` bucket, and persists metadata in PostgreSQL. If DB persistence fails, the uploaded object is rolled back.
4. **Download Flow:** Frontend calls `POST /api/documents/{id}/download`. Spring Boot verifies ownership (`findByIdAndUserId`), requests a short-lived signed URL (`120s`) from private Supabase Storage, logs an audit entry, and returns the URL to the client.

## 4. Feature Implementation Status

| Component | Status |
| --- | --- |
| React + Vite UI (16 pages, Dark/Light themes, lazy routes) | **Implemented and tested** (`VITE_DATA_MODE=mock` default; `VITE_DATA_MODE=api` browser-verified) |
| Frontend API Layer & Dual-Mode Context (`AppStateContext`, `docbackApi`, `supabaseAuthClient`) | **Implemented & verified** (type-checked, linted, built, and browser QA verified against live local API + Supabase) |
| Local Supabase PostgreSQL Schema & Private Storage Buckets | **Implemented and tested** locally |
| Spring Boot REST API + JWKS + Tags + Custom Category Delete + Streaming Backup/Restore + Rate Limit + Scan | **Implemented and tested** (`mvnw.cmd clean verify` 34/34 passing + constrained `512 MB` Docker & live Postgres 17 / Storage E2E passing) |
| Hosted Supabase Deployment (`xwudgdxctxfvudxilwrg`) | **Applied & Verified** (`4` migrations pushed, Security Advisor `0` issues, signup + `100 MB` quota verified) |
