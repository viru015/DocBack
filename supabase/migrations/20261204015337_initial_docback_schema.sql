-- DocBack Initial Database Schema (Phase 2 Preparation)
-- Uses Supabase Auth (auth.users) for identity.
-- Enforces strict per-user isolation via composite ownership constraints and Row Level Security.

-- Ensure pgcrypto / uuid helpers are available in extensions schema
CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ============================================================================
-- 1. Shared trigger function for updated_at timestamps
-- ============================================================================
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 2. Tables
-- ============================================================================

-- 2.1 profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) BETWEEN 1 AND 120),
  email text NULL CHECK (email IS NULL OR char_length(trim(email)) BETWEEN 3 AND 320),
  education_level text NOT NULL DEFAULT 'Undergraduate'
    CHECK (education_level IN ('High School', 'Undergraduate', 'Postgraduate', 'Doctoral')),
  institution text CHECK (institution IS NULL OR char_length(trim(institution)) <= 200),
  academic_year text CHECK (academic_year IS NULL OR char_length(trim(academic_year)) <= 120),
  student_id_label text CHECK (student_id_label IS NULL OR char_length(trim(student_id_label)) <= 80),
  storage_quota_bytes bigint NOT NULL DEFAULT 2147483648 CHECK (storage_quota_bytes > 0),
  notification_preferences jsonb NOT NULL DEFAULT jsonb_build_object(
    'expiryAlerts', true,
    'reminderEmails', true,
    'backupSummaries', false,
    'securityNotices', true
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2.2 folders
CREATE TABLE public.folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  parent_folder_id uuid NULL,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  description text CHECK (description IS NULL OR char_length(description) <= 500),
  color text NOT NULL DEFAULT 'blue'
    CHECK (color IN ('blue', 'teal', 'indigo', 'amber', 'slate')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_folders_id_user UNIQUE (id, user_id),
  CONSTRAINT chk_folders_no_self_parent CHECK (parent_folder_id IS NULL OR parent_folder_id <> id),
  CONSTRAINT fk_folders_parent_owner
    FOREIGN KEY (parent_folder_id, user_id)
    REFERENCES public.folders (id, user_id)
    ON DELETE SET NULL (parent_folder_id)
);

-- Prevent duplicate folder names within the same parent for the same user (case-insensitive)
CREATE UNIQUE INDEX uq_folders_user_parent_name
  ON public.folders (user_id, COALESCE(parent_folder_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(trim(name)));

-- 2.3 categories (per-user categories, seeded with the 6 default DocBack categories)
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 60),
  slug text NOT NULL CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  description text CHECK (description IS NULL OR char_length(description) <= 300),
  is_system boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_categories_id_user UNIQUE (id, user_id),
  CONSTRAINT uq_categories_user_slug UNIQUE (user_id, slug)
);

CREATE UNIQUE INDEX uq_categories_user_name_ci
  ON public.categories (user_id, lower(trim(name)));

-- 2.4 documents
CREATE TABLE public.documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  folder_id uuid NULL,
  category_id uuid NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 255),
  file_name text NOT NULL CHECK (char_length(trim(file_name)) BETWEEN 1 AND 255),
  file_type text NOT NULL CHECK (file_type IN ('PDF', 'JPG', 'JPEG', 'PNG')),
  mime_type text NOT NULL
    CHECK (mime_type IN ('application/pdf', 'image/jpeg', 'image/jpg', 'image/png')),
  file_size_bytes bigint NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 20971520),
  storage_bucket text NOT NULL DEFAULT 'documents' CHECK (storage_bucket = 'documents'),
  storage_path text NOT NULL UNIQUE
    CHECK (
      char_length(trim(storage_path)) > 0
      AND starts_with(storage_path, user_id::text || '/')
      AND position('..' in storage_path) = 0
    ),
  checksum_sha256 text CHECK (checksum_sha256 IS NULL OR checksum_sha256 ~ '^[a-fA-F0-9]{64}$'),
  page_count integer CHECK (page_count IS NULL OR page_count > 0),
  issue_date date,
  expiry_date date,
  description text CHECK (description IS NULL OR char_length(description) <= 2000),
  is_archived boolean NOT NULL DEFAULT false,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_documents_id_user UNIQUE (id, user_id),
  CONSTRAINT chk_documents_dates
    CHECK (expiry_date IS NULL OR issue_date IS NULL OR expiry_date >= issue_date),
  CONSTRAINT fk_documents_folder_owner
    FOREIGN KEY (folder_id, user_id)
    REFERENCES public.folders (id, user_id)
    ON DELETE SET NULL (folder_id),
  CONSTRAINT fk_documents_category_owner
    FOREIGN KEY (category_id, user_id)
    REFERENCES public.categories (id, user_id)
    ON DELETE RESTRICT
);

