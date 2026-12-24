# Security Architecture — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

> **Core Security Principle:** **Never trust client-side checks, hidden buttons, or browser-supplied identifiers as the security boundary.** Every protected read and write is authorized at **both** the Next.js server layer and PostgreSQL **Row Level Security (RLS)**.

---

## 1. Authentication & Session Handling
- **Provider:** Supabase Auth with `@supabase/ssr` storing session tokens in **`HttpOnly`, `Secure`, `SameSite=Lax`** cookies (no `localStorage` tokens).
- **Email Verification:** Required before a newly registered user can submit onboarding applications.
- **Password Policy:** Minimum 10–12 characters; reject common leaked passwords; no custom password hashing or storage.
- **MFA (TOTP):** **Mandatory** for `super_admin` (and `support_reviewer` if enabled) in production; optional/encouraged for `pharmacy_owner`.
- **Password Reset & Account Recovery:** Rate-limited Supabase reset links with generic confirmation messages (prevents email enumeration). Manual escalated recovery (lost email + MFA) requires offline identity verification + audit record.
- **Session Revocation:** Password change, account disable, suspension, or ownership transfer triggers immediate session invalidation / active membership revocation.

---

## 2. Server-Side Authorization & Multi-Tenant Isolation

### Explicit Tenant-Isolation Rules
1. **Default-Deny RLS:** **100%** of application tables enable PostgreSQL RLS with zero default public/authenticated access.
2. **Membership Helper:** Database policies check active membership via a `SECURITY DEFINER` helper function (with locked `search_path`) querying `pharmacy_memberships WHERE user_id = auth.uid() AND pharmacy_id = target_id AND is_active = true`.
3. **Never Trust Request `pharmacy_id`:** Server Actions / Route Handlers derive authorized `pharmacy_id` from the authenticated user's active membership row — manipulating a UUID in a request body or URL returns **`403 Forbidden` / `404 Not Found`** (never leaking existence of another pharmacy's private ID).
4. **Role Lookup Safety:** Global roles (`super_admin`) are read exclusively from protected table `user_roles` (locked against self-writes), **never** from client-editable `user_metadata` JWT fields.
5. **Public Isolation:** Anonymous reads query **curated public views/columns** restricted strictly to `status = 'approved_active'` (or minimal neutral banner status for `suspended` / `permanently_closed` QR links). Private licence scans, owner personal contacts, draft stock, and internal review notes are structurally excluded.

---

## 3. Storage Bucket Security *(Updated — `AUD-SEC-01`)*
| Bucket | Access Mode | Allowed Content | Access Rule |
| :--- | :--- | :--- | :--- |
| **`public_media`** | Public CDN read; **server-only promotion write** | Approved storefront logos, **approved** pharmacist photos (`pharmacist_photo_approved`) | **No direct member upload of pharmacist photos.** Only trusted server-side approval flow copies verified files from `private_docs` into `<pharmacy_id>/...` after checking ownership, approval status, lawful-basis record, MIME, and magic bytes. |
| **`private_docs`** | **Private (RLS + Signed URLs only)** | Drug licence scans, **pending/unapproved pharmacist photos (`pharmacist_photo_pending`)**, ownership-transfer proofs, certificates | Zero anonymous access; path prefix `<pharmacy_id>/...`; served **only** via server-generated signed URLs expiring in **≤ 300 seconds (5 min)**. |

> **Privacy Note:** Super Admin approval verifies operational review completeness; **it does NOT by itself establish a lawful basis** for publishing a pharmacist's personal photograph under the DPDP Act, 2023. The record's `lawful_basis_type` and legal-counsel sign-off remain required.

---

## 4. API, Input & Web Application Protections
- **Input Validation:** Strict server-side `zod` schemas on every Server Action and Route Handler (allowlisted enums, trimmed lengths, positive numeric checks, strict URL/email formats).
- **File Upload Validation:** Verify MIME type, file extension, magic bytes (where feasible), and max size (**5 MB** default). Generate UUID filenames server-side (ignore raw user filenames to prevent path traversal).
- **XSS / SQLi / CSRF:**
  - React auto-escaping; forbid `dangerouslySetInnerHTML` on user-supplied data.
  - Parameterized Supabase/PostgREST queries only (zero raw string-concatenated SQL).
  - Same-origin cookie policy + Next.js Server Action origin verification + CSRF checks on custom state-changing routes.
