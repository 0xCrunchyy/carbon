import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { createDatabase } from './client';

export function runMigrations(dbPath: string, migrationsFolder: string) {
  const { db, close } = createDatabase(dbPath);

  try {
    migrate(db, { migrationsFolder });
    console.log('Migrations completed successfully');
  } finally {
    close();
  }
}

// CLI entry point
if (import.meta.url === `file://${process.argv[1]}`) {
  const dbPath = process.argv[2] || './carbon.db';
  const migrationsFolder = process.argv[3] || './drizzle';

  runMigrations(dbPath, migrationsFolder);
}