-- 2.5 tags
CREATE TABLE public.tags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 50),
  color text NOT NULL DEFAULT 'slate'
    CHECK (color IN ('blue', 'teal', 'indigo', 'amber', 'slate')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_tags_id_user UNIQUE (id, user_id)
);

CREATE UNIQUE INDEX uq_tags_user_name_ci
  ON public.tags (user_id, lower(trim(name)));

-- 2.6 document_tags (join table enforcing both document and tag belong to same user)
CREATE TABLE public.document_tags (
  document_id uuid NOT NULL,
  tag_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, tag_id),
  CONSTRAINT fk_document_tags_document_owner
    FOREIGN KEY (document_id, user_id)
    REFERENCES public.documents (id, user_id)
    ON DELETE CASCADE,
  CONSTRAINT fk_document_tags_tag_owner
    FOREIGN KEY (tag_id, user_id)
    REFERENCES public.tags (id, user_id)
    ON DELETE CASCADE
);

-- 2.7 reminders
CREATE TABLE public.reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  document_id uuid NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 255),
  reminder_type text NOT NULL CHECK (
    reminder_type IN (
      'Exam & Academic',
      'Document Renewal',
      'Scholarship & Aid',
      'Career & Internship',
      'Fee Deadline',
      'General'
    )
  ),
  due_at timestamptz NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  notes text CHECK (notes IS NULL OR char_length(notes) <= 2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_reminders_id_user UNIQUE (id, user_id),
  CONSTRAINT chk_reminders_completed_at
    CHECK ((completed = false AND completed_at IS NULL) OR (completed = true)),
  CONSTRAINT fk_reminders_document_owner
    FOREIGN KEY (document_id, user_id)
    REFERENCES public.documents (id, user_id)
    ON DELETE SET NULL (document_id)
);

-- 2.8 backup_records
CREATE TABLE public.backup_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 255),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'completed', 'failed', 'restored')),
  format text NOT NULL DEFAULT 'zip' CHECK (format IN ('zip', 'tar.gz')),
  document_count integer NOT NULL DEFAULT 0 CHECK (document_count >= 0),
  folder_count integer NOT NULL DEFAULT 0 CHECK (folder_count >= 0),
  total_size_bytes bigint NOT NULL DEFAULT 0 CHECK (total_size_bytes >= 0),
  storage_bucket text NOT NULL DEFAULT 'backups' CHECK (storage_bucket = 'backups'),
  storage_path text NULL UNIQUE
    CHECK (
      storage_path IS NULL
      OR (
        starts_with(storage_path, user_id::text || '/')
        AND position('..' in storage_path) = 0
      )
    ),
  error_message text CHECK (error_message IS NULL OR char_length(error_message) <= 1000),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_backup_records_id_user UNIQUE (id, user_id)
);

-- 2.9 activity_logs (append-only audit history)
CREATE TABLE public.activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  entity_type text NOT NULL
    CHECK (entity_type IN ('profile', 'folder', 'category', 'document', 'tag', 'reminder', 'backup', 'auth')),
  entity_id uuid,
  action text NOT NULL CHECK (char_length(trim(action)) BETWEEN 1 AND 100),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- 3. Indexes
-- ============================================================================
CREATE INDEX idx_folders_user_id ON public.folders (user_id);
CREATE INDEX idx_folders_user_parent ON public.folders (user_id, parent_folder_id);

CREATE INDEX idx_categories_user_id ON public.categories (user_id);

CREATE INDEX idx_documents_user_uploaded ON public.documents (user_id, uploaded_at DESC);
CREATE INDEX idx_documents_user_folder ON public.documents (user_id, folder_id);
CREATE INDEX idx_documents_user_category ON public.documents (user_id, category_id);
CREATE INDEX idx_documents_user_archived ON public.documents (user_id, is_archived);
CREATE INDEX idx_documents_user_expiry
  ON public.documents (user_id, expiry_date)
  WHERE expiry_date IS NOT NULL;

CREATE INDEX idx_tags_user_id ON public.tags (user_id);

CREATE INDEX idx_document_tags_user_tag ON public.document_tags (user_id, tag_id);
CREATE INDEX idx_document_tags_user_doc ON public.document_tags (user_id, document_id);

CREATE INDEX idx_reminders_user_status_due ON public.reminders (user_id, completed, due_at);
CREATE INDEX idx_reminders_user_document ON public.reminders (user_id, document_id);

CREATE INDEX idx_backup_records_user_created ON public.backup_records (user_id, created_at DESC);

