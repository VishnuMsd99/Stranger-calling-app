# Koode — Anonymous Stranger Audio/Video Calling & Listener Platform

Monorepo containing the **Shared Backend API**, **Next.js Web MVP & Admin Dashboard**, and **VPS Docker + LiveKit Deployment Stack**.

## Workspace Structure
- `apps/api` — Express + Socket.IO + LiveKit SDK + Dual DB Adapter (`PostgreSQL` for VPS / zero-config `node:sqlite` for local Windows testing)
- `apps/web` — Next.js 15 Mobile-First Web MVP (`/`), Admin Control Desk (`/admin`), and Public Account Deletion URL (`/delete-account`)
- `infra/` — Production Docker Compose (`postgres`, `redis`, `livekit`, `api`, `web`, `caddy`) & [VPS_DEPLOY.md](./infra/VPS_DEPLOY.md)

## Quick Local Run (Windows / Zero External Dependencies)
1. Copy `.env.example` to `.env` (optional for local dev — SQLite, Dev OTP `123456`, Dev Checkout, and WebRTC Relay work out-of-the-box).
2. Start Backend API + Web App together:
   ```powershell
   npm.cmd run dev
   ```
   - Consumer Web App: `http://localhost:3000`
   - Admin Control Desk: `http://localhost:3000/admin` (`admin@koode.app` / `ChangeMeStrongAdminPass!123`)
   - Public Play Store Deletion URL: `http://localhost:3000/delete-account`
   - Backend API Health: `http://localhost:4000/health`

## Testing & Production Build
```powershell
npm.cmd test
npm.cmd run build
```

## 2-Tab Browser Calling Test
1. Open `http://localhost:3000` in **Tab 1** and click **`Arjun_99 (Male, 120c)`**.
2. Open `http://localhost:3000` in **Tab 2** (Incognito or another browser) and click **`Nila_M (Verified ML)`**.
3. Call `Nila_M` from Tab 1 (Audio or Video) and answer in Tab 2 to test **15s Free Vibe Check**, **Blur-to-Reveal Video**, **Dark-Screen Auto-Pause**, **Icebreaker Cards**, **In-Call Chat/Gifts**, and **Report & Block**!
