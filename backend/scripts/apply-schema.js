/**
 * Applies supabase/schema.sql to the database in DATABASE_URL.
 * Usage: npm run db:schema        (from /backend, with .env filled in)
 * WARNING: the schema drops and recreates the app's tables. Run it on a fresh project, then `npm run seed`.
 */
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';

const here = path.dirname(fileURLToPath(import.meta.url));
const file = path.resolve(here, '../../supabase/schema.sql');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set. Fill in backend/.env first.');
  process.exit(1);
}
if (!process.argv.includes('--yes')) {
  console.error('This drops and recreates every SkillNest table. Re-run with:  npm run db:schema -- --yes');
  process.exit(1);
}

const client = new pg.Client({ connectionString: process.env.DATABASE_URL, ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false } });
await client.connect();
try {
  const sql = await readFile(file, 'utf8');
  await client.query(sql);
  console.log(`✔ Applied ${path.relative(process.cwd(), file)}`);
} catch (e) {
  console.error('✖ Schema failed:', e.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