- **Security Headers:** Strict `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Strict-Transport-Security`.
- **Rate Limiting & Bot Protection *(Updated — `AUD-SEC-02`)*:**
  - **In-memory rate limiting is PROHIBITED** for production because Vercel serverless instances are stateless and ephemeral.
  - **Recommended MVP Production Approach:** Pair **Vercel WAF rate-limiting rules** (edge protection on public routes/auth endpoints, zero extra infra on Pro) with **Upstash Redis** (`@upstash/ratelimit` sliding-window counters, pay-per-request / low cost) for granular per-IP/per-user limits on login, register, password reset, complaints, privacy requests, and uploads. *Fallback for low-volume mutations only:* PostgreSQL counter table with row TTL (adds DB load; avoid for hot public search).
  - **Failure Behaviour:** Fail **closed** (return `429`/`503`) on auth/password-reset/complaint mutations if limiter store is unreachable; fail **open** with warning alert on cached read-only public pages to avoid taking down QR access.
  - *No paid rate-limiting service has been purchased or configured in Phase 1.6.*
- **Safe Error Handling:** Generic user-facing messages (`400`/`401`/`403`/`404`/`429`/`500`) — never expose stack traces, SQL errors, or internal table names.

---

## 5. Secrets & Environment Variables
- **Never commit `.env` files** or paste credentials into docs, PRs, or chat.
- **Client-safe (`NEXT_PUBLIC_*`):** ONLY Supabase project URL and publishable/anon key (protected by RLS).
- **Server-only (NEVER prefixed `NEXT_PUBLIC_`):** `SUPABASE_SERVICE_ROLE_KEY`, transactional email API keys, monitoring DSNs.
- Separate credentials per environment (Dev / Staging / Production). Rotate keys immediately upon suspected exposure.

---

## 6. Audit Logs, Impersonation & Suspension
- **Immutable Audit Logs:** Append-only table (`INSERT` via server/trigger, `SELECT` by authorized roles, **zero `UPDATE`/`DELETE`** via app roles). Captures actor ID, role, pharmacy scope, action, target entity, safe JSON summary (no passwords/tokens/raw PII dumps), hashed IP, and UTC timestamp.
- **No Admin Impersonation:** Disabled in MVP to preserve non-repudiation of audit logs.
- **Account Suspension:** Setting `pharmacies.status = 'suspended'` (or `user_profiles.status = 'disabled'`) immediately blocks private write mutations server-side, removes the pharmacy from active search/directory, revalidates the QR page to show a neutral inactive notice, and writes an audit event.

---

## 7. Privacy, Data Retention & Backups (DPDP Readiness)
- Design safeguards ahead of the **13 May 2027** Gazette commencement date for applicable DPDP Act/Rules provisions (note: `G.S.R. 843(E)`, `G.S.R. 846(E)`, and corrigendum `G.S.R. 892(E)` — legal counsel must confirm final scope & lawful basis).
- **Data Minimization:** Never collect/publish Aadhaar, PAN, personal home address, or DOB unless legally mandated and separately approved.
- **Erasure vs Audit Integrity:** On approved erasure, delete non-retained PII (e.g., departed pharmacist photo) and replace `audit_logs.actor_user_id` / deleted personal references with non-PII tombstone UUIDs so audit integrity stays intact.
- **Backups:** Require **Supabase Pro** automated daily backups (7-day retention) + quarterly non-production restore drills.

---

## 8. Mandatory Security Testing (Before Production Launch)
- **Automated Cross-Tenant RLS Matrix:** Test anonymous vs Pharmacy A vs Pharmacy B vs `super_admin` across every table and Storage bucket (**0 leaks allowed**).
- **Privilege-Escalation Tests:** Attempt self-assigning `super_admin`, mutating another `pharmacy_id`, publishing while suspended, and accessing private signed URLs after expiry.
- **Upload Abuse Tests:** Oversized files, renamed executables (`.exe` → `.pdf`), SVG XSS payloads.
- **Dependency & Secret Scanning:** `npm audit` / Dependabot + secret scan in CI; zero unresolved Critical/High CVEs.
