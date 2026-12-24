# Environment Variables — PharmaSite

**Phase:** 2A — Project Foundation & Repository Setup  
**Agency:** VinayakAI  

> **Security Rule:** Copy `.env.example` to `.env.local` for local development. `.env` and `.env.*` (except `.env.example`) are excluded by `.gitignore`. **Never** place secrets inside `NEXT_PUBLIC_*` variables.

---

## Public Variables (Browser-Safe)

| Variable | Required? | Purpose | Validation |
| :--- | :---: | :--- | :--- |
| `NEXT_PUBLIC_SITE_URL` | Yes | Canonical base URL (QR links, redirects, metadata) | `src/lib/env.ts` (`z.string().url()`) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Official Supabase project URL (`https://flqlisjpwtfgykqnffrf.supabase.co`) | `src/lib/env.ts` (`z.string().url()`) |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase anon/publishable key (bounded strictly by PostgreSQL RLS) | `src/lib/env.ts` (`z.string().min(1)`) |

---

## Server-Only Variables (NEVER Prefix with `NEXT_PUBLIC_`)

| Variable | Required? | Purpose | Validation / Guard |
| :--- | :---: | :--- | :--- |
| `SUPABASE_SERVICE_ROLE_KEY` | Only for privileged server flows | Bypasses RLS for trusted server operations (never sent to browser) | `src/lib/env.server.ts` (`import 'server-only'`) |
| `RESEND_API_KEY` | Future (Phase 2C+) | Transactional email (verification, recovery, notifications) | Leave empty until approved |
| `UPSTASH_REDIS_REST_URL` | Future (Prod) | Distributed rate-limiting endpoint (`AUD-SEC-02`) | Leave empty until approved |
| `UPSTASH_REDIS_REST_TOKEN` | Future (Prod) | Distributed rate-limiting secret (`AUD-SEC-02`) | Leave empty until approved |
| `SENTRY_DSN` | Optional | Error tracking (scrub PII before emitting) | Leave empty until approved |

---

## Handling Notes
- Do **not** print environment values to logs or API error responses.
- Keep separate credentials for Local, Staging/Preview, and Production.
- Rotate any credential immediately if suspected exposed.
