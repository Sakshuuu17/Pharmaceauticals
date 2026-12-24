-- Migration 002: Identity, Global Roles, Platform Settings, Auth Helpers & Signup Trigger
-- Phase 2B.2 Corrections: SQL-AUD-02 (app_internal schema + REVOKE FROM PUBLIC), SQL-AUD-05, SQL-AUD-06

CREATE SCHEMA IF NOT EXISTS app_internal;
REVOKE ALL ON SCHEMA app_internal FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA app_internal TO authenticated;

CREATE TABLE public.user_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
  full_name text NOT NULL,
  phone text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  role public.global_role NOT NULL,
  granted_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);

CREATE TABLE public.platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  is_public boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value, is_public) VALUES
  ('stale_stock_days', '7'::jsonb, true),
  ('enable_hospital_ptr_ptc', 'false'::jsonb, true),
  ('maintenance_banner', '{"enabled": false, "message": ""}'::jsonb, true)
ON CONFLICT (key) DO NOTHING;

-- Trigger helper (SQL-AUD-02: revoke PUBLIC execute)
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_user_profiles_updated_at
  BEFORE UPDATE ON public.user_profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_platform_settings_updated_at
  BEFORE UPDATE ON public.platform_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- SQL-AUD-06: Atomic auth.users -> public.user_profiles signup trigger
CREATE OR REPLACE FUNCTION app_internal.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  INSERT INTO public.user_profiles (id, full_name, status)
  VALUES (
    NEW.id,
    COALESCE(NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''), NEW.email, 'User'),
    'active'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION app_internal.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION app_internal.handle_new_user();

-- SQL-AUD-02: Internal role helpers live in non-exposed `app_internal` schema (never callable as PostgREST RPC)
CREATE OR REPLACE FUNCTION app_internal.has_global_role(p_role public.global_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.user_profiles up ON up.id = ur.user_id
    WHERE ur.user_id = auth.uid()
      AND ur.role = p_role
      AND up.status = 'active'
  );
$$;
REVOKE ALL ON FUNCTION app_internal.has_global_role(public.global_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_internal.has_global_role(public.global_role) TO authenticated;

CREATE OR REPLACE FUNCTION app_internal.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT app_internal.has_global_role('super_admin'::public.global_role);
$$;
REVOKE ALL ON FUNCTION app_internal.is_super_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_internal.is_super_admin() TO authenticated;

CREATE OR REPLACE FUNCTION app_internal.is_reviewer_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT app_internal.has_global_role('super_admin'::public.global_role)
      OR app_internal.has_global_role('support_reviewer'::public.global_role);
$$;
REVOKE ALL ON FUNCTION app_internal.is_reviewer_or_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION app_internal.is_reviewer_or_admin() TO authenticated;

-- RLS
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.user_profiles FROM anon, authenticated;
GRANT SELECT ON public.user_profiles TO authenticated;
GRANT UPDATE (full_name, phone) ON public.user_profiles TO authenticated;

CREATE POLICY user_profiles_select_own_or_admin
  ON public.user_profiles FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR app_internal.is_reviewer_or_admin());

CREATE POLICY user_profiles_update_own
  ON public.user_profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid() AND status = 'active')
  WITH CHECK (id = auth.uid());

REVOKE ALL ON public.user_roles FROM anon, authenticated;
GRANT SELECT ON public.user_roles TO authenticated;

CREATE POLICY user_roles_select_own_or_admin
  ON public.user_roles FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR app_internal.is_super_admin());

REVOKE ALL ON public.platform_settings FROM anon, authenticated;
GRANT SELECT ON public.platform_settings TO anon, authenticated;
GRANT UPDATE (value, updated_by) ON public.platform_settings TO authenticated;

-- Split anon vs authenticated policies so anon never calls is_reviewer_or_admin()
CREATE POLICY platform_settings_select_anon_public
  ON public.platform_settings FOR SELECT
  TO anon
  USING (is_public = true);

CREATE POLICY platform_settings_select_auth
  ON public.platform_settings FOR SELECT
  TO authenticated
  USING (is_public = true OR app_internal.is_reviewer_or_admin());

-- SQL-AUD-05: Enforce updated_by = auth.uid() in WITH CHECK
CREATE POLICY platform_settings_update_super_admin
  ON public.platform_settings FOR UPDATE
  TO authenticated
  USING (app_internal.is_super_admin())
  WITH CHECK (app_internal.is_super_admin() AND updated_by = auth.uid());
