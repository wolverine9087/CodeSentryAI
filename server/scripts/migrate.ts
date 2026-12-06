import 'dotenv/config';
import { db, connectDB } from '../src/config/db.ts';
import { runMigrations } from '../src/config/migrations.ts';

try {
  await connectDB();
  await runMigrations();
  console.info('PostgreSQL schema is up to date.');
} catch (error) {
  console.error('Database migration failed:', error);
  process.exitCode = 1;
} finally {
  await db.end();
}
