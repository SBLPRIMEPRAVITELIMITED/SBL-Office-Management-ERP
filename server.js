import { createApp } from './backend/src/app.js';
import { env } from './backend/src/config/env.js';
import { initializeDatabase } from './backend/src/db/migrate.js';
import { processOverdueCallingTasks } from './backend/src/services/callingSlaService.js';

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
}

bootstrap();
