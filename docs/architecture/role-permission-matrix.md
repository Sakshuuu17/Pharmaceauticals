# Role & Permission Matrix — PharmaSite

**Document Status:** Corrected — Phase 1.6 Approved Architecture Corrections (v1.1)  
**Prepared By:** VinayakAI  
**Date:** December 23, 2026  
**Version:** 1.1  

---

## 1. Role Definitions

| Role | Scope | Authentication | Notes |
| :--- | :--- | :--- | :--- |
| **`public`** | Anonymous visitors, patients, Drug Inspectors | None | Read-only access to explicitly published fields of `approved_active` pharmacies (plus neutral status banners for suspended/closed QR links). |
| **`pharmacy_owner`** | Own `pharmacy_id` only (`pharmacy_memberships.member_role = 'owner'`) | Supabase Auth (MFA recommended) | Full self-service management of own pharmacy; can initiate ownership transfer, voluntary pause, and closure requests. |
| **`pharmacy_admin` / `staff`** | Own `pharmacy_id` only (`member_role = 'admin' \| 'staff'`) | Supabase Auth | Day-to-day profile, catalogue, and stock draft/publish tasks *(subject to `OQ-12` confirmation on multi-staff logins)*. |
| **`super_admin`** | Platform-wide (`user_roles.role = 'super_admin'`) | Supabase Auth + **Mandatory TOTP MFA (Prod)** | Full governance, verification, suspension, user/role management, audit log reading, platform configuration. Named individual accounts only. |
| **`support_reviewer`** *(Optional Proposed Role — `AUD-SEC-04`)* | Platform review queues (**read + recommend only**) | Supabase Auth + **Mandatory TOTP MFA (Prod)** | Least-privilege triage assistant. **Cannot independently approve, reject, verify, suspend, reactivate, change roles, or alter platform settings.** *Implement only if client team has non-admin reviewers (`OQ-08`).* |

> **Privilege-Escalation Rule:** Users can **NEVER** self-assign `super_admin`, `support_reviewer`, or `pharmacy_memberships` for another `pharmacy_id`. Role writes happen solely via trusted server-side flows with `super_admin` verification and immutable audit logging.

---

## 2. Permission Matrix

Legend: **Allow** = Permitted within stated scope | **Req. Approval** = Submits request requiring Super Admin approval | **Deny** = Strictly blocked at server + RLS.

| Sensitive Action | `public` | `pharmacy_owner` | `pharmacy_admin` / `staff` | `support_reviewer` (Opt.) | `super_admin` | Scope | Audit Event? |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: |
| Browse directory & active profiles | Allow | Allow | Allow | Allow | Allow | Published only | No |
| Submit public complaint ticket | Allow (rate-limited) | Allow | Allow | Allow | Allow | Any active pharmacy | Yes |
| Register account & start onboarding | Allow (new acct) | — | — | — | — | Self only | Yes |
| View/edit own pharmacy draft profile | Deny | Allow | Allow | Read only | Read / Override | Own `pharmacy_id` | Yes |
| Edit core legal identity / address | Deny | Req. Approval (`re_verify`) | Req. Approval (`re_verify`) | Deny | Allow | Own `pharmacy_id` | **Yes** |
| Upload/view own private licence scans | Deny | Allow | Allow (`admin`) / Deny (`staff` opt.) | Read (≤5m signed URL) | Read (≤5m signed URL) | Own `pharmacy_id` | **Yes** (uploads & admin views) |
| Manage pharmacists (add/replace/end) | Deny | Req. Approval (`verify`) | Req. Approval (`verify`) | Read | Verify / Allow | Own `pharmacy_id` | **Yes** |
| Manage medicines & draft stock | Deny | Allow | Allow | Read | Read / Moderate | Own `pharmacy_id` | Yes |
| **Publish stock snapshot** | Deny | Allow | Allow | Deny | Deny (audit only) | Own `pharmacy_id` (`approved_active`) | **Yes** |
| Generate / download own QR code | Deny | Allow | Allow | Read | Allow | Own `pharmacy_id` | No |
| View another pharmacy's private data/docs | **Deny** | **Deny** | **Deny** | Read (review queue) | Allow (logged) | — | **Yes** (on admin view) |
| Request ownership transfer | Deny | Req. Approval | **Deny** | Deny | Approve / Execute | Own `pharmacy_id` | **Yes** |
| Request voluntary pause / closure | Deny | Req. Approval | **Deny** | Deny | Approve / Execute | Own `pharmacy_id` | **Yes** |
| Approve / reject pharmacy application | Deny | Deny | Deny | Recommend note | **Allow** | Platform | **Yes** |
| Verify licence / pharmacist record | Deny | Deny | Deny | **Recommend only (`AUD-SEC-04`)** | **Allow** | Platform | **Yes** |
| Suspend / reactivate pharmacy | Deny | Deny | Deny | Deny | **Allow** | Platform | **Yes** |
| Manage master medicine categories | Deny | Deny | Deny | Deny | **Allow** | Platform | **Yes** |
| View complaint tickets & resolve | Deny | Own summary only | Deny | Triage / Note | **Allow** | Platform | **Yes** |
| Process DPDP export / erasure request *(incl. identity verification — `AUD-SEC-03`)* | Own request only | Own request only | Own request only | Deny | **Allow** | Platform | **Yes** |
| Manage `user_roles` (grant/revoke Super Admin) | Deny | Deny | Deny | Deny | **Allow** *(cannot remove last Super Admin)* | Platform | **Yes** |
| Update `platform_settings` | Deny | Deny | Deny | Deny | **Allow** | Platform | **Yes** |
| View `audit_logs` *(logged on export — `AUD-SEC-03`)* | Deny | Own pharmacy `activity` view only | Own pharmacy `activity` view only | Limited (read-only) | **Allow (read-only)** | Scoped | **Yes** (on export / sensitive view) |
| `UPDATE` / `DELETE` `audit_logs` | **Deny** | **Deny** | **Deny** | **Deny** | **Deny** | Nobody via app | — |

---

## 3. Guardrails on Super Admin Privileges
1. **No Shared Logins:** Every `super_admin` uses a named individual email account.
2. **Mandatory MFA:** Production `super_admin` access requires enrolled TOTP MFA.
3. **Last-Admin Lockout Protection:** Server blocks disabling or revoking the last remaining active `super_admin`.
4. **No Plaintext Impersonation:** **Admin impersonation is NOT recommended for MVP.** Super Admins inspect pharmacy records directly through privileged read views with audit logging instead of minting fake user sessions.
