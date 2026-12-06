import 'dotenv/config';
import express from 'express';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createExpressApp } from './server/express.ts';

function assertNoExposedServerSecrets(): void {
  const forbiddenViteKeys = [
    'VITE_GEMINI_API_KEY',
    'VITE_FIREBASE_PRIVATE_KEY',
    'VITE_FIREBASE_SERVICE_ACCOUNT_JSON',
    'VITE_CRON_SECRET',
  ];
  for (const key of forbiddenViteKeys) {
    if (process.env[key]) {
      throw new Error(`Security violation: ${key} must never be prefixed with VITE_.`);
    }
  }
}

async function startServer(): Promise<void> {
  assertNoExposedServerSecrets();

  const app = createExpressApp();
  const port = Number(process.env.PORT || 3000);
  const isProduction = process.env.NODE_ENV === 'production';

  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = resolve(process.cwd(), 'dist');
    if (existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(resolve(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`LIFEOS server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((error) => {
  console.error('Failed to start LIFEOS server:', error);
  process.exit(1);
});
