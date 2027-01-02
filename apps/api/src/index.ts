import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createApp } from './app';
import { config } from './config';
import { db } from './db/adapter';
import { cleanupLegacySeededCoinPacks, cleanupSeededDemoAccounts, seedDatabase } from './db/seed';
import { initSocketServer } from './socket';

async function main() {
  await db.init();
  await seedDatabase(db, { includeDemoUsers: false });
  await cleanupSeededDemoAccounts(db);
  await cleanupLegacySeededCoinPacks(db);

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  // Unified Single-Port Mode for Hostinger Cloud Startup (Managed Node.js Web App)
  const webDir = path.resolve(__dirname, '../../web');
  const shouldServeWeb =
    process.env.SERVE_WEB === 'true' ||
    (config.nodeEnv === 'production' && process.env.SERVE_WEB !== 'false' && fs.existsSync(path.join(webDir, '.next')));

  if (shouldServeWeb) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const next = require('next');
    const nextApp = next({ dev: false, dir: webDir });
    await nextApp.prepare();
    const handle = nextApp.getRequestHandler();
    app.use((req, res) => {
      if (!req.path.startsWith('/_next/static') && !req.path.startsWith('/_next/image')) {
        const origSetHeader = res.setHeader.bind(res);
        res.setHeader = ((name: string, value: number | string | readonly string[]) => {
          if (name.toLowerCase() === 'cache-control') {
            return origSetHeader(name, 'no-store, no-cache, must-revalidate, proxy-revalidate');
          }
          return origSetHeader(name, value);
        }) as typeof res.setHeader;
      }
      return handle(req, res);
    });
    console.log(`[${config.appName}] Serving Next.js Web UI + API on single port ${config.port}`);
  }

  server.listen(config.port, () => {
    console.log(`[${config.appName} API] Listening on http://localhost:${config.port} (DB: ${db.engine})`);
  });
}

main().catch((err) => {
  console.error('Fatal API startup error:', err);
  process.exit(1);
});
