# Bluehost / Ubuntu VPS Deployment Guide (`carenlove.in` + LiveKit)

## 1. Recommended Minimum VPS Specs
- **Testing / Soft Launch:** 2 vCPU, 4 GB RAM, 40 GB SSD, 1 Gbps Port
- **Production (100–300 Concurrent Video Calls):** 4–8 vCPU, 8 GB RAM, Unmetered or high-cap bandwidth
- *(Note: LiveKit requires a VPS with root SSH access and Docker. Shared cPanel hosting cannot open UDP ports `50000–60000`.)*

## 2. Firewall Ports to Open (UFW + Bluehost Network Firewall)
- `22/tcp` (SSH)
- `80/tcp`, `443/tcp` (HTTPS & Caddy Auto-SSL + `wss://carenlove.in/rtc`)
- `7881/tcp` (LiveKit RTC over TCP fallback)
- `50000:60000/udp` (LiveKit WebRTC Audio/Video Media)
- `3478/udp`, `5349/tcp` (Built-in TURN Relay for IP privacy & strict NATs)

## 3. Domain DNS + Bluehost VPS Deploy Steps
1. **DNS Settings (BigRock / Domain DNS -> `carenlove.in`):**
   Point `A` record `@` (and `www` CNAME/A) to your **Bluehost VPS Public IP**:
   - Type: `A` | Name: `@` | Points to: `<YOUR_BLUEHOST_VPS_IP>`
   *(Everything — Web App, Admin Desk, Backend API, Socket.IO, and LiveKit — is routed cleanly through `https://carenlove.in` via `infra/Caddyfile`!)*

2. **Install Docker & Open Firewall on Bluehost VPS (Ubuntu 22.04/24.04):**
   ```bash
   sudo apt update && sudo apt install -y git curl ufw
   curl -fsSL https://get.docker.com | sh
   sudo ufw allow 22/tcp
   sudo ufw allow 80/tcp
   sudo ufw allow 443/tcp
   sudo ufw allow 7881/tcp
   sudo ufw allow 3478/udp
   sudo ufw allow 5349/tcp
   sudo ufw allow 50000:60000/udp
   sudo ufw enable
   ```

3. **Clone from GitHub on your Bluehost VPS:**
   ```bash
   git clone https://github.com/VishnuMsd99/Stranger-calling-app.git
   cd Stranger-calling-app
   ```

4. **Update LiveKit Keys & `.env`:**
   - Edit `infra/livekit.yaml` and replace `keys.devkey` with a strong production key & 32+ char secret.
   - Create `.env` in repo root (`cp .env.example .env`) and set production values:
     - `PUBLIC_API_URL=https://carenlove.in`
     - `CORS_ORIGIN=https://carenlove.in`
     - `LIVEKIT_URL=wss://carenlove.in`
     - `LIVEKIT_API_KEY=<matching_key_from_livekit.yaml>`
     - `LIVEKIT_API_SECRET=<matching_32+_char_secret_from_livekit.yaml>`
     - `SMS_ALERT_API_KEY=...` (or `SMS_ALERT_USER` + `SMS_ALERT_PWD`), `SMS_ALERT_SENDER_ID=ESTORE`
     - `JWT_SECRET`, `ADMIN_PASSWORD`, `POSTGRES_PASSWORD`, `ALLOW_DEMO_LOGIN=false`

5. **Start PostgreSQL, Redis, LiveKit, API, Web & Caddy:**
   ```bash
   cd infra
   docker compose --env-file ../.env up -d --build
   ```

6. **Verify:**
   - `https://carenlove.in/` (Web App)
   - `https://carenlove.in/health` (API Health)
   - `https://carenlove.in/admin` (Admin Desk)
   - `https://carenlove.in/child-safety` (Child Safety Standards)

7. **Future Updates from GitHub:**
   ```bash
   git pull origin main
   cd infra && docker compose --env-file ../.env up -d --build
   ```
