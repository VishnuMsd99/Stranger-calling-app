import cors from 'cors';
import express from 'express';
import { config } from './config';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { callsRouter } from './routes/calls';
import { discoveryRouter } from './routes/discovery';
import { legalRouter } from './routes/legal';
import { profilesRouter } from './routes/profiles';
import { walletRouter } from './routes/wallet';

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? '*' : config.corsOrigin.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '16mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, app: config.appName, env: config.nodeEnv });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/discovery', discoveryRouter);
  app.use('/api/profiles', profilesRouter);
  app.use('/api/calls', callsRouter);
  app.use('/api/wallet', walletRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/legal', legalRouter);

  return app;
}
