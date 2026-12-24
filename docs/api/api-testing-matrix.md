# PharmaSite — API Testing Matrix

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit

| Category | Test Scenario | Expected Result | Existing Reusable Tests |
| --- | --- | --- | --- |
| Anonymous Access | Singleton storefront (`GET` `200`, `POST` `405`, `?slug` `400`), retired directory (`410`), revoked `public_*` views (`42501`); private `/pharmacy/*` & `/admin/*` (`401`) | Singleton `200`/`405`; directory `410`; views `42501`; private `401` | `scripts/test-public-storefront-integration.mjs`, `test-public-directory-integration.mjs`, `test-storefront-config-unit.mjs`, `test-auth-integration.mjs`, `test-document-integration.mjs` |
| Authenticated & Unverified | Unverified user calls `/pharmacy/onboarding/draft`; verified user calls `/account/me` | Unverified `403 EMAIL_NOT_VERIFIED`; verified `200`/`201` | `scripts/test-profile-and-concurrency.mjs`, `test-guards.mjs` |
| Role-Based Authorization | `staff` edits profile/docs; `admin` calls `/reverification`; `support_reviewer` approves/promotes | `403 FORBIDDEN` | `scripts/test-profile-and-concurrency.mjs`, `test-document-integration.mjs` |
| Cross-Tenant Denial & IDOR | Pharmacy A requests/mutates Pharmacy B `pharmacyId`, document ID, licence, pharmacist, stock | `403` (or `404` on public) | `scripts/test-onboarding-integration.mjs`, `test-document-integration.mjs` |
| Input Validation & Mass Assignment | Malformed UUID, invalid slug/pincode, `role: 'super_admin'` in register, `status` in profile PATCH | `400` or stripped (`role` ignored) | `scripts/test-auth-unit.mjs`, `test-onboarding-unit.mjs` |
| Document Negative States & Revocation | `expired`, `rejected`, `infected`, `scan_unavailable`, `revoked` on `/public/documents/[id]` | `404` (`0` bytes) on `GET`/`HEAD`/`Range` | `scripts/test-document-integration.mjs` |
| Rate Limit & Fail-Closed | Over-limit IP (`429`); missing/errored Upstash in prod (`503`) | `429 RATE_LIMITED` / `503 RATE_LIMITER_UNAVAILABLE` | `scripts/test-auth-unit.mjs` |
| Concurrent Operations | Concurrent submit, decision, document review, revocation, stock publish, reverification | `[200, 409]` / `[201, 409]` / `1` current snapshot | `scripts/test-profile-and-concurrency.mjs`, `test-stock-concurrency.mjs`, `test-document-integration.mjs` |
| Audit Logging & Safe Errors | All privileged mutations log `audit_logs`; DB errors return generic `500 INTERNAL_ERROR` | Audit row matches actor; zero SQL/stack leaks | `scripts/test-auth-integration.mjs`, `test-auth-unit.mjs` |
