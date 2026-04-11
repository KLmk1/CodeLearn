import { createApp } from './app.js';
import { env } from './config/env.js';
import { pool } from './db/pool.js';
import { runPendingMigrations } from './db/run-migrations.js';
import { ensureTeacherAccount } from './db/seed-teacher.js';

let server = null;

function shutdown(signal) {
  console.log(`[server] received ${signal}, shutting down`);

  if (!server) {
    process.exit(0);
    return;
  }

  server.close(async () => {
    await pool.end();
    console.log('[server] shutdown complete');
    process.exit(0);
  });
}

async function main() {
  await runPendingMigrations();
  await ensureTeacherAccount();

  const app = createApp();
  server = app.listen(env.port, env.host, () => {
    console.log(`[server] listening on http://${env.host}:${env.port}`);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (error) => {
  console.error('[server] unhandledRejection', error);
});
process.on('uncaughtException', (error) => {
  console.error('[server] uncaughtException', error);
});

main().catch(async (error) => {
  console.error('[server] startup failed', error);
  await pool.end();
  process.exit(1);
});
