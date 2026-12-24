# PharmaSite — API Authorization Matrix

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit

| Operation | Anon | Auth (No Membership) | Pharmacy `staff` | Pharmacy `admin` | Pharmacy `owner` | `support_reviewer` | `super_admin` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Single-pharmacy storefront (`/api/v1/public/storefront`), `/public/documents/[id]` (`GET`); `/public/pharmacies` retired (`410`); 5 `public_*` views revoked (`42501`) | **Allow** (`GET` curated; `POST` `405`) | **Allow** (`GET` curated; `POST` `405`) | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** |
| Submit public complaint / privacy request | **Allow** (rate-limited) | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** |
| Read/update own `/account/me` | Deny (`401`) | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** | **Allow** |
| Create onboarding draft / submit | Deny (`401`) | **Allow** (verified) | Deny (`403`) | **Allow** (own store) | **Allow** (own store) | Deny (`403`) | Deny (`403` self-store) |
| Read own pharmacy profile / overview | Deny (`401`) | Deny (`403`) | **Allow** (own) | **Allow** (own) | **Allow** (own) | Deny (`403` use `/admin`) | Deny (`403` use `/admin`) |
| Edit non-legal pharmacy profile | Deny (`401`) | Deny (`403`) | Deny (`403`) | **Allow** (own) | **Allow** (own) | Deny (`403`) | Deny (`403`) |
| Request legal identity reverification | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Allow** (own, `approved_active`) | Deny (`403`) | Deny (`403`) |
| Manage pharmacy staff memberships | Deny (`401`) | Deny (`403`) | Deny (`403`) | Read only | **Allow** (own) | Deny (`403`) | Via admin |
| Upload/view own private docs & licences | Deny (`401`) | Deny (`403`) | Deny (`403`) | **Allow** (own) | **Allow** (own) | Deny (`403`) | Deny (`403`) |
| Manage own pharmacist assignments | Deny (`401`) | Deny (`403`) | Deny (`403`) | **Allow** (own) | **Allow** (own) | Deny (`403`) | Deny (`403`) |
| Read/update own stock & publish snapshot | Deny (`401`) | Deny (`403`) | **Allow** (own, `approved_active`) | **Allow** (own) | **Allow** (own) | Deny (`403`) | Deny (`403`) |
| View admin queues & signed private docs | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Allow** (read-only) | **Allow** |
| View `get_assignment_conflict_summary` | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Allow** (boolean/count only) | **Allow** |
| Approve/reject applications, docs, licences, pharmacists, promote/revoke media, suspend/reactivate, settings, roles, privacy requests | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Deny (`403`)** | **Allow** (blocks self-approval) |
| Triage/resolve complaints | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Allow** | **Allow** |
| Read `pharmacist_registry` / `audit_logs` | Deny (`401`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | Deny (`403`) | **Allow** |

**Unresolved Permission Questions:** `OQ-05` (hospital PTR/PTC scope), `OQ-20` (multi-pharmacist UI at launch), `OQ-21` (shared vs. per-store medicine catalogue).
