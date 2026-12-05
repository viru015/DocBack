# DocBack Local Development Guide

## Prerequisites

- **Node.js** 20+ (verified on v26.14.0) and **npm**
- **Java 21 LTS** (verified on OpenJDK 21; Maven Wrapper `backend/mvnw.cmd` downloads Maven 3.9.9 automatically)
- **Docker Desktop** with **WSL 2** (for local Supabase PostgreSQL, Auth, and Storage)

## 1. Start Local Supabase

```powershell
npx.cmd supabase start
npx.cmd supabase db reset
```

*(Note: If Supabase CLI `v3.5.0` fails pulling `postgrest:v17.1` from Docker Hub, pull `public.ecr.aws/supabase/postgrest:v16.6` and tag it locally as `public.ecr.aws/supabase/postgrest:v17.1` before running `supabase start`.)*

To regenerate TypeScript database types after schema changes:
```powershell
npx.cmd supabase gen types typescript --local > src/types/supabase.ts
```

## 2. Run the Spring Boot Backend

Copy `backend/.env.example` values into your shell session (never commit `.env` files):

```powershell
# Set JAVA_HOME to your JDK 21 installation path (if not already set globally)
# macOS/Linux: export JAVA_HOME="/path/to/jdk-21"
# PowerShell:  $env:JAVA_HOME = "<path-to-jdk-21>"
$env:DB_URL = "jdbc:postgresql://127.0.0.1:54322/postgres"
$env:DB_USER = "postgres"
$env:DB_PASSWORD = "<local-db-password>"
$env:SUPABASE_URL = "http://127.0.0.1:54321"
$env:SUPABASE_JWT_ISSUER = "http://127.0.0.1:54321/auth/v1"
$env:SUPABASE_JWKS_URI = "http://127.0.0.1:54321/auth/v1/.well-known/jwks.json"
$env:SUPABASE_SERVICE_ROLE_KEY = "<local-service-role-key>"

Push-Location backend
.\mvnw.cmd spring-boot:run
Pop-Location
```

## 3. Run the React Frontend

```powershell
# Optional: copy .env.example to .env.local (keep VITE_DATA_MODE=mock for offline UI preview)
npm.cmd install
npm.cmd run dev
```

*(Use `npm.cmd` on Windows PowerShell if execution policy restricts `npm.ps1`.)*
