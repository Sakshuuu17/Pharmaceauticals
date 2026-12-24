# PharmaSite — API Contract Standards

**Project:** PharmaSite (VinayakAI)  
**Phase:** 2F.0 — Backend API Readiness & Architecture Audit

---

## 1. JSON Envelopes & Pagination
- **Success (Single Resource):** `{ "ok": true, "data": { ... } }` (or existing route convention `{ "ok": true, ... }` preserved for backward compatibility on Phase 2C/2D routes).
- **Success (Paginated List — Canonical Phase 2F Format):**
  ```json
  {
    "items": [],
    "pagination": {
      "page": 1,
      "pageSize": 20,
      "total": 0,
      "totalPages": 0
    }
  }
  ```
- **Legacy Phase 2D Compatibility (`AUD-2F0-02`):** Existing routes `GET /api/v1/admin/applications` and `GET /api/v1/admin/documents` return `{ items, total }` (flat `total`). Existing Phase 2D responses are **preserved** without silent breaking changes; new Phase 2F list endpoints use `{ items, pagination }`, and any future migration of Phase 2D routes requires a coordinated frontend cutover or `/api/v2`.
- **Query & Edge-Case Semantics:** `page` (`>= 1`, default `1`), `pageSize` (`1..50`, default `20` via `paginationSchema`). Invalid `page`/`pageSize` returns `400 VALIDATION_ERROR`. Empty or out-of-range pages return `200` with `items: []` and exact `total` / `totalPages` (`Math.ceil(total / pageSize)`). `q` (trimmed, min 2 chars where required), `sort` (allowlisted enum only).

---

## 2. Standard Error Envelope & HTTP Statuses
Implemented in `src/lib/http/errors.ts`:
```json
{
  "error": {
    "code": "STRING_CODE",
    "message": "User-safe message without stack traces or SQL details"
  }
}
```
- **Status Codes:**
  - `400`: `VALIDATION_ERROR`, `INVALID_ID`, `INVALID_JSON`, `INVALID_FILE_SIGNATURE`
  - `401`: `UNAUTHENTICATED`
  - `403`: `FORBIDDEN`, `EMAIL_NOT_VERIFIED`, `SELF_APPROVAL_FORBIDDEN`, `PRIVATE_DOCUMENT_PROMOTION_FORBIDDEN`
  - `404`: `NOT_FOUND`, `DOCUMENT_NOT_FOUND`, `PHARMACY_NOT_FOUND`
  - `409`: `CONFLICT`, `ALREADY_REVIEWED`, `ALREADY_REVOKED`, `INVALID_STATUS_TRANSITION`, `SCAN_REQUIRED`
  - `429`: `RATE_LIMITED`
  - `500`: `INTERNAL_ERROR` (raw Postgres/PostgREST errors are never forwarded)
  - `502`: `STORAGE_DELETE_FAILED`
  - `503`: `RATE_LIMITER_UNAVAILABLE`
- **Request Correlation IDs (`FND-2F0-02` — Future Implementation Requirement):** Phase 2F will generate a server-side `requestId` UUID per request (never trusting arbitrary client-provided IDs as authoritative), include it in error responses and server-side logs without exposing stack traces or sensitive data, and keep it separate from `audit_logs.id`.
