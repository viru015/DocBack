# DocBack Production Deployment Guide & Hosted Status

## 1. Current Hosted Status (`xwudgdxctxfvudxilwrg`)

- **Target Project Ref:** `xwudgdxctxfvudxilwrg` (`ap-northeast-1` / Tokyo, Postgres `17.12.0.002`)
- **Migration Status:** **APPLIED & VERIFIED** — All 4 versioned migrations (`20261204015337`, `20261204015452`, `20261205010000`, `20261205020600`) are pushed and verified matching on `xwudgdxctxfvudxilwrg` (9 tables with RLS, hardened `handle_new_user()` trigger, private `documents` `10 MB` & `backups` `45 MB` buckets, `100 MB` default user quota, `0` Security Advisor issues).
- **Local Network Note:**
  - Direct host `db.xwudgdxctxfvudxilwrg.supabase.co` resolves to IPv6-only (`2406:da14:...`), unreachable on IPv4-only networks.
  - Some restrictive Wi-Fi/ISP networks reset (`ECONNRESET`) PostgreSQL TLS handshakes on `aws-1-ap-northeast-1.pooler.supabase.com:5432`; running `supabase` CLI DB commands from an unrestricted network/mobile hotspot works cleanly.
  - HTTPS port `443` (`xwudgdxctxfvudxilwrg.supabase.co:443`) completes `TLSv1.3` cleanly.

---

## 2. Recommended Hosting Architecture

Because DocBack uses streaming disk-backed backup ZIP creation/restoration (up to `45 MB` compressed / `60 MB` extracted) and stateful JVM execution, **do not host the backend on serverless request-timeout-bound edge workers**. Host each tier cleanly on its matching platform:

| Tier | Runtime | Recommended Hosts | Why |
| --- | --- | --- | --- |
| **Frontend SPA** | Static HTML/JS/CSS (`dist/`) | **Vercel**, **Cloudflare Pages**, or **Netlify** | Global CDN edge caching, zero-cost static serving, clean SPA rewrites via `vercel.json` / `public/_headers`. |
| **Backend API** | Java 21 Spring Boot container (`backend/Dockerfile`) | **Render** (Docker Web Service), **Fly.io**, **Railway**, or **AWS ECS / Fargate** | Long-lived HTTP uploads/restores (no 10s serverless cutoff), temp disk `/tmp` for streaming ZIPs, `HEALTHCHECK` on `/api/health/ready`, optional `clamd` sidecar container. |
| **Database, Auth & Storage** | Managed Postgres 17 + GoTrue + Private Storage | **Hosted Supabase** (`ap-northeast-1`) | Enforces RLS, composite FKs, JWKS (`ES256`/`RS256`) auth, and private `documents` + `backups` buckets. |

---

## 3. Environment Variable Matrix

### Frontend (`VITE_*` — Public Browser Bundle Only)
Set in your static host dashboard (Vercel / Cloudflare Pages / Netlify). See [.env.example](../.env.example):
- `VITE_DATA_MODE=api` *(must be `api` in production; `mock` uses browser `localStorage` only)*
- `VITE_API_BASE_URL=https://api.docback.example.com` *(exact HTTPS origin of the Spring Boot API, no trailing slash)*
- `VITE_SUPABASE_URL=https://your-project-ref.supabase.co`
- `VITE_SUPABASE_ANON_KEY=<supabase-anon-or-publishable-key>`
- **NEVER** define `SUPABASE_SERVICE_ROLE_KEY` or `DB_PASSWORD` in frontend build settings.

