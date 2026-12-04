-- DocBack Private Storage Buckets & Per-User Object Policies
-- Strictly private buckets (public = false). Zero public document storage.

-- 1. Create private buckets
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'documents',
  'documents',
  false,
  20971520, -- 20 MB
  ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'backups',
  'backups',
  false,
  524288000, -- 500 MB archive limit
  ARRAY['application/zip', 'application/x-zip-compressed', 'application/gzip']
)
ON CONFLICT (id) DO UPDATE SET
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage object RLS policies (path prefix must match authenticated user's UUID)
-- Example object path: <auth.uid()>/<document_id>/<filename>

CREATE POLICY "Users can view own private documents"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'documents'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Users can upload own private documents"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'documents'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Users can update own private documents"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'documents'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  )
  WITH CHECK (
    bucket_id = 'documents'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Users can delete own private documents"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'documents'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Users can view own private backups"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'backups'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

CREATE POLICY "Users can delete own private backups"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'backups'
    AND NOT starts_with(name, '/')
    AND position('..' in name) = 0
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );
