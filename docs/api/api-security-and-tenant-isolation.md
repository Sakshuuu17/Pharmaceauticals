# PharmaSite — API Security & Tenant Isolation Architecture

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit

---

## 1. Ten-Point Tenant Isolation & Guard Flow
1. **Identity:** `requireAuthenticatedUser()` calls `supabase.auth.getUser()` (server-verified JWT) and checks `user_profiles.status === 'active'`.
2. **Email Verification:** `requireVerifiedUser()` enforces `Boolean(user.email_confirmed_at)` (`403 EMAIL_NOT_VERIFIED`).
3. **Membership Resolution:** `requirePharmacyMembership(allowedRoles, requestedPharmacyId)` queries active `pharmacy_memberships` (`is_active = true`, `effective_to IS NULL`) using the RLS-scoped server client.
4. **Ambiguity Protection:** Multi-pharmacy users must explicitly specify `pharmacyId`; unauthorized `pharmacyId` returns `403 FORBIDDEN`.
5. **RLS Defense-in-Depth:** All 20 tables enforce RLS; client mutations use `createSupabaseServerClient()` wherever possible.
6. **Service-Role Restriction:** `createSupabaseAdminClient()` is `server-only` and reserved strictly for atomic `SECURITY DEFINER` RPCs (`review_document_atomic`, `promote_storefront_document_atomic`, `begin_revoke_promoted_document_atomic`, `complete_revoke_promoted_document_atomic`, `submit_pharmacy_application_atomic`, `decide_pharmacy_application_atomic`, `request_legal_reverification_atomic`, `get_configured_storefront` — `SET search_path = ''`, `service_role` `EXECUTE` only, cross-checked against server-only `CLIENT_PHARMACY_SLUG`) and controlled public document streaming (`loadControlledPublicDocument`). All 5 `public_*` views deny `anon`/`authenticated` `SELECT` (`42501`, Migration `000015`).
7. **Mass-Assignment Prevention:** Strict Zod schemas strip unknown fields; `user_profiles.role` cannot be client-set; `pharmacies` has column-level `UPDATE` grants excluding `status`, `legal_name`, `address_line`, `district`, `city`, `pincode`, and `storefront_image_doc_id`.
8. **IDOR & Enumeration Prevention:** Public controlled delivery returns uniform `404` for invalid UUIDs, missing docs, unapproved/pending/rejected/revoked/expired/infected/`scan_unavailable` docs, and ineligible pharmacies.
9. **Rate Limiting:** `enforceAuthRateLimit` uses Upstash Redis REST (`INCR` + `EXPIRE NX` + `TTL`) with strict validation and fail-closed `503 RATE_LIMITER_UNAVAILABLE` in production (`RL-AUD-01` resolved).
10. **Audit Integrity:** Privileged state transitions write `audit_logs` inside the same PostgreSQL transaction (`actor_user_id` from server context, `ip_hash` via HMAC/SHA-256).

---

## 2. Phase 2F.0 Security Audit Findings (Identified Before Phase 2F.1)

| Finding ID | Severity | Location | Issue & Required Phase 2F Action |
| --- | :---: | --- | --- |
| **`FND-2F0-01`** | **Medium** | `supabase/migrations/20261224000010_public_views_and_storage_buckets.sql:65-85`; `src/services/pharmacy/document.service.ts:682` | `public_pharmacy_pharmacists` still projects `d.object_path AS approved_photo_path` (stale from pre-014 `public_media`), and `loadControlledPublicDocument` only permits `doc_category = 'storefront_image_approved'`. **Required in Phase 2F:** Before implementing public pharmacist photo delivery, update `public_pharmacy_pharmacists` to omit `object_path` and expose `public_photo_doc_id`, and extend `loadControlledPublicDocument` for `pharmacist_photo_approved` (gated on `OQ-03`/DPDP). |
| **`FND-2F0-02`** | **Low** | `src/lib/http/errors.ts` | `errorResponse` does not yet attach a `requestId` correlation field. Add optional `requestId` in Phase 2F for observability without leaking internals. |
