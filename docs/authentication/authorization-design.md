# Authorization Design — PharmaSite (Phase 2C)

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2C.0 — Readiness & Security Design  
**Date:** December 24, 2026  

---

## 1. Database Role Representation (Verified Against Migrations 001–003)

> **Important Naming Clarification:** Discovery/prompt terminology sometimes refers to `pharmacy_owner`, `pharmacy_manager`, and `pharmacy_staff`. In the deployed PostgreSQL schema (`20261224000001_extensions_and_enums.sql`), roles are split into two distinct enums:

| Layer | PostgreSQL Enum / Table | Exact Values | Conceptual Role Mapping |
| :--- | :--- | :--- | :--- |
| **Global Platform Roles** | `public.global_role` in `public.user_roles` | `'super_admin'`, `'support_reviewer'` | `super_admin`, `support_reviewer` |
| **Pharmacy Tenant Roles** | `public.pharmacy_member_role` in `public.pharmacy_memberships` | `'owner'`, `'admin'`, `'staff'` | `owner` → `pharmacy_owner`<br>`admin` → `pharmacy_manager`<br>`staff` → `pharmacy_staff` |

Application code (`src/types/roles.ts`) **must** continue using the exact database enum values (`super_admin`, `support_reviewer`, and `owner`, `admin`, `staff`) to prevent runtime/type mismatches.

---

## 2. Authorization Resolution Model

### Step 1: Authenticated User Verification (`requireAuthenticatedUser`)
1. Create request-scoped SSR client (`createSupabaseServerClient()`).
2. Call `const { data: { user }, error } = await supabase.auth.getUser()` — **never** rely on `getSession()` alone on the server because `getSession()` reads unverified cookie payloads whereas `getUser()` validates the JWT against Supabase Auth.
3. Query `public.user_profiles` for `id = user.id`.
4. Verify `profile.status === 'active'`. If `'disabled'` or missing, fail closed (`403 ACCOUNT_DISABLED`).
5. Return `{ userId, email, emailVerified: Boolean(user.email_confirmed_at), fullName: profile.full_name }`.

### Step 2: Global Role Resolution (`requireGlobalRole` / `requireAnyGlobalRole`)
1. Query `public.user_roles` where `user_id = user.id` using the user's RLS-scoped SSR client (policy `user_roles_select_own_or_admin` allows users to read their own roles).
2. **Never** read roles from `user.user_metadata`, `user.app_metadata` alone without DB check, request headers, cookies, or query parameters.
3. Check that the required role (`'super_admin'` or `'support_reviewer'`) is present.
4. **Support Reviewer Limitation:** `support_reviewer` passes `requireAnyGlobalRole(['super_admin', 'support_reviewer'])` for read/triage endpoints ONLY. Every mutating approval, verification, suspension, role-grant, or `platform_settings` endpoint must call `requireGlobalRole('super_admin')` (and RLS enforces the same at the DB layer).

### Step 3: Pharmacy Membership Resolution (`requirePharmacyMembership`)
1. Query `public.pharmacy_memberships` for `user_id = user.id`, `is_active = true`, `effective_to IS NULL`.
2. If a `pharmacyId` is provided (from route/context), verify the user holds an active membership for **that exact `pharmacy_id`** with `member_role` in `allowedRoles` (`['owner']`, `['owner', 'admin']`, or `['owner', 'admin', 'staff']`).
3. If no `pharmacyId` is passed (single-pharmacy owner convenience), resolve the user's active membership(s). If the user has 0 active memberships, fail closed (`403 NO_ACTIVE_MEMBERSHIP`); if multiple active memberships exist and no explicit `pharmacyId` was selected/verified, require explicit `pharmacyId` selection validated against `pharmacy_memberships`.
4. **Suspended / Closed Pharmacy Rule:**
   - Check `pharmacies.status` for the resolved `pharmacy_id`.
   - For mutating operations, block if `status IN ('suspended', 'permanently_closed', 'rejected')` (matching RLS policy `pharmacies_update_non_state_member`).
5. **Cross-Tenant Access Prevention:**
   - Never accept `pharmacy_id` from a request body/query without verifying active membership for `(user.id, pharmacy_id)`.
   - Unauthorized cross-tenant access returns `403 Forbidden` (or `404` when hiding existence of private resources), and PostgreSQL RLS (`app_internal.is_pharmacy_member`) remains the final enforcement boundary.

---

## 3. Privilege Escalation & Service-Role Guardrails

1. **Zero Client Role Assignment:** Registration and profile update endpoints never accept `role`, `user_roles`, or `pharmacy_memberships` inputs.
2. **Database-First Enforcement:** Even if an application route had a bug, `user_roles` has zero `INSERT`/`UPDATE`/`DELETE` policies for non-`super_admin` JWTs, and `pharmacies` has column-level `UPDATE` restrictions protecting `status`.
3. **Service-Role (`createSupabaseAdminClient`) Restrictions:**
   - Strictly `server-only`.
   - Allowed in Phase 2C **only** for `recordAuditEvent()` (because `audit_logs` has zero `authenticated` `INSERT` privileges) and explicitly authorized system/admin operations after `requireAuthenticatedUser()` / `requireGlobalRole('super_admin')` succeeds.
   - **Prohibited** as a shortcut to bypass RLS for ordinary user or pharmacy reads/writes.

---

## 4. Unauthorized Access Behavior

| Context | Unauthenticated (`no user` / invalid JWT) | Authenticated but Unauthorized (wrong role / inactive / wrong tenant) |
| :--- | :--- | :--- |
| **App Router Page** (`/pharmacy/*`, `/admin/*`) | Server-side `redirect('/login?next=<encoded_path>')` | Render explicit `403` Forbidden view or redirect to safe home/dashboard without leaking private data |
| **API Route Handler** (`/api/v1/*`) | HTTP `401` `{ error: { code: "UNAUTHENTICATED", message: "Authentication required." } }` | HTTP `403` `{ error: { code: "FORBIDDEN", message: "You do not have permission to perform this action." } }` |
| **Server Action** | Throw structured auth error / return `{ ok: false, code: 'UNAUTHENTICATED' }` | Throw structured auth error / return `{ ok: false, code: 'FORBIDDEN' }` |
