-- PharmaSite — Deterministic Fictional Local Seed Data (Phase 2B.1)
-- WARNING: LOCAL TESTING ONLY. All names, licences, and UPPC numbers are 100% FICTIONAL.

INSERT INTO public.medicine_categories (id, name, slug, is_active) VALUES
  ('11111111-1111-4111-8111-111111111101', 'Analgesics & Antipyretics', 'analgesics-antipyretics', true),
  ('11111111-1111-4111-8111-111111111102', 'Antibiotics (Informational)', 'antibiotics', true),
  ('11111111-1111-4111-8111-111111111103', 'Chronic Care & Diabetes', 'chronic-care-diabetes', true)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.medicines (id, category_id, brand_name, generic_name, manufacturer, dosage_form, strength, is_verified_master) VALUES
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'DemoParol 500 [FICTIONAL]', 'Paracetamol', 'DemoPharma Labs [FICTIONAL]', 'Tablet', '500 mg', true),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111103', 'DemoMet 500 [FICTIONAL]', 'Metformin Hydrochloride', 'DemoPharma Labs [FICTIONAL]', 'Tablet', '500 mg', true)
ON CONFLICT (id) DO NOTHING;

-- Fictional Pharmacy A (approved_active) & Pharmacy B (pending_review) for cross-tenant testing
INSERT INTO public.pharmacies (
  id, slug, legal_name, display_name, pharmacy_type, status,
  address_line, district, city, pincode, public_phone, last_stock_published_at
) VALUES
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    'demo-awadh-medical-lucknow',
    'Demo Awadh Medical Store [FICTIONAL]',
    'Demo Awadh Medical [FICTIONAL]',
    'retail',
    'approved_active',
    '10 Demo Marg, Hazratganj (Fictional)',
    'Lucknow',
    'Lucknow',
    '226001',
    '+91-0000000001',
    now() - interval '2 days'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    'demo-kashi-chemist-varanasi',
    'Demo Kashi Chemist [FICTIONAL]',
    'Demo Kashi Chemist [FICTIONAL]',
    'retail',
    'pending_review',
    '22 Demo Lane, Lanka (Fictional)',
    'Varanasi',
    'Varanasi',
    '221005',
    '+91-0000000002',
    NULL
  )
ON CONFLICT (id) DO NOTHING;
