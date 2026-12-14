# Stranger Calling & Listener Platform (Webtooliner)

Monorepo containing the **Shared Backend API**, **Next.js Web MVP & Admin Dashboard**, and **VPS Docker + LiveKit / Hostinger Cloud Startup Deployment Stack**.

## Workspace Structure
- `apps/api` — Express + Socket.IO + LiveKit SDK + Dual DB Adapter (`PostgreSQL` for VPS / zero-config `node:sqlite` for local & Hostinger Cloud testing)
- `apps/web` — Next.js 15 Mobile-First Web MVP (`/`), Admin Control Desk (`/admin`), and Public Account Deletion URL (`/delete-account`)
- `infra/` — Deployment guides ([HOSTINGER_CLOUD_STARTUP.md](./infra/HOSTINGER_CLOUD_STARTUP.md), [VPS_DEPLOY.md](./infra/VPS_DEPLOY.md)) and Docker Compose stack

## Quick Local Run (Windows / Zero External Dependencies)
1. Copy `.env.example` to `.env` (optional for local dev — SQLite, Dev OTP `123456`, Dev Checkout, and WebRTC Relay work out-of-the-box).
2. Start Backend API + Web App together:
   ```powershell
   npm.cmd run dev
   ```
   - Consumer Web App: `http://localhost:3000`
   - Admin Control Desk: `http://localhost:3000/admin` (`admin@webtooliner.com` / `ChangeMeStrongAdminPass!123`)
   - Public Play Store Deletion URL: `http://localhost:3000/delete-account`
   - Backend API Health: `http://localhost:4000/health`

## Testing & Production Build
```powershell
npm.cmd test
npm.cmd run build
```
