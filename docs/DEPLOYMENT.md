# DocBack Production Deployment Guide

## 1. Recommended Hosting Architecture

Because DocBack performs streaming disk-backed backup ZIP creation and restoration (up to `45 MB` compressed / `60 MB` extracted by default) alongside stateful JVM execution, **do not host the backend on short-timeout serverless edge functions**. Host each tier on a matching platform:

| Tier | Runtime | Recommended Hosts | Why |
| --- | --- | --- | --- |
| **Frontend SPA** | Static HTML/JS/CSS (`dist/`) | **Vercel**, **Cloudflare Pages**, or **Netlify** | Edge CDN caching, static serving, and SPA rewrites via `vercel.json` / `public/_headers`. |
| **Backend API** | Java 21 Spring Boot container (`backend/Dockerfile`) | **Render** (Docker Web Service), **Fly.io**, **Railway**, or **AWS ECS / Fargate** | Handles longer multipart/backup requests, provides `/tmp` scratch space for streaming archives, exposes `/api/health/ready`, and supports an optional `clamd` sidecar. |
| **Database, Auth & Storage** | Managed Postgres + GoTrue + Private Storage | **Supabase** | Enforces Row Level Security (RLS), composite foreign keys, JWKS (`ES256`/`RS256`) JWT verification, and private `documents` + `backups` buckets. |

---

## 2. Environment Variable Matrix

### Frontend (`VITE_*` — Public Browser Bundle Only)
Set these in your static host dashboard (e.g. Vercel / Cloudflare Pages / Netlify). See [.env.example](../.env.example):
- `VITE_DATA_MODE=api` *(must be `api` in production; `mock` uses browser `localStorage` only)*
- `VITE_API_BASE_URL=https://your-backend-api.example.com` *(exact HTTPS origin of the Spring Boot API, no trailing slash)*
- `VITE_SUPABASE_URL=https://<your-project-ref>.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<your-supabase-anon-or-publishable-key>`
- **NEVER** expose `SUPABASE_SERVICE_ROLE_KEY` or `DB_PASSWORD` in frontend build settings.

### Backend (Spring Boot Secrets — Server Environment Only)
See [backend/.env.example](../backend/.env.example) and [render.yaml](../render.yaml):
- `SPRING_PROFILES_ACTIVE=prod`
- `PORT` *(injected automatically by Render or your container platform; `backend/Dockerfile` forwards `-Dserver.port="${PORT:-${SERVER_PORT:-8080}}"`)*
- `DB_URL=jdbc:postgresql://<supabase-pooler-host>:5432/postgres?sslmode=require` *(Session Pooler recommended for JPA/Hibernate + HikariCP; keep `sslmode=require`)*
- `DB_USER=postgres.<your-project-ref>`
- `DB_PASSWORD=<your-db-password>`
- `DB_POOL_MAX=4`, `DB_POOL_MIN_IDLE=1`
- `DOCBACK_CORS_ORIGINS=https://your-frontend.example.com` *(exact frontend HTTPS origin(s), comma-separated)*
- `SUPABASE_URL=https://<your-project-ref>.supabase.co`
- `SUPABASE_JWT_ISSUER=https://<your-project-ref>.supabase.co/auth/v1`
- `SUPABASE_JWKS_URI=https://<your-project-ref>.supabase.co/auth/v1/.well-known/jwks.json`
- `SUPABASE_JWT_AUDIENCE=authenticated`
- `SUPABASE_SERVICE_ROLE_KEY=<your-service-role-key>`
- `SUPABASE_DOCUMENTS_BUCKET=documents`
- `SUPABASE_BACKUPS_BUCKET=backups`
- `SUPABASE_SIGNED_URL_EXPIRY_SECONDS=120`
- `DOCBACK_MAX_UPLOAD_BYTES=10485760` *(10 MB per document upload)*
- `DOCBACK_MAX_BACKUP_UPLOAD_BYTES=47185920` *(45 MB compressed backup archive, fitting Supabase Free 50 MB upload bounds)*
- `DOCBACK_MAX_BACKUP_UNCOMPRESSED_BYTES=62914560` *(60 MB extracted archive limit safe for 512 MB RAM containers)*
- `DOCBACK_RATE_LIMIT_ENABLED=true`, `DOCBACK_RATE_LIMIT_FILE_RPM=20`, `DOCBACK_RATE_LIMIT_GENERAL_RPM=90`
- Optional AV daemon: `DOCBACK_CLAMAV_ENABLED=false` (set `true` with `DOCBACK_CLAMAV_HOST` / `DOCBACK_CLAMAV_PORT=3310` when running a ClamAV sidecar)

