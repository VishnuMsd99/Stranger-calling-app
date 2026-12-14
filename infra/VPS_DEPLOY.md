# Koode VPS Deployment Guide (Ubuntu 22.04 / 24.04)

## 1. Recommended Minimum VPS Specs
- **Testing / Soft Launch:** 2 vCPU, 4 GB RAM, 40 GB SSD, 1 Gbps Port
- **Production (100–300 Concurrent Video Calls):** 4–8 vCPU, 8 GB RAM, Unmetered or high-cap bandwidth

## 2. Firewall Ports to Open (UFW / Cloud Firewall)
- `22/tcp` (SSH)
- `80/tcp`, `443/tcp` (HTTPS & Caddy Auto-SSL)
- `7881/tcp` (LiveKit RTC over TCP fallback)
- `50000:60000/udp` (LiveKit WebRTC Media)
- `3478/udp`, `5349/tcp` (Built-in TURN Relay for IP privacy & strict NATs)

## 3. Hostinger Subdomain (`stranger-calling.webtooliner.com`) + GitHub Deploy Steps
1. **Hostinger DNS Settings (hPanel -> `webtooliner.com` -> DNS / Nameservers):**
   Ensure an `A` record points `stranger-calling` to your **VPS Public IP**:
   - Type: `A` | Name: `stranger-calling` | Points to: `<YOUR_VPS_IP>`
   *(Everything—Web App, Admin Desk, Backend API, Socket.IO, and LiveKit—is routed cleanly through `https://stranger-calling.webtooliner.com` via `infra/Caddyfile`!)*
   *(Note: If you have Hostinger Shared Hosting instead of a VPS, Shared Hosting alone cannot run LiveKit UDP ports `50000-60000` or long-running WebSockets — point the `A` record to your VPS IP).*
2. **Clone from GitHub on your VPS:**
   ```bash
   git clone https://github.com/VishnuMsd99/Stranger-calling-app.git
   cd Stranger-calling-app
   ```
3. Copy `.env.example` to `.env` and set production values:
   - `PUBLIC_API_URL=https://stranger-calling.webtooliner.com`
   - `CORS_ORIGIN=https://stranger-calling.webtooliner.com`
   - `LIVEKIT_URL=wss://stranger-calling.webtooliner.com`
   - `LIVEKIT_API_KEY=devkey` and `LIVEKIT_API_SECRET=<matching_32+_char_secret_from_livekit.yaml>`
   - Plus `JWT_SECRET`, `ADMIN_PASSWORD`, `RAZORPAY_*`, `FAST2SMS_API_KEY` / `MSG91_*`
4. Run on VPS:
   ```bash
   cd infra
   docker compose up -d --build
   ```
5. Open `https://stranger-calling.webtooliner.com/` (Web App), `https://stranger-calling.webtooliner.com/admin` (Admin Desk), and `https://stranger-calling.webtooliner.com/delete-account`.
6. **Future Updates from GitHub:**
   ```bash
   git pull origin main
   cd infra && docker compose up -d --build
   ```
