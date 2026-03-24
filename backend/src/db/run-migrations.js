import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from './pool.js';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);
const migrationsDirectory = path.join(currentDirectory, 'migrations');

async function ensureMigrationsTable(client) {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id BIGSERIAL PRIMARY KEY,
      filename VARCHAR(255) NOT NULL UNIQUE,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function getAppliedMigrations(client) {
  const result = await client.query('SELECT filename FROM schema_migrations');
  return new Set(result.rows.map((row) => row.filename));
}

async function getMigrationFiles() {
  const directoryEntries = await fs.readdir(migrationsDirectory, { withFileTypes: true });

  return directoryEntries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((left, right) => left.localeCompare(right));
}

async function applyMigration(client, filename) {
  const fullPath = path.join(migrationsDirectory, filename);
  const sql = await fs.readFile(fullPath, 'utf8');

  await client.query('BEGIN');

  try {
    await client.query(sql);
    await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
    await client.query('COMMIT');
    console.log(`[migrate] applied ${filename}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function runPendingMigrations() {
  const client = await pool.connect();

  try {
    await ensureMigrationsTable(client);
    const appliedMigrations = await getAppliedMigrations(client);
    const migrationFiles = await getMigrationFiles();

    for (const filename of migrationFiles) {
      if (appliedMigrations.has(filename)) {
        console.log(`[migrate] skipped ${filename}`);
        continue;
      }

      await applyMigration(client, filename);
    }

    console.log('[migrate] done');
  } finally {
    client.release();
  }
}

async function main() {
  try {
    await runPendingMigrations();
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  main().catch(async (error) => {
    console.error('[migrate] failed', error);
    await pool.end();
    process.exit(1);
  });
}
