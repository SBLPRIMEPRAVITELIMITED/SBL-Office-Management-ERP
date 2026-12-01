import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import fs from 'node:fs';
import path from 'node:path';
import { getDb } from './db/client.js';
import { httpCompression } from './middleware/compression.js';
import accountantRoutes from './routes/accountant.js';
import authRoutes from './routes/auth.js';
import ceoRoutes from './routes/ceo.js';
import developerRoutes from './routes/developer.js';
import dsaLoansRoutes from './routes/dsaLoans.js';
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

export function createApp() {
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
        service: 'zippy-automation-system',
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
  app.use('/api/v1/dsa-loans', dsaLoansRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Serve built React frontend SPA in production / full-stack mode
  const clientDist = path.resolve('client/dist');
  if (fs.existsSync(clientDist)) {
    const assetsDir = path.join(clientDist, 'assets');
    if (fs.existsSync(assetsDir)) {
      app.use('/assets', express.static(assetsDir, { maxAge: '365d', immutable: true }));
    }
    app.use(
      express.static(clientDist, {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    res.status(status).json({ error: err.message || 'Internal Server Error' });
  });

  return app;
}
