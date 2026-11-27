import { createApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';
import { getDb } from './backend/src/db/client.js';
import { initializeDatabase } from './backend/src/db/migrate.js';
import { notifyRole } from './backend/src/services/auditLogger.js';
import { processOverdueCallingTasks } from './backend/src/services/callingSlaService.js';
import { addDaysSql } from './backend/src/utils/crypto.js';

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
    await initializeDatabase();
    console.log('[Zippy] Database schema and seeders verified.');
  } catch (err) {
    console.error('[Zippy] Database initialization failed:', err.message);
  }

  const app = createApp();
  app.listen(env.port, () => {
    console.log(`[Zippy] Server running on port ${env.port} (${env.nodeEnv})`);
  });

  // 10-Minute Calling SLA background monitor every 60 seconds
  setInterval(() => {
    processOverdueCallingTasks().catch((err) => {
      console.error('[Zippy SLA Monitor Error]', err.message);
    });
  }, 60_000);

  // Integration token expiry check every 24 hours
  setInterval(() => {
    checkExpiringIntegrationTokens().catch((err) => {
      console.error('[Zippy Token Monitor Error]', err.message);
    });
  }, 24 * 60 * 60_000);
}

bootstrap();
