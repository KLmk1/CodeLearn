import { pool } from '../../db/pool.js';

function toIsoString(value) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

function serializeGroupSummary(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    name: row.name,
    teacherId: Number(row.teacher_id),
    studentCount: Number(row.student_count ?? 0),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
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
  };
}

function serializeProblem(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    title: row.title,
    difficulty: row.difficulty,
  };
}

export async function listGroupsForUser(user, db = pool) {
  const isAdmin = user.role === 'admin';
  const values = isAdmin ? [] : [user.id];
  const whereClause = isAdmin ? '' : 'WHERE g.teacher_id = $1';
  const result = await db.query(
    `
      SELECT
        g.id,
        g.name,
        g.teacher_id,
        g.created_at,
        g.updated_at,
        COUNT(gs.student_id)::int AS student_count
      FROM groups g
      LEFT JOIN group_students gs ON gs.group_id = g.id
      ${whereClause}
      GROUP BY g.id, g.name, g.teacher_id, g.created_at, g.updated_at
      ORDER BY g.created_at DESC, g.id DESC
    `,
    values,
  );

  return result.rows.map(serializeGroupSummary);
}

export async function findGroupById(id, db = pool) {
  const result = await db.query(
    `
      SELECT
        g.id,
        g.name,
        g.teacher_id,
        g.created_at,
        g.updated_at,
        COUNT(gs.student_id)::int AS student_count
      FROM groups g
      LEFT JOIN group_students gs ON gs.group_id = g.id
      WHERE g.id = $1
      GROUP BY g.id, g.name, g.teacher_id, g.created_at, g.updated_at
      LIMIT 1
    `,
    [id],
  );

  return serializeGroupSummary(result.rows[0] ?? null);
}

export async function insertGroup({ name, teacherId }, db = pool) {
  const result = await db.query(
    `
      INSERT INTO groups (name, teacher_id)
      VALUES ($1, $2)
      RETURNING id, name, teacher_id, created_at, updated_at
    `,
    [name.trim(), teacherId],
  );

  return serializeGroupSummary({
    ...result.rows[0],
    student_count: 0,
  });
}

export async function listStudentsByGroupId(groupId, db = pool) {
  const result = await db.query(
    `
      SELECT u.id, u.email, u.name, u.first_name, u.last_name
      FROM group_students gs
      JOIN users u ON u.id = gs.student_id
      WHERE gs.group_id = $1
      ORDER BY LOWER(u.name) ASC, LOWER(u.email) ASC
    `,
    [groupId],
  );

  return result.rows.map(serializeStudent);
}

export async function listProblemsByGroupId(groupId, db = pool) {
  const result = await db.query(
    `
      SELECT id, title, difficulty
      FROM problems
      WHERE group_id = $1
      ORDER BY created_at ASC, id ASC
    `,
    [groupId],
  );

  return result.rows.map(serializeProblem);
}

export async function getSubmissionTotalsByStudentIds(studentIds, problemIds, db = pool) {
  if (!studentIds.length || !problemIds.length) {
    return new Map();
  }

  const result = await db.query(
    `
      SELECT
        user_id,
        COUNT(*)::int AS total_submissions,
        COUNT(DISTINCT problem_id)::int AS attempted,
        COUNT(DISTINCT CASE WHEN status = 'OK' THEN problem_id END)::int AS solved
      FROM submissions
      WHERE user_id = ANY($1::bigint[]) AND problem_id = ANY($2::bigint[])
      GROUP BY user_id
    `,
    [studentIds, problemIds],
  );

  return new Map(
    result.rows.map((row) => [
      Number(row.user_id),
      {
        totalSubmissions: Number(row.total_submissions ?? 0),
        attempted: Number(row.attempted ?? 0),
        solved: Number(row.solved ?? 0),
      },
    ]),
  );
}

export async function listProgressRows(studentIds, problemIds, db = pool) {
  if (!studentIds.length || !problemIds.length) {
    return [];
  }

  const result = await db.query(
    `
      SELECT
        id,
        user_id,
        problem_id,
        status,
        COALESCE(finished_at, created_at) AS submitted_at
      FROM submissions
      WHERE user_id = ANY($1::bigint[]) AND problem_id = ANY($2::bigint[])
      ORDER BY user_id ASC, problem_id ASC, submitted_at DESC, id DESC
    `,
    [studentIds, problemIds],
  );

  return result.rows.map((row) => ({
    id: Number(row.id),
    userId: Number(row.user_id),
    problemId: Number(row.problem_id),
    status: row.status,
  }));
}

export async function attachStudentToGroup(groupId, studentId, db = pool) {
  const result = await db.query(
    `
      INSERT INTO group_students (group_id, student_id)
      VALUES ($1, $2)
      ON CONFLICT DO NOTHING
      RETURNING group_id, student_id
    `,
    [groupId, studentId],
  );

  return result.rowCount > 0;
}

export async function detachStudentFromGroup(groupId, studentId, db = pool) {
  const result = await db.query(
    `
      DELETE FROM group_students
      WHERE group_id = $1 AND student_id = $2
    `,
    [groupId, studentId],
  );

  return result.rowCount > 0;
}

export async function deleteGroupById(id, db = pool) {
  const result = await db.query(
    `
      DELETE FROM groups
      WHERE id = $1
      RETURNING id
    `,
    [id],
  );

  return result.rowCount > 0;
}
