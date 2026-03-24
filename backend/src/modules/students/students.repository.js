import { pool } from '../../db/pool.js';

function toIsoString(value) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

function toNullableNumber(value) {
  if (value === null || value === undefined) {
    return null;
  }

  return Number(value);
}

function serializeStudent(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    login: row.email,
    email: row.email,
    name: row.name,
    firstName: row.first_name ?? null,
    lastName: row.last_name ?? null,
    teacherId: toNullableNumber(row.teacher_id),
    groups: Array.isArray(row.groups) ? row.groups.map((group) => ({
      id: Number(group.id),
      name: group.name,
    })) : [],
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

const STUDENT_COLUMNS = `
  u.id,
  u.email,
  u.name,
  u.first_name,
  u.last_name,
  u.teacher_id,
  u.created_at,
  u.updated_at,
  COALESCE(
    JSONB_AGG(
      DISTINCT JSONB_BUILD_OBJECT(
        'id', g.id,
        'name', g.name
      )
    ) FILTER (WHERE g.id IS NOT NULL),
    '[]'::jsonb
  ) AS groups
`;

export async function listStudentsForTeacher(teacherId, db = pool) {
  const result = await db.query(
    `
      SELECT ${STUDENT_COLUMNS}
      FROM users u
      LEFT JOIN group_students gs ON gs.student_id = u.id
      LEFT JOIN groups g ON g.id = gs.group_id
      WHERE u.role = 'student' AND u.teacher_id = $1
      GROUP BY u.id, u.email, u.name, u.first_name, u.last_name, u.teacher_id, u.created_at, u.updated_at
      ORDER BY LOWER(u.name) ASC, LOWER(u.email) ASC
    `,
    [teacherId],
  );

  return result.rows.map(serializeStudent);
}

export async function findStudentByIdForTeacher(studentId, teacherId, db = pool) {
  const result = await db.query(
    `
      SELECT ${STUDENT_COLUMNS}
      FROM users u
      LEFT JOIN group_students gs ON gs.student_id = u.id
      LEFT JOIN groups g ON g.id = gs.group_id
      WHERE u.id = $1 AND u.role = 'student' AND u.teacher_id = $2
      GROUP BY u.id, u.email, u.name, u.first_name, u.last_name, u.teacher_id, u.created_at, u.updated_at
      LIMIT 1
    `,
    [studentId, teacherId],
  );

  return serializeStudent(result.rows[0] ?? null);
}

export async function updateStudentByIdForTeacher(
  { studentId, teacherId, email, name, firstName, lastName, passwordHash = null },
  db = pool,
) {
  const result = await db.query(
    `
      UPDATE users
      SET
        email = $3,
        name = $4,
        first_name = $5,
        last_name = $6,
        password_hash = COALESCE($7, password_hash),
        updated_at = NOW()
      WHERE id = $1 AND role = 'student' AND teacher_id = $2
      RETURNING id, email, name, first_name, last_name, teacher_id, created_at, updated_at
    `,
    [studentId, teacherId, email, name.trim(), firstName, lastName, passwordHash],
  );

  return result.rows[0] ?? null;
}

export async function deleteStudentByIdForTeacher(studentId, teacherId, db = pool) {
  const result = await db.query(
    `
      DELETE FROM users
      WHERE id = $1 AND role = 'student' AND teacher_id = $2
      RETURNING id
    `,
    [studentId, teacherId],
  );

  return result.rowCount > 0;
}
