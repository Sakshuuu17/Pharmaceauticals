# Project Structure — PharmaSite

**Phase:** 2A — Project Foundation & Repository Setup  
**Agency:** VinayakAI  

---

## Directory Layout

```text
Pharmaceauticals/
├── .env.example                 # Placeholder environment variables only
├── .gitignore                   # Ignores .env*, node_modules, .next, etc.
├── .prettierrc                  # Prettier formatting rules
├── .prettierignore              # Prettier exclusions
├── components.json              # shadcn/ui configuration (Tailwind v4 compatible)
├── eslint.config.mjs            # ESLint flat configuration
├── next.config.ts               # Next.js config + baseline security headers
├── package.json                 # Dependencies & scripts
├── postcss.config.mjs           # PostCSS with @tailwindcss/postcss
├── tsconfig.json                # Strict TypeScript config (noUncheckedIndexedAccess)
├── docs/
│   ├── discovery/               # Phase 0 & 0.5 discovery documentation (14 files)
│   ├── architecture/            # Phase 1, 1.5, 1.6, 1.7 architecture docs (15 files)
│   └── development/             # Phase 2A+ development docs (this folder)
└── src/
    ├── app/
    │   ├── layout.tsx           # Root HTML layout & metadata
    │   ├── globals.css          # Tailwind v4 imports & shadcn/ui design tokens
    │   ├── (public)/            # Public storefront (no login required)
    │   │   ├── page.tsx         # Phase 2A foundation landing page
    │   │   └── pharmacies/      # Reserved: directory & /pharmacies/[slug]
    │   ├── (auth)/              # Reserved: login, register, password recovery
    │   ├── (dashboard)/
    │   │   ├── pharmacy/        # Reserved: Pharmacy Admin dashboard
    │   │   └── admin/           # Reserved: Super Admin dashboard
    │   └── api/
    │       └── health/
    │           └── route.ts     # GET /api/health (non-sensitive probe)
    ├── components/
    │   └── ui/
    │       └── button.tsx       # Starter accessible Button component
    ├── lib/
    │   ├── utils.ts             # cn() class-merging helper
    │   ├── env.ts               # Zod validation for public env vars
    │   ├── env.server.ts        # server-only Zod validation for secrets
    │   ├── auth/
    │   │   └── guards.ts        # Fail-closed auth/role/membership guard stubs
    │   ├── supabase/
    │   │   ├── client.ts        # Browser-side Supabase client (@supabase/ssr)
    │   │   ├── server.ts        # Server-side cookie-scoped Supabase client
    │   │   └── admin.ts         # server-only privileged client (RLS bypass)
    │   └── validation/
    │       └── common.ts        # Shared Zod schemas (uuid, slug, email, pagination)
    ├── services/                # Reserved: domain services (Phase 2B+)
    └── types/
        ├── database.ts          # Placeholder Supabase Database types
        └── roles.ts             # Role & pharmacy status constants/types
```

---

## Key Architectural Boundaries
- **`src/lib/env.server.ts`**, **`src/lib/supabase/server.ts`**, **`src/lib/supabase/admin.ts`**, and **`src/lib/auth/guards.ts`** all import `'server-only'` so Next.js fails the build if they are ever imported into a Client Component.
- **`src/app/(public)/`** is strictly separated from **`src/app/(dashboard)/pharmacy/`** and **`src/app/(dashboard)/admin/`**.
- Business logic lives in **`src/services/`** and Server Actions/Route Handlers — never directly inside React presentation components.
