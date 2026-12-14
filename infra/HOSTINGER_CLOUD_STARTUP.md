# Deploying on Hostinger Cloud Startup (Managed Node.js Web App)

Hostinger's **Cloud Startup** plan is Managed Cloud Hosting (hPanel), **not** a root VPS (Hostinger VPS plans are named `KVM 1`, `KVM 2`, etc.).

Because Cloud Startup does not allow Docker or custom UDP ports (`50000–60000`), this repository is pre-configured to run in **Unified Single-Port Node.js Mode** (Next.js Web App + Admin Desk + API + Socket.IO + WebRTC Relay all on one `PORT`) so you can deploy directly from GitHub inside Hostinger hPanel!

## Step-by-Step Setup in Hostinger hPanel

1. Open **Hostinger hPanel** → **Websites** → **Add Website** (or **Create Site** → **Web App**).
2. Choose **"Push your code, we host it"** / **Node.js Web App** and connect your GitHub account.
3. Select repository: **`VishnuMsd99/Stranger-calling-app`**, branch **`main`**.
4. Domain / Subdomain: Select **`stranger-calling.webtooliner.com`**.
5. Build & Start Settings (if prompted):
   - **Node.js Version:** **`24.x`** (or `22.x` >= 22.14) — *important for built-in SQLite!*
   - **Build Command:** `npm run build`
   - **Start Command:** `npm start`
6. Add **Environment Variables** in Hostinger hPanel:
   - `NODE_ENV` = `production`
   - `SERVE_WEB` = `true`
   - `APP_NAME` = `Webtooliner` *(change anytime to rename the brand)*
   - `JWT_SECRET` = `<any-long-random-string>`
   - `ADMIN_EMAIL` = `admin@webtooliner.com`
   - `ADMIN_PASSWORD` = `<your-strong-admin-password>`
   - `OTP_PROVIDER` = `dev` *(for testing with OTP `123456` before DLT SMS is ready)*
   - `ALLOW_DEMO_LOGIN` = `true` *(optional: keeps quick test buttons active during beta testing; set `false` before public launch!)*
7. Click **Deploy**. Hostinger will install dependencies, build both `apps/api` and `apps/web`, and enable SSL (`https://`) automatically.

## Test URLs Once Deployed
- **Web App:** `https://stranger-calling.webtooliner.com/`
- **Admin Dashboard:** `https://stranger-calling.webtooliner.com/admin`
- **Public Deletion URL:** `https://stranger-calling.webtooliner.com/delete-account`

## Moving to Full Public Scale Later
- **Database:** Local SQLite on Cloud Startup works great for testing, but resets if the container filesystem is recreated. For permanent data on Cloud Startup, add a free PostgreSQL `DATABASE_URL` (e.g. Neon.tech) in Environment Variables.
- **Calling Media:** Socket.IO WebRTC P2P works for beta testing; for production scale across strict 4G mobile networks (and IP privacy via TURN/SFU), either plug in **LiveKit Cloud / Agora** keys or move to a **Hostinger KVM VPS** using `infra/docker-compose.yml`.
