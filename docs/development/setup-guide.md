# Setup Guide — PharmaSite

**Phase:** 2A — Project Foundation & Repository Setup  
**Agency:** VinayakAI  
**Official Repository:** `https://github.com/Sakshuuu17/Pharmaceauticals.git`  
**Official Supabase Project:** `https://flqlisjpwtfgykqnffrf.supabase.co`  

---

## 1. Prerequisites
- **Node.js:** v20+ recommended (verified with **v24.21.0**)
- **npm:** v10+ recommended (verified with **v11.19.0**)
- **Git:** v2.40+

---

## 2. Local Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy the placeholder environment template:
   ```bash
   cp .env.example .env.local
   ```
   Fill in valid values for your local/dev environment only. **Never commit `.env.local` or paste real credentials into documentation.**
3. Run the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` and verify `http://localhost:3000/api/health` returns `{ "status": "ok", "service": "pharmasite", "phase": "2a-foundation" }`.

---

## 3. Quality Commands
| Command | Purpose |
| :--- | :--- |
| `npm run dev` | Start Next.js development server |
| `npm run lint` | Run ESLint checks |
| `npm run lint:fix` | Auto-fix lint issues where safe |
| `npm run typecheck` | Run TypeScript strict type checking (`tsc --noEmit`) |
| `npm run format:check` | Check Prettier formatting |
| `npm run format` | Format source files with Prettier |
| `npm run build` | Run production Next.js build |
| `npm run start` | Serve the production build locally |

---

## 4. Phase 2A Scope Note
No database migrations, authentication flows, or business dashboards exist yet. Do **not** run commands modifying the production Supabase project until explicitly approved in Phase 2B+.
