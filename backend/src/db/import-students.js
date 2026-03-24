import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from './pool.js';
import {
  findUserByEmail,
  insertUser,
  normalizeEmail,
  updateUserCredentials,
} from '../modules/auth/auth.repository.js';
import { hashPassword } from '../utils/password.js';

const currentFilePath = fileURLToPath(import.meta.url);
const currentDirectory = path.dirname(currentFilePath);

function parseCsvLine(line) {
  const cells = [];
  let currentValue = '';
  let isInsideQuotes = false;

  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];

    if (character === '"') {
      if (isInsideQuotes && line[index + 1] === '"') {
        currentValue += '"';
        index += 1;
        continue;
      }

      isInsideQuotes = !isInsideQuotes;
      continue;
    }

    if (character === ',' && !isInsideQuotes) {
      cells.push(currentValue.trim());
      currentValue = '';
      continue;
    }

    currentValue += character;
  }

  cells.push(currentValue.trim());
  return cells;
}

function parseCsvRecords(content, defaultPassword) {
  const lines = content.replace(/^\ufeff/, '').split(/\r?\n/);
  let headers = null;
  const records = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];

    if (!line.trim()) {
      continue;
    }

    const values = parseCsvLine(line);

    if (!headers) {
      headers = values.map((value) => value.trim().toLowerCase());

      if (!headers.includes('email') || !headers.includes('name')) {
        throw new Error('CSV header must include at least "email" and "name" columns');
      }

      continue;
    }

    const rawRecord = Object.fromEntries(
      headers.map((header, valueIndex) => [header, values[valueIndex] ?? '']),
    );
    const email = rawRecord.email ? normalizeEmail(rawRecord.email) : '';
    const name = rawRecord.name?.trim() ?? '';
    const password = rawRecord.password?.trim() || defaultPassword;
    const groupName =
      rawRecord.group?.trim() ||
      rawRecord.group_name?.trim() ||
      rawRecord.groupname?.trim() ||
      '';
    const lineNumber = index + 1;

    if (!email) {
      throw new Error(`Row ${lineNumber}: email is required`);
    }

    if (!name) {
      throw new Error(`Row ${lineNumber}: name is required`);
    }

    if (!password) {
      throw new Error(
        `Row ${lineNumber}: password is empty and DEFAULT_STUDENT_PASSWORD is not configured`,
      );
    }

    records.push({
      lineNumber,
      email,
      name,
      password,
      groupName,
    });
  }

  return records;
}

function resolveCsvPath(cliArgument) {
  if (cliArgument) {
    return path.resolve(process.cwd(), cliArgument);
  }

  return path.join(currentDirectory, 'seeds', 'students.sample.csv');
}

async function getOrCreateGroup(groupName, teacherId, db, cache) {
  const normalizedGroupName = groupName.trim();
  const cacheKey = normalizedGroupName.toLowerCase();

  if (cache.has(cacheKey)) {
    return {
      id: cache.get(cacheKey),
      created: false,
    };
  }

  const existingGroupResult = await db.query(
    `
      SELECT id
      FROM groups
      WHERE teacher_id = $1 AND LOWER(name) = LOWER($2)
      LIMIT 1
    `,
    [teacherId, normalizedGroupName],
  );

  if (existingGroupResult.rows[0]) {
    const groupId = Number(existingGroupResult.rows[0].id);
    cache.set(cacheKey, groupId);
    return { id: groupId, created: false };
  }

  const insertedGroupResult = await db.query(
    `
      INSERT INTO groups (name, teacher_id)
      VALUES ($1, $2)
      RETURNING id
    `,
    [normalizedGroupName, teacherId],
  );

  const groupId = Number(insertedGroupResult.rows[0].id);
  cache.set(cacheKey, groupId);
  return { id: groupId, created: true };
}

async function upsertStudent(student, teacherId, db) {
  const existingUser = await findUserByEmail(student.email, db);
  const passwordHash = await hashPassword(student.password);

  if (existingUser) {
    if (existingUser.role !== 'student') {
      throw new Error(
        `Row ${student.lineNumber}: user ${student.email} already exists with role "${existingUser.role}"`,
      );
    }

    const updatedUser = await updateUserCredentials(
      {
        id: existingUser.id,
        passwordHash,
        name: student.name,
        role: 'student',
        teacherId,
      },
      db,
    );

    return { userRecord: updatedUser, created: false };
  }

  const insertedUser = await insertUser(
    {
      email: student.email,
      passwordHash,
      name: student.name,
      role: 'student',
      teacherId,
    },
    db,
  );

  return { userRecord: insertedUser, created: true };
}

async function main() {
  const csvPath = resolveCsvPath(process.argv[2]);
  const teacherEmail = normalizeEmail(process.argv[3] ?? process.env.TEACHER_EMAIL ?? 'teacher@test.com');
  const defaultStudentPassword = process.env.DEFAULT_STUDENT_PASSWORD ?? 'student123';
  const csvContent = await fs.readFile(csvPath, 'utf8');
  const students = parseCsvRecords(csvContent, defaultStudentPassword);

  if (students.length === 0) {
    console.log(`[import:students] no rows found in ${csvPath}`);
    return;
  }

  const client = await pool.connect();
  const groupCache = new Map();
  const stats = {
    totalRows: students.length,
    createdStudents: 0,
    updatedStudents: 0,
    createdGroups: 0,
    createdMemberships: 0,
  };

  try {
    await client.query('BEGIN');

    const teacher = await findUserByEmail(teacherEmail, client);

    if (!teacher || teacher.role !== 'teacher') {
      throw new Error(
        `Teacher ${teacherEmail} was not found. Run "npm run seed:teacher" first.`,
      );
    }

    for (const student of students) {
      const { userRecord, created } = await upsertStudent(student, teacher.id, client);

      if (created) {
        stats.createdStudents += 1;
      } else {
        stats.updatedStudents += 1;
      }

      if (!student.groupName) {
        continue;
      }

      const { id: groupId, created: createdGroup } = await getOrCreateGroup(
        student.groupName,
        teacher.id,
        client,
        groupCache,
      );

      if (createdGroup) {
        stats.createdGroups += 1;
      }

      const membershipResult = await client.query(
        `
          INSERT INTO group_students (group_id, student_id)
          VALUES ($1, $2)
          ON CONFLICT DO NOTHING
          RETURNING group_id
        `,
        [groupId, userRecord.id],
      );

      stats.createdMemberships += membershipResult.rowCount;
    }

    await client.query('COMMIT');

    console.log(`[import:students] imported from ${csvPath}`);
    console.log(
      `[import:students] rows=${stats.totalRows} created=${stats.createdStudents} updated=${stats.updatedStudents}`,
    );
    console.log(
      `[import:students] groups_created=${stats.createdGroups} memberships_created=${stats.createdMemberships}`,
    );
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(async (error) => {
  console.error('[import:students] failed', error);
  await pool.end();
  process.exit(1);
});
