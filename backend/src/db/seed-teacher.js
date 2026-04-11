import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from './pool.js';
import {
  findUserByEmail,
  insertUser,
  normalizeEmail,
  serializeUser,
  updateUserCredentials,
} from '../modules/auth/auth.repository.js';
import { hashPassword } from '../utils/password.js';

const currentFilePath = fileURLToPath(import.meta.url);

function getSeedConfig() {
  return {
    email: normalizeEmail(process.env.TEACHER_EMAIL ?? 'teacher@test.com'),
    password: process.env.TEACHER_PASSWORD ?? 'teacher123',
    name: (process.env.TEACHER_NAME ?? 'Demo Teacher').trim(),
  };
}

async function upsertTeacher(config, client) {
  const existingUser = await findUserByEmail(config.email, client);

  if (existingUser) {
    if (!['teacher', 'admin'].includes(existingUser.role)) {
      throw new Error(
        `User ${config.email} already exists with role "${existingUser.role}" and cannot be reseeded as teacher`,
      );
    }

    const userRecord = await updateUserCredentials(
      {
        id: existingUser.id,
        passwordHash: config.passwordHash,
        name: config.name,
        role: existingUser.role === 'admin' ? 'admin' : 'teacher',
      },
      client,
    );

    return {
      action: 'updated',
      userRecord,
    };
  }

  const userRecord = await insertUser(
    {
      email: config.email,
      passwordHash: config.passwordHash,
      name: config.name,
      role: 'teacher',
    },
    client,
  );

  return {
    action: 'created',
    userRecord,
  };
}

export async function ensureTeacherAccount({ resetExistingPassword = false } = {}) {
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

    if (existingUser && !['teacher', 'admin'].includes(existingUser.role)) {
      throw new Error(
        `User ${config.email} already exists with role "${existingUser.role}" and cannot be reseeded as teacher`,
      );
    }

    const shouldCreateTeacher = !existingUser;

    let action = 'skipped';
    let userRecord = existingUser;

    if (shouldCreateTeacher || resetExistingPassword) {
      const result = await upsertTeacher(
        {
          ...config,
          passwordHash,
        },
        client,
      );

      action = result.action;
      userRecord = result.userRecord;
    }

    await client.query('COMMIT');

    const user = serializeUser(userRecord);
    console.log(`[seed:teacher] ${action} ${user.email} (${user.role})`);

    if (action !== 'skipped') {
      console.log(`[seed:teacher] login: ${config.email} / ${config.password}`);
    }

    return {
      action,
      user,
      login: config.email,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function main() {
  try {
    await ensureTeacherAccount({ resetExistingPassword: true });
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  main().catch(async (error) => {
    console.error('[seed:teacher] failed', error);
    await pool.end();
    process.exit(1);
  });
}
