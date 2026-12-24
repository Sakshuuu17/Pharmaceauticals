-- PharmaSite — STRICTLY LOCAL-ONLY Fictional Demo Seed (Phase 2F.1.2.5.5)
-- WARNING:
--   1. NEVER run against staging or production databases.
--   2. NEVER place inside supabase/migrations/ or supabase/seed.sql.
--   3. All records below are 100% FICTIONAL local development data only.
--   4. Zero drug licences, pharmacist registrations, or real credentials are included.
--
-- MANUAL EXECUTION PROCEDURE (after verifying `supabase status` targets 127.0.0.1:55322 and linked_project is null):
--   PGPASSWORD=postgres psql -h 127.0.0.1 -p 55322 -U postgres -d postgres \
--     -v ON_ERROR_STOP=1 -c "SET pharmasite.local_demo_seed = 'true';" -f supabase/demo-seed.local.sql

BEGIN;

DO $$
DECLARE
  v_flag text := current_setting('pharmasite.local_demo_seed', true);
  v_server_ip text := host(inet_server_addr());
BEGIN
  IF v_flag IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'ABORTED: Set pharmasite.local_demo_seed = ''true'' after verifying local 127.0.0.1:55322 target.';
  END IF;

  IF current_database() <> 'postgres' THEN
    RAISE EXCEPTION 'ABORTED: Unexpected database % (expected local postgres).', current_database();
  END IF;

  IF v_server_ip IS NOT NULL AND v_server_ip NOT IN ('127.0.0.1', '::1') AND v_server_ip !~ '^(172\.|192\.168\.|10\.)' THEN
    RAISE EXCEPTION 'ABORTED: Refusing non-local server address %.', v_server_ip;
  END IF;
END;
$$;

INSERT INTO public.pharmacies (
  id,
  slug,
  legal_name,
  display_name,
  pharmacy_type,
  status,
  address_line,
  district,
  city,
  pincode,
  public_phone,
  public_email,
  operating_hours,
  description,
  storefront_image_doc_id,
  last_stock_published_at
) VALUES (
  'dddddddd-1111-4111-8111-aaaaaaaaaaaa',
  'aarogya-pharmacy-demo',
  'Aarogya Pharmacy [FICTIONAL LOCAL DEMO ONLY]',
  'Aarogya Pharmacy',
  'retail',
  'approved_active',
  'Shop 12, Demo Market, Gomti Nagar',
  'Lucknow',
  'Lucknow',
  '226010',
  '0000000000',
  'demo@example.invalid',
  '{"daily": "9 AM–9 PM"}'::jsonb,
  'Fictional local development demo storefront for Aarogya Pharmacy, Gomti Nagar, Lucknow, Uttar Pradesh. Not a real pharmacy.',
  NULL,
  NULL
)
ON CONFLICT (slug) DO UPDATE SET
  legal_name = EXCLUDED.legal_name,
  display_name = EXCLUDED.display_name,
  pharmacy_type = EXCLUDED.pharmacy_type,
  status = EXCLUDED.status,
  address_line = EXCLUDED.address_line,
  district = EXCLUDED.district,
  city = EXCLUDED.city,
  pincode = EXCLUDED.pincode,
  public_phone = EXCLUDED.public_phone,
  public_email = EXCLUDED.public_email,
  operating_hours = EXCLUDED.operating_hours,
  description = EXCLUDED.description;

UPDATE public.platform_settings
SET value = '"aarogya-pharmacy-demo"'::jsonb
WHERE key = 'client_pharmacy_slug';

UPDATE public.platform_settings
SET value = 'false'::jsonb
WHERE key = 'public_stock_enabled';

COMMIT;
