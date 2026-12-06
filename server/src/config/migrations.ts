import { readFile } from 'node:fs/promises';
import { db } from './db.ts';

const initialSchemaUrl = new URL('../../sql/001_initial_schema.sql', import.meta.url);

export async function runMigrations(): Promise<void> {
  const initialSchema = await readFile(initialSchemaUrl, 'utf8');
  await db.query(initialSchema);

  const verification = await db.query<{
    users: string | null;
    projects: string | null;
    reviews: string | null;
  }>(
    `SELECT to_regclass('users') AS users, to_regclass('projects') AS projects, to_regclass('reviews') AS reviews`
  );
  const tables = verification.rows[0];
  if (!tables?.users || !tables.projects || !tables.reviews) {
    throw new Error(
      'Database migration did not create the required users, projects, and reviews tables.'
    );
  }
}