---

## 3. Deployment Sequence

1. **Apply Database & Storage Migrations:**
   - Apply the migrations under `supabase/migrations/` to your target Supabase project using the Supabase CLI after reviewing changes with `--dry-run`:
     ```powershell
     npx.cmd supabase migration list --remote --password $env:SUPABASE_DB_PASSWORD
     npx.cmd supabase db push --remote --dry-run --password $env:SUPABASE_DB_PASSWORD
     npx.cmd supabase db push --remote --password $env:SUPABASE_DB_PASSWORD
     Remove-Item Env:SUPABASE_DB_PASSWORD
     ```
   - Verify the private `documents` (`10 MB`) and `backups` (`45 MB`) buckets and RLS policies are active with no Security Advisor warnings.

2. **Configure Supabase Auth URLs & Refresh Token Rotation:**
   - **Site URL:** Your production frontend origin (`https://your-frontend.example.com`)
   - **Additional Redirect URLs:** `https://your-frontend.example.com/login` and `https://your-frontend.example.com/auth/callback` (add preview URL patterns if preview deployments are enabled)
   - Keep **Refresh Token Rotation** enabled; `supabaseAuthClient.ts` deduplicates concurrent refreshes via a single-flight lock (`60s` expiry leeway), persists rotated tokens safely, and clears invalid sessions cleanly.

3. **Build & Verify Locally Before Release:**
   ```powershell
   npm.cmd ci
   npm.cmd run lint
   npx.cmd tsc -b
   node --test src/utils/formatters.test.ts src/services/supabaseAuthClient.test.ts src/services/authRequestRunner.test.ts src/services/crossTabAuthSync.test.ts src/services/accountDeletionFlow.test.ts src/services/apiClient.test.ts
   npm.cmd run build

   # Ensure JAVA_HOME points to JDK 21+
   Push-Location backend
   .\mvnw.cmd clean verify
   Pop-Location
   ```

4. **Deploy Backend Container on Render ([render.yaml](../render.yaml) & [backend/Dockerfile](../backend/Dockerfile)):**
   - Runtime: `Docker`, Plan: `Free` (`512 MB` RAM, shared CPU), Dockerfile path: `backend/Dockerfile`, Docker context: `backend`, Health Check Path: `/api/health/ready`.
   - Choose a Render region close to your hosted Supabase database region for low query latency.
   - Free-tier JVM & concurrency tuning: `-Xms96m -Xmx208m -XX:MaxMetaspaceSize=100m -XX:ReservedCodeCacheSize=48m -Xss512k -XX:+UseSerialGC`, `DB_POOL_MAX=4`, `DB_POOL_MIN_IDLE=1`, `TOMCAT_MAX_THREADS=20`, backup bounds `45 MB` compressed / `60 MB` extracted, and Docker `HEALTHCHECK --start-period=180s`.
   - Verify `GET https://<your-backend-service>/api/health/ready` returns `200 OK` (`{"status":"UP","database":"UP"}`).

5. **Deploy Frontend Static Bundle on Vercel ([vercel.json](../vercel.json)):**
   - Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`, Node.js `20.x+`.
   - Set `VITE_DATA_MODE=api`, `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
   - If your deployed backend URL differs from the default hostname in [vercel.json](../vercel.json) and [public/_headers](../public/_headers), update the `connect-src` CSP directive to include your exact backend HTTPS origin.
   - Confirm `DOCBACK_CORS_ORIGINS` on Render matches your production frontend HTTPS origin.

6. **Post-Deploy Smoke Check ([scripts/smoke-test-prod.mjs](../scripts/smoke-test-prod.mjs)):**
   - Run against your deployed backend using disposable credentials and backend admin cleanup:
     ```powershell
     node scripts/smoke-test-prod.mjs
     ```

---

## 4. Rollback Guidance

- **Frontend Rollback:** Re-promote the previous static deployment snapshot in Vercel / Cloudflare Pages / Netlify (instant atomic CDN switch).
- **Backend Rollback:** Re-deploy the previous container image snapshot. Because `spring.jpa.hibernate.ddl-auto=validate` does not mutate database schemas and backup manifests use additive compatible fields, rolling back minor releases is safe when schema changes are additive.
- **Database Rollback:** Never run destructive resets in production. Restore pre-migration database backups from Supabase PITR / daily snapshots or apply a forward compensating migration if a schema change causes regressions.
