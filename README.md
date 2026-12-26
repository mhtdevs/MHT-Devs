# MHT Devs — Luxury 3D Studio Website & Secure Admin Console

Full-stack software house web platform for **MHT Devs** featuring a Three.js scroll-animated 3D workstation, real-time Server-Sent Events (SSE) live updates without page refresh, a separate `/admin` console with strict `httpOnly` JWT cookie authentication, granular Role-Based Access Control (RBAC), and Supabase PostgreSQL SQL support.

## Folder Structure

- `frontend/` — Vite + React + Three.js luxury public website (`/`) and protected `/admin` portal.
- `backend/` — Node.js + Express hardened API server with bcrypt, JWT cookies, rate limiting, Helmet CSP, Zod validation, audit logging, and SSE real-time hub.
- `supabase/schema.sql` — Complete PostgreSQL schema with Row-Level Security (RLS), `updated_at` triggers, and Realtime publications.

## Supabase SQL Setup (Production)

1. Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
2. Copy `backend/.env.example` to `backend/.env` and configure:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET` (64-byte random secret)
   - `OWNER_EMAIL` and `OWNER_PASSWORD` (used only on first startup to seed the bcrypt-hashed owner account; never committed to git or exposed to frontend).

## Running Locally

```bash
# Terminal 1 — Backend API (port 4000)
cd backend
npm install
npm run dev

# Terminal 2 — Frontend (port 5173)
cd frontend
npm install
npm run dev
```

- Public Website: `http://localhost:5173/`
- Admin Console: `http://localhost:5173/admin`
