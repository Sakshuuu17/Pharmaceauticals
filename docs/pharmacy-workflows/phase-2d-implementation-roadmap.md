# Phase 2D Implementation Roadmap — PharmaSite

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2D.0 — Planning Only  
**Date:** December 24, 2026  

---

## Subphase Sequence

### **2D.0 — Readiness & Planning** *(Current Phase)*
- **Scope:** Produce 12 planning & architecture-alignment documents under `docs/pharmacy-workflows/`.
- **Database Changes:** None.
- **Approval Gate:** User approval of Phase 2D.0 deliverables before starting 2D.1.

### **2D.1 — Pharmacy Onboarding & Application Workflows**
- **Scope:** Onboarding draft creation (`POST /api/v1/pharmacy/onboarding/draft`), application submission/resubmission (`POST /api/v1/pharmacy/onboarding/submit`), licence submission (`POST /api/v1/pharmacy/licences`), admin review queue & decision APIs (`GET /api/v1/admin/applications`, `POST /api/v1/admin/applications/[id]/decision`, `POST /api/v1/admin/licences/[id]/verify`), `/pharmacy/onboarding` UI, `/admin/applications` UI, and `AUTH-AUD-09` / `AUTH-AUD-10` nested guard hardening.
- **Dependencies:** Phase 2C closure (`f836a8d`).
- **Database Changes:** None (uses existing Phase 2B tables).
- **Security & Tests:** Cross-tenant, `support_reviewer` 403, state-transition, and audit-log tests.

### **2D.2 — Pharmacy Profile Management**
- **Scope:** `GET /api/v1/pharmacy/profile`, `PATCH /api/v1/pharmacy/profile`, `POST /api/v1/pharmacy/reverification`, `/pharmacy/profile` UI, and nested `/pharmacy/settings` cleanup (`AUTH-AUD-09`).
- **Dependencies:** Phase 2D.1.
- **Database Changes:** None.
- **Security & Tests:** Legal-identity lock post-approval, `staff` read-only enforcement, and `re_verification_required` transition tests.

### **2D.3 — Secure Document Upload & Verification**
- **Scope:** `POST /api/v1/pharmacy/documents/upload` (with server-side magic-byte validation `AUD-2B3-02`), `GET /api/v1/pharmacy/documents/[id]/signed-url`, `GET /api/v1/admin/documents/[id]/signed-url`, server-side `public_media` storefront promotion, `/pharmacy/documents` UI, and `AUD-2B3-01` test tightening in `scripts/test-storage-http-api.mjs`.
- **Dependencies:** Phase 2D.1 & 2D.2.
- **Database Changes:** None (also apply `AUD-2B-04` doc sync to `docs/architecture/storage-and-data-lifecycle.md` if authorized).

### **2D.4 — Independent Security & Functional Audit**
- **Scope:** Read-only independent audit of Phase 2D.1–2D.3 (IDOR, MIME spoofing, RLS, Storage, audit logs, and test quality).

### **2D.5 — Regression, Closure & Handoff**
- **Scope:** Full regression suite (`npm run format:check`, `lint`, `typecheck`, unit, integration, `supabase test db`, Storage HTTP API, Webpack build), Phase 2D closure report, and Git commit/push upon explicit approval.
