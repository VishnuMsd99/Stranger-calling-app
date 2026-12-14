import http from 'node:http';
import { createApp } from './app';
import { config } from './config';
import { db } from './db/adapter';
import { seedDatabase } from './db/seed';
import { initSocketServer } from './socket';

async function main() {
  await db.init();
  await seedDatabase(db);

  const app = createApp();
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(config.port, () => {
    console.log(`[${config.appName} API] Listening on http://localhost:${config.port} (DB: ${db.engine})`);
  });
}

main().catch((err) => {
  console.error('Fatal API startup error:', err);
  process.exit(1);
});
