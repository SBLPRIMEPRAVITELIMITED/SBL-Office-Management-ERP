import { runSchemaMigrations } from './schema.js';
import { runSeeders } from './seeder.js';
import { closeDb } from './client.js';

export async function initializeDatabase() {
  await runSchemaMigrations();
  await runSeeders();
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('migrate.js')) {
  initializeDatabase()
    .then(async () => {
      console.log('MySQL schema migrated and seeded successfully.');
      await closeDb();
    })
    .catch(async (err) => {
      console.error('Migration failed:', err);
      await closeDb();
      process.exit(1);
    });
}
