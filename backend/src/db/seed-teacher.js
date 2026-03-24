import { pool } from './pool.js';
import {
  findUserByEmail,
  insertUser,
  normalizeEmail,
  serializeUser,
  updateUserCredentials,
} from '../modules/auth/auth.repository.js';
import { hashPassword } from '../utils/password.js';

function getSeedConfig() {
  return {
    email: normalizeEmail(process.env.TEACHER_EMAIL ?? 'teacher@test.com'),
    password: process.env.TEACHER_PASSWORD ?? 'teacher123',
    name: (process.env.TEACHER_NAME ?? 'Demo Teacher').trim(),
  };
}

async function main() {
  const config = getSeedConfig();

  if (!config.name) {
    throw new Error('TEACHER_NAME must not be empty');
  }

  if (!config.password) {
    throw new Error('TEACHER_PASSWORD must not be empty');
  }

  const passwordHash = await hashPassword(config.password);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const existingUser = await findUserByEmail(config.email, client);
    let userRecord;
    let action;

    if (existingUser) {
      if (!['teacher', 'admin'].includes(existingUser.role)) {
        throw new Error(
          `User ${config.email} already exists with role "${existingUser.role}" and cannot be reseeded as teacher`,
        );
      }

      userRecord = await updateUserCredentials(
        {
          id: existingUser.id,
          passwordHash,
          name: config.name,
          role: existingUser.role === 'admin' ? 'admin' : 'teacher',
        },
        client,
      );
      action = 'updated';
    } else {
      userRecord = await insertUser(
        {
          email: config.email,
          passwordHash,
          name: config.name,
          role: 'teacher',
        },
        client,
      );
      action = 'created';
    }

    await client.query('COMMIT');

    const user = serializeUser(userRecord);
    console.log(`[seed:teacher] ${action} ${user.email} (${user.role})`);
    console.log(`[seed:teacher] login: ${config.email} / ${config.password}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(async (error) => {
  console.error('[seed:teacher] failed', error);
  await pool.end();
  process.exit(1);
});
