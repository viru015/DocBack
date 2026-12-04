-- Forward-only migration aligning database user quotas and private Storage bucket
-- size caps with Supabase Free (50 MB max single file upload, 1 GB project storage)
-- and Render Free (512 MB RAM) without touching existing migrations, RLS, or policies.

-- 1. Align private bucket limits (keep public = false and allowed_mime_types intact)
UPDATE storage.buckets
SET file_size_limit = 10485760, -- 10 MB per document upload
    public = false
WHERE id = 'documents';

UPDATE storage.buckets
SET file_size_limit = 47185920, -- 45 MB compressed backup archive (< 50 MB Supabase Free cap)
    public = false
WHERE id = 'backups';

-- 2. Reduce default per-user storage quota for new accounts to 100 MB
ALTER TABLE public.profiles
  ALTER COLUMN storage_quota_bytes SET DEFAULT 104857600;
