import { config } from './config.js';
import { createApp } from './app.js';
import { pool } from './db.js';
import { publishDueAnnouncements } from './routes/announcements.js';

const app = createApp();
const server = app.listen(config.port, () => console.log(`[api] SkillNest API listening on :${config.port} (${config.env})`));

// Publish scheduled announcements once a minute.
const timer = setInterval(() => void publishDueAnnouncements(), 60_000);
void publishDueAnnouncements();

function shutdown(signal) {
  console.log(`[api] ${signal} received, shutting down`);
  clearInterval(timer);
  server.close(() => pool.end().finally(() => process.exit(0)));
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
