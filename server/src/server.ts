import dns from 'node:dns';
import 'dotenv/config';
import app from './app.ts';
import { connectDB, db } from './config/db.ts';
import { runMigrations } from './config/migrations.ts';

const dnsServers = process.env.DNS_SERVERS?.split(',')
  .map((server) => server.trim())
  .filter(Boolean) || ['8.8.8.8', '8.8.4.4'];
dns.setServers(dnsServers);

const port = Number(process.env.PORT) || 5000;
try {
  if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing from server/.env');
  await connectDB();
  await runMigrations();
  console.info('PostgreSQL schema is up to date');
  app.listen(port, () => console.info(`CodeSentryAI API listening on ${port}`));
} catch (error) {
  console.error('Startup failed:', error instanceof Error ? error.message : error);
  await db.end();
  process.exit(1);
}
