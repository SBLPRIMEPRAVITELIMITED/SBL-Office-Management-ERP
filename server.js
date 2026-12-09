import fs from 'node:fs';
import { createApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';
import { CLIENT_INDEX_HTML } from './backend/src/config/paths.js';
import { getDb } from './backend/src/db/client.js';
import { initializeDatabase } from './backend/src/db/migrate.js';
import { notifyRole } from './backend/src/services/auditLogger.js';
import { processOverdueCallingTasks } from './backend/src/services/callingSlaService.js';
import { addDaysSql } from './backend/src/utils/crypto.js';
import { buildClient } from './scripts/build-client.mjs';

async function checkExpiringIntegrationTokens() {
  const db = await getDb();
  const threshold = addDaysSql(7);
  const expiring = await db.query(
    'SELECT id, provider, display_name, token_expires_at FROM api_integrations WHERE is_active = 1 AND token_expires_at IS NOT NULL AND token_expires_at <= ?',
    [threshold]
  );
  for (const item of expiring) {
    const payload = {
      category: 'token_expiry',
      title: `API Token Expiring: ${item.display_name}`,
      message: `Provider ${item.provider} token expires on ${item.token_expires_at}.`,
      actionUrl: '/integrations',
      meta: { api_integration_id: item.id },
    };
    await notifyRole('ceo', payload, db);
    await notifyRole('digital_marketing_manager', payload, db);
  }
}

async function bootstrap() {
  try {
    if (env.db.connection === 'mysql' && env.db.isDefaultRootWithoutPassword) {
      console.warn(
        '[SBL] MySQL credentials (DB_USERNAME / DB_PASSWORD / DB_DATABASE) are not configured in environment variables; falling back to root@127.0.0.1.'
      );
    }
    await initializeDatabase();
    console.log('[SBL] Database schema and seeders verified.');
  } catch (err) {
    console.error('[SBL] Database initialization failed:', err.message);
  }

  const frontendBuildState = {
    building: false,
    error: null,
  };

  const app = createApp({ getFrontendBuildState: () => frontendBuildState });
  app.listen(env.port, () => {
    console.log(`[SBL] Server running on port ${env.port} (${env.nodeEnv})`);
  });

  if (!fs.existsSync(CLIENT_INDEX_HTML) && process.env.SKIP_CLIENT_BUILD !== '1') {
    frontendBuildState.building = true;
    console.warn(`[SBL] Frontend bundle missing at ${CLIENT_INDEX_HTML}. Building automatically...`);
    buildClient({ force: false, skipInstallIfPresent: true })
      .then(() => {
        frontendBuildState.building = false;
        frontendBuildState.error = null;
        console.log('[SBL] Frontend bundle built and ready to serve.');
      })
      .catch((err) => {
        frontendBuildState.building = false;
        frontendBuildState.error = err.message;
        console.error('[SBL] Automatic frontend build failed:', err.message);
      });
  }

  // 10-Minute Calling SLA background monitor every 60 seconds
  setInterval(() => {
    processOverdueCallingTasks().catch((err) => {
      console.error('[SBL SLA Monitor Error]', err.message);
    });
  }, 60_000);

  // Integration token expiry check every 24 hours
  setInterval(() => {
    checkExpiringIntegrationTokens().catch((err) => {
      console.error('[SBL Token Monitor Error]', err.message);
    });
  }, 24 * 60 * 60_000);
}

bootstrap();