CREATE INDEX idx_activity_logs_user_created ON public.activity_logs (user_id, created_at DESC);
CREATE INDEX idx_activity_logs_user_entity ON public.activity_logs (user_id, entity_type, entity_id);

-- ============================================================================
-- 4. Updated-at Triggers
-- ============================================================================
CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_folders_updated_at
  BEFORE UPDATE ON public.folders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_documents_updated_at
  BEFORE UPDATE ON public.documents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_tags_updated_at
  BEFORE UPDATE ON public.tags
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_reminders_updated_at
  BEFORE UPDATE ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_backup_records_updated_at
  BEFORE UPDATE ON public.backup_records
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. New Auth User Bootstrap Trigger (Profile + Default Categories)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_full_name text;
  v_email text;
BEGIN
  v_email := NULLIF(trim(COALESCE(NEW.email, '')), '');
  v_full_name := COALESCE(
    NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), ''),
    NULLIF(split_part(COALESCE(v_email, ''), '@', 1), ''),
    'Student'
  );

  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, left(v_full_name, 120), CASE WHEN v_email IS NOT NULL THEN left(v_email, 320) ELSE NULL END)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.categories (user_id, name, slug, description, is_system)
  VALUES
    (NEW.id, 'Academic', 'academic', 'Marksheets, transcripts, admit cards, and semester grade reports.', true),
    (NEW.id, 'Identity', 'identity', 'University ID cards, library passes, and verification records.', true),
    (NEW.id, 'Certificates', 'certificates', 'Course completions, hackathon awards, and merit certificates.', true),
    (NEW.id, 'Career', 'career', 'Resumes, CVs, internship offer letters, and recommendation letters.', true),
    (NEW.id, 'Financial', 'financial', 'Tuition receipts, scholarship letters, and hostel fee statements.', true),
    (NEW.id, 'Others', 'others', 'Miscellaneous academic forms, schedules, and personal reference files.', true)
  ON CONFLICT (user_id, slug) DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- 6. Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_tags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.backup_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- profiles
CREATE POLICY "Users can view own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id);

CREATE POLICY "Users can insert own profile"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = id);

CREATE POLICY "Users can update own profile"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = id)
  WITH CHECK ((SELECT auth.uid()) = id);

-- Prevent authenticated clients from self-modifying server-managed quota or auth-synced email
REVOKE INSERT, UPDATE ON public.profiles FROM authenticated;
GRANT INSERT (
  id,
  full_name,
  email,
  education_level,
  institution,
  academic_year,
  student_id_label,
  notification_preferences
) ON public.profiles TO authenticated;
GRANT UPDATE (
  full_name,
  education_level,
  institution,
  academic_year,
  student_id_label,
  notification_preferences
) ON public.profiles TO authenticated;

-- folders
CREATE POLICY "Users can view own folders"
  ON public.folders FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own folders"
  ON public.folders FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own folders"
  ON public.folders FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own folders"
  ON public.folders FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- categories
CREATE POLICY "Users can view own categories"
  ON public.categories FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create custom categories"
  ON public.categories FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id AND is_system = false);

CREATE POLICY "Users can update own custom categories"
  ON public.categories FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND is_system = false)
  WITH CHECK ((SELECT auth.uid()) = user_id AND is_system = false);

CREATE POLICY "Users can delete own custom categories"
  ON public.categories FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id AND is_system = false);

-- documents
CREATE POLICY "Users can view own documents"
  ON public.documents FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own documents"
  ON public.documents FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own documents"
  ON public.documents FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own documents"
  ON public.documents FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- tags
CREATE POLICY "Users can view own tags"
  ON public.tags FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own tags"
  ON public.tags FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own tags"
  ON public.tags FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own tags"
  ON public.tags FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- document_tags
CREATE POLICY "Users can view own document tags"
  ON public.document_tags FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can attach tags to own documents"
  ON public.document_tags FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can remove tags from own documents"
  ON public.document_tags FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- reminders
CREATE POLICY "Users can view own reminders"
  ON public.reminders FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own reminders"
  ON public.reminders FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own reminders"
  ON public.reminders FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own reminders"
  ON public.reminders FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- backup_records
CREATE POLICY "Users can view own backup records"
  ON public.backup_records FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create own backup records"
  ON public.backup_records FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update own backup records"
  ON public.backup_records FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete own backup records"
  ON public.backup_records FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- activity_logs (append-only for authenticated users; no UPDATE/DELETE policies)
CREATE POLICY "Users can view own activity logs"
  ON public.activity_logs FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert own activity logs"
  ON public.activity_logs FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);
