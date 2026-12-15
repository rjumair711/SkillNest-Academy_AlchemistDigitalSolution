/** Environment configuration. Fails fast at boot when a required variable is missing. */
const required = ['DATABASE_URL', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_ANON_KEY'];

const missing = required.filter((k) => !process.env[k]);
if (missing.length && process.env.NODE_ENV !== 'test') {
  console.error(`[config] Missing environment variables: ${missing.join(', ')}. Copy backend/.env.example to backend/.env and fill it in.`);
  process.exit(1);
}

const list = (v) => (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export const config = {
  port: Number(process.env.PORT ?? 4000),
  env: process.env.NODE_ENV ?? 'development',
  databaseUrl: process.env.DATABASE_URL,
  dbSsl: process.env.DATABASE_SSL !== 'false',
  supabaseUrl: process.env.SUPABASE_URL,
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  anonKey: process.env.SUPABASE_ANON_KEY,
  /** Public URL of the frontend: used for CORS, password links, and certificate QR codes. */
  frontendUrl: (process.env.FRONTEND_URL ?? 'http://localhost:5173').replace(/\/$/, ''),
  corsOrigins: list(process.env.CORS_ORIGINS ?? process.env.FRONTEND_URL ?? 'http://localhost:5173'),
  privateBucket: process.env.STORAGE_PRIVATE_BUCKET ?? 'academy-files',
  publicBucket: process.env.STORAGE_PUBLIC_BUCKET ?? 'public-assets',
  /** Minimum percentage on every assignment of a course for the certificate to be issued. */
  certPassPercent: Number(process.env.CERT_PASS_PERCENT ?? 50),
  academyName: process.env.ACADEMY_NAME ?? 'SkillNest Academy',
};