### Backend (Spring Boot Secrets — Private Server Environment Only)
See [backend/.env.example](../backend/.env.example) and [render.yaml](../render.yaml):
- `SPRING_PROFILES_ACTIVE=prod`
- `PORT` *(injected automatically by Render, e.g. `10000`; `backend/Dockerfile` passes `-Dserver.port="${PORT:-${SERVER_PORT:-8080}}"` so Render's `PORT` always matches `HEALTHCHECK` and Tomcat)*
- `DB_URL=jdbc:postgresql://aws-1-ap-northeast-1.pooler.supabase.com:5432/postgres?sslmode=require` *(Session Pooler recommended for JPA/Hibernate + HikariCP; append `sslmode=require`)*
- `DB_USER=postgres.<project-ref>`
- `DB_PASSWORD=<db-password>`
- `DB_POOL_MAX=4`, `DB_POOL_MIN_IDLE=1`
- `DOCBACK_CORS_ORIGINS=https://your-app.vercel.app` *(exact frontend HTTPS origin(s), comma-separated)*
- `SUPABASE_URL=https://your-project-ref.supabase.co`
- `SUPABASE_JWT_ISSUER=https://your-project-ref.supabase.co/auth/v1`
- `SUPABASE_JWKS_URI=https://your-project-ref.supabase.co/auth/v1/.well-known/jwks.json`
- `SUPABASE_JWT_AUDIENCE=authenticated`
- `SUPABASE_SERVICE_ROLE_KEY=your-service-role-secret`
- `SUPABASE_DOCUMENTS_BUCKET=documents`
- `SUPABASE_BACKUPS_BUCKET=backups`
- `SUPABASE_SIGNED_URL_EXPIRY_SECONDS=120`
- `DOCBACK_MAX_UPLOAD_BYTES=10485760` *(10 MB per document upload)*
- `DOCBACK_MAX_BACKUP_UPLOAD_BYTES=47185920` *(45 MB compressed backup archive, fitting Supabase Free's 50 MB max file limit)*
- `DOCBACK_MAX_BACKUP_UNCOMPRESSED_BYTES=62914560` *(60 MB extracted archive limit safe for 512 MB RAM containers)*
- `DOCBACK_RATE_LIMIT_ENABLED=true`, `DOCBACK_RATE_LIMIT_FILE_RPM=20`, `DOCBACK_RATE_LIMIT_GENERAL_RPM=90`
- Optional AV Daemon: `DOCBACK_CLAMAV_ENABLED=false` (set `true` with `DOCBACK_CLAMAV_HOST` / `DOCBACK_CLAMAV_PORT=3310` when running a ClamAV sidecar)

---

## 4. Exact Production Build & Deployment Sequence

1. **Hosted Supabase Migrations (`xwudgdxctxfvudxilwrg` — Completed for Initial 4 Migrations):**
   - Already applied & verified (`20261204015337`, `20261204015452`, `20261205010000`, `20261205020600`) with 9 tables, RLS enabled, hardened `handle_new_user()` trigger, private `documents` (`10 MB`) & `backups` (`45 MB`) buckets (`public = false`), `100 MB` default user quota, and `0` Security Advisor issues.
   - For future schema changes (from an unrestricted network after taking a logical backup):
     ```powershell
     npx.cmd supabase migration list --remote --password $env:SUPABASE_DB_PASSWORD
     npx.cmd supabase db push --remote --dry-run --password $env:SUPABASE_DB_PASSWORD
     npx.cmd supabase db push --remote --password $env:SUPABASE_DB_PASSWORD
     Remove-Item Env:SUPABASE_DB_PASSWORD
     ```

2. **Configure Supabase Auth URLs & Refresh Token Rotation:**
   - **Site URL:** `https://your-app.vercel.app`
   - **Additional Redirect URLs:** `https://your-app.vercel.app/login` (plus Vercel preview URLs `https://*-your-scope.vercel.app/login` if preview environments are enabled)
   - Keep **Refresh Token Rotation** enabled; `supabaseAuthClient.ts` deduplicates concurrent refreshes via a single-flight lock (`60s` expiry leeway), persists rotated tokens safely, and clears invalid sessions cleanly.

3. **Build & Verify Locally Before Release:**
   ```powershell
   npm.cmd ci
   npm.cmd run lint
   npx.cmd tsc -b
   node --test src/utils/formatters.test.ts src/services/supabaseAuthClient.test.ts src/services/apiClient.test.ts
   npm.cmd run build

   $env:JAVA_HOME = "C:\Users\VIRU\.jdks\ms-21.0.13.0.2"
   Push-Location backend
   .\mvnw.cmd clean verify
   Pop-Location
   ```

4. **Deploy Backend Container on Render ([render.yaml](../render.yaml) & [backend/Dockerfile](../backend/Dockerfile)):**
   - Runtime: `Docker`, Plan: `Free` (`512 MB` RAM, shared CPU), Dockerfile path: `backend/Dockerfile`, Docker context: `backend`, Health Check Path: `/api/health/ready`, Region: `Singapore` (closest to `ap-northeast-1`).
   - Free-tier JVM & concurrency tuning: `-Xms96m -Xmx208m -XX:MaxMetaspaceSize=100m -XX:ReservedCodeCacheSize=48m -Xss512k -XX:+UseSerialGC`, `DB_POOL_MAX=4`, `DB_POOL_MIN_IDLE=1`, `TOMCAT_MAX_THREADS=20`, backup bounds `45 MB` compressed / `60 MB` extracted, and Docker `HEALTHCHECK --start-period=180s`.
   - Verify `GET https://<render-service>.onrender.com/api/health/ready` returns `200 OK` (`{"status":"UP","database":"UP"}`).

5. **Deploy Frontend Static Bundle on Vercel ([vercel.json](../vercel.json)):**
   - Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`, Node.js `20.x+`.
   - Set `VITE_DATA_MODE=api`, `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_ANON_KEY`.
   - Confirm `DOCBACK_CORS_ORIGINS` on Render matches the final Vercel HTTPS origin (`https://your-app.vercel.app`).

6. **Post-Deploy Smoke Check ([scripts/smoke-test-prod.mjs](../scripts/smoke-test-prod.mjs)):**
   - Run using disposable credentials and backend admin cleanup:
     ```powershell
     node scripts/smoke-test-prod.mjs
     ```

---

## 5. Rollback Guidance

- **Frontend Rollback:** Re-promote the previous static deployment snapshot in Vercel / Cloudflare Pages / Netlify (instant atomic CDN switch).
- **Backend Rollback:** Re-deploy the previous immutable container image tag. Because `spring.jpa.hibernate.ddl-auto=validate` does not mutate database schemas and backup manifests use additive compatible fields, rolling back minor releases is safe as long as schema columns are additive.
- **Database Rollback:** Never run destructive resets in production. Restore pre-migration database backups from Supabase PITR / daily snapshots or apply a forward compensating migration if a schema change causes regressions.
