import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env.js';
import { CLIENT_DIST_DIR } from './config/paths.js';
import { getDb } from './db/client.js';
import { httpCompression } from './middleware/compression.js';
import accountantRoutes from './routes/accountant.js';
import authRoutes from './routes/auth.js';
import ceoRoutes from './routes/ceo.js';
import developerRoutes from './routes/developer.js';
import existingClientsRoutes from './routes/existingClients.js';
import financeRoutes from './routes/finance.js';
import homeRoutes from './routes/home.js';
import integrationRoutes from './routes/integrations.js';
import itDevelopersRoutes from './routes/itDevelopers.js';
import leadsRoutes from './routes/leads.js';
import managerRoutes from './routes/manager.js';
import marketingRoutes from './routes/marketing.js';
import salesRoutes from './routes/sales.js';
import startupClientMaintenanceRoutes from './routes/startupClientMaintenance.js';
import startupProductsRoutes from './routes/startupProducts.js';
import telecallerRoutes from './routes/telecaller.js';
import webhookRoutes from './routes/webhooks.js';

export function createApp({ clientDist = CLIENT_DIST_DIR, getFrontendBuildState = null } = {}) {
  const app = express();
  app.set('trust proxy', 1);

  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: true, credentials: true }));
  app.use(httpCompression({ threshold: 1024 }));
  app.use(cookieParser());
  app.use(
    express.json({
      limit: '2mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf.toString('utf8');
      },
    })
  );
  app.use(express.urlencoded({ extended: true }));

  // Telemetry & API cache safety headers
  app.use('/api', (req, res, next) => {
    const startNs = process.hrtime.bigint();
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const origEnd = res.end.bind(res);
    res.end = (...args) => {
      if (!res.headersSent) {
        const ms = Number(process.hrtime.bigint() - startNs) / 1e6;
        res.setHeader('X-Response-Time', `${ms.toFixed(1)}ms`);
      }
      return origEnd(...args);
    };
    next();
  });

  const healthHandler = async (_req, res) => {
    try {
      const db = await getDb();
      await db.queryOne('SELECT 1 AS ok');
      res.json({
        status: 'ok',
        service: 'sbl-office-management-software',
        dialect: db.dialect,
        uptime_seconds: Math.round(process.uptime()),
      });
    } catch (err) {
      res.status(503).json({ status: 'degraded', error: err.message });
    }
  };

  app.get('/up', healthHandler);
  app.get('/api/v1/health', healthHandler);

  app.use('/api/v1/public', rateLimit({ windowMs: 60_000, max: 60 }));
  app.use('/api/v1', webhookRoutes);
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1', homeRoutes);
  app.use('/api/v1', leadsRoutes);
  app.use('/api/v1/marketing', marketingRoutes);
  app.use('/api/v1/telecaller', telecallerRoutes);
  app.use('/api/v1/developer', developerRoutes);
  app.use('/api/v1/sales', salesRoutes);
  app.use('/api/v1/manager', managerRoutes);
  app.use('/api/v1/ceo', ceoRoutes);
  app.use('/api/v1/finance', financeRoutes);
  app.use('/api/v1/accountant', accountantRoutes);
  app.use('/api/v1/integrations', integrationRoutes);
  app.use('/api/v1/it-developers', itDevelopersRoutes);
  app.use('/api/v1/existing-clients', existingClientsRoutes);
  app.use('/api/v1/startup-products', startupProductsRoutes);
  app.use('/api/v1/startup-client-maintenance', startupClientMaintenanceRoutes);

  app.use(['/api', '/api/*'], (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built React frontend SPA in production / full-stack mode
  const resolvedClientDist = path.resolve(clientDist);
  const indexHtmlPath = path.join(resolvedClientDist, 'index.html');
  const assetsDir = path.join(resolvedClientDist, 'assets');

  if (!fs.existsSync(indexHtmlPath) && process.env.NODE_ENV !== 'test') {
    console.warn(`[SBL] Frontend bundle missing at ${indexHtmlPath}. Run "npm run build" to generate client/dist.`);
  }

  app.use('/assets', express.static(assetsDir, { maxAge: '365d', immutable: true }));
  app.use('/assets/*', (_req, res) => res.status(404).end());
  app.use(
    express.static(resolvedClientDist, {
      maxAge: '1h',
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );

  app.get('*', (req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) return next();

    if (fs.existsSync(indexHtmlPath)) {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(indexHtmlPath);
    }

    const buildState = typeof getFrontendBuildState === 'function' ? getFrontendBuildState() : null;
    const isBuilding = Boolean(buildState?.building);
    if (isBuilding) {
      res.setHeader('Retry-After', '5');
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.status(503).type('html').send(`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${isBuilding ? '<meta http-equiv="refresh" content="5" />' : ''}
    <title>SBL Office Management Software — Preparing Application</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #0b132b; color: #f8fafc; margin: 0; display: grid; place-items: center; min-height: 100vh; padding: 24px; }
      .card { max-width: 560px; background: #14213d; border: 1px solid rgba(255,255,255,0.14); border-radius: 12px; padding: 28px; box-shadow: 0 12px 32px rgba(0,0,0,0.35); }
      h1 { margin: 0 0 12px; font-size: 20px; }
      p { margin: 0 0 12px; color: #cbd5e1; line-height: 1.5; }
      code { background: rgba(15,23,42,0.75); padding: 2px 6px; border-radius: 4px; color: #93c5fd; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${isBuilding ? 'Preparing Frontend Build...' : 'Frontend Build Not Found'}</h1>
      <p>${
        isBuilding
          ? 'The server is compiling the React application bundle right now. This page will automatically refresh in a few seconds.'
          : 'The React production bundle (<code>client/dist/index.html</code>) has not been built on this server yet.'
      }</p>
      <p>Run <code>npm run build</code> (or verify Hostinger Build Command is <code>npm run build</code> and Output Directory is empty) and restart <code>server.js</code>.</p>
      ${buildState?.error ? `<p><strong>Build error:</strong> <code>${String(buildState.error).replace(/[<>&]/g, '')}</code></p>` : ''}
    </div>
  </body>
</html>`);
  });

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    const msg = String(err.message || 'Internal Server Error');
    if (err.code === 'ER_ACCESS_DENIED_ERROR' && env.db.isDefaultRootWithoutPassword) {
      return res.status(503).json({
        error:
          'Database credentials are missing in hosting environment. Set DB_HOST, DB_DATABASE, DB_USERNAME, and DB_PASSWORD in Hostinger Environment Variables and redeploy.',
      });
    }
    return res.status(status).json({ error: msg });
  });

  return app;
}
