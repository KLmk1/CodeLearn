import { pool } from '../../db/pool.js';
import { serializeProblemSummary } from '../problems/problems.repository.js';

function toIsoString(value) {
  if (!value) {
    return null;
  }

  return value instanceof Date ? value.toISOString() : value;
}

function toProblemIds(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((problemId) => Number(problemId));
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
  };
}

function serializeContestSummary(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    title: row.title,
    teacherId: Number(row.teacher_id),
    groupId: toNullableNumber(row.group_id),
    groupName: row.group_name ?? null,
    startsAt: toIsoString(row.starts_at),
    endsAt: toIsoString(row.ends_at),
    problemIds: toProblemIds(row.problem_ids),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function buildContestAccessClause(user, userParamIndex) {
  switch (user.role) {
    case 'admin':
      return {
        clause: 'TRUE',
        values: [],
      };
    case 'teacher':
      return {
        clause: `c.teacher_id = $${userParamIndex}`,
        values: [user.id],
      };
    case 'student':
      return {
        clause: `
          (
            EXISTS (
              SELECT 1
              FROM group_students gs
              WHERE gs.group_id = c.group_id AND gs.student_id = $${userParamIndex}
            )
            OR EXISTS (
              SELECT 1
              FROM contest_students cs
              WHERE cs.contest_id = c.id AND cs.student_id = $${userParamIndex}
            )
          )
        `,
        values: [user.id],
      };
    default:
      return {
        clause: 'FALSE',
        values: [],
      };
  }
}

const CONTEST_COLUMNS = `
  c.id,
  c.title,
  c.teacher_id,
  c.group_id,
  g.name AS group_name,
  c.starts_at,
  c.ends_at,
  c.created_at,
  c.updated_at,
  COALESCE(
    ARRAY_AGG(cp.problem_id ORDER BY cp.ordinal ASC, cp.problem_id ASC)
      FILTER (WHERE cp.problem_id IS NOT NULL),
    '{}'::bigint[]
  ) AS problem_ids
`;

export async function listContestsForUser(user, db = pool) {
  const { clause, values } = buildContestAccessClause(user, 1);
  const result = await db.query(
    `
      SELECT ${CONTEST_COLUMNS}
      FROM contests c
      LEFT JOIN groups g ON g.id = c.group_id
      LEFT JOIN contest_problems cp ON cp.contest_id = c.id
      WHERE ${clause}
      GROUP BY c.id, c.title, c.teacher_id, c.group_id, g.name, c.starts_at, c.ends_at, c.created_at, c.updated_at
      ORDER BY c.created_at DESC, c.id DESC
    `,
    values,
  );

  return result.rows.map(serializeContestSummary);
}

export async function listContestsByGroupId(groupId, db = pool) {
  const result = await db.query(
    `
      SELECT ${CONTEST_COLUMNS}
      FROM contests c
      LEFT JOIN groups g ON g.id = c.group_id
      LEFT JOIN contest_problems cp ON cp.contest_id = c.id
      WHERE c.group_id = $1
      GROUP BY c.id, c.title, c.teacher_id, c.group_id, g.name, c.starts_at, c.ends_at, c.created_at, c.updated_at
      ORDER BY COALESCE(c.starts_at, c.created_at) DESC, c.id DESC
    `,
    [groupId],
  );

  return result.rows.map(serializeContestSummary);
}

export async function findContestById(contestId, db = pool) {
  const result = await db.query(
    `
      SELECT ${CONTEST_COLUMNS}
      FROM contests c
      LEFT JOIN groups g ON g.id = c.group_id
      LEFT JOIN contest_problems cp ON cp.contest_id = c.id
      WHERE c.id = $1
      GROUP BY c.id, c.title, c.teacher_id, c.group_id, g.name, c.starts_at, c.ends_at, c.created_at, c.updated_at
      LIMIT 1
    `,
    [contestId],
  );

  return serializeContestSummary(result.rows[0] ?? null);
}

export async function findContestByIdForUser(contestId, user, db = pool) {
  const { clause, values } = buildContestAccessClause(user, 2);
  const result = await db.query(
    `
      SELECT ${CONTEST_COLUMNS}
      FROM contests c
      LEFT JOIN groups g ON g.id = c.group_id
      LEFT JOIN contest_problems cp ON cp.contest_id = c.id
      WHERE c.id = $1 AND ${clause}
      GROUP BY c.id, c.title, c.teacher_id, c.group_id, g.name, c.starts_at, c.ends_at, c.created_at, c.updated_at
      LIMIT 1
    `,
    [contestId, ...values],
  );

  return serializeContestSummary(result.rows[0] ?? null);
}

export async function listContestProblems(contestId, db = pool) {
  const result = await db.query(
    `
      SELECT
        p.id,
        p.title,
        p.statement,
        p.time_limit_ms,
        p.memory_limit_mb,
        p.difficulty,
        p.topic,
        p.group_id,
        p.author_id,
        p.created_at,
        p.updated_at
      FROM contest_problems cp
      JOIN problems p ON p.id = cp.problem_id
      WHERE cp.contest_id = $1
      ORDER BY cp.ordinal ASC, p.id ASC
    `,
    [contestId],
  );

  return result.rows.map(serializeProblemSummary);
}

export async function contestIncludesProblem(contestId, problemId, db = pool) {
  const result = await db.query(
    `
      SELECT 1
      FROM contest_problems
      WHERE contest_id = $1 AND problem_id = $2
      LIMIT 1
    `,
    [contestId, problemId],
  );

  return result.rowCount > 0;
}

export async function insertContestStudents(contestId, studentIds, db = pool) {
  if (!studentIds.length) {
    return;
  }

  for (const studentId of studentIds) {
    await db.query(
      `
        INSERT INTO contest_students (contest_id, student_id)
        VALUES ($1, $2)
        ON CONFLICT (contest_id, student_id) DO NOTHING
      `,
      [contestId, studentId],
    );
  }
}

export async function assignGroupContestsToStudent(groupId, studentId, db = pool) {
  await db.query(
    `
      INSERT INTO contest_students (contest_id, student_id)
      SELECT c.id, $2
      FROM contests c
      WHERE c.group_id = $1
      ON CONFLICT (contest_id, student_id) DO NOTHING
    `,
    [groupId, studentId],
  );
}

export async function removeGroupContestsFromStudent(groupId, studentId, db = pool) {
  await db.query(
    `
      DELETE FROM contest_students cs
      USING contests c
      WHERE c.id = cs.contest_id
        AND c.group_id = $1
        AND cs.student_id = $2
    `,
    [groupId, studentId],
  );
}

export async function listContestStudents(contestId, db = pool) {
  const result = await db.query(
    `
      SELECT participants.id, participants.email, participants.name, participants.first_name, participants.last_name
      FROM (
        SELECT u.id, u.email, u.name, u.first_name, u.last_name
        FROM contest_students cs
        JOIN users u ON u.id = cs.student_id
        WHERE cs.contest_id = $1

        UNION

        SELECT u.id, u.email, u.name, u.first_name, u.last_name
        FROM contests c
        JOIN group_students gs ON gs.group_id = c.group_id
        JOIN users u ON u.id = gs.student_id
        WHERE c.id = $1 AND u.role = 'student'
      ) participants
      ORDER BY LOWER(participants.name) ASC, LOWER(participants.email) ASC
    `,
    [contestId],
  );

  return result.rows.map(serializeStudent);
}

export async function insertContestOwnedProblems(contestId, problemIds, db = pool) {
  if (!problemIds.length) {
    return;
  }

  for (const problemId of problemIds) {
    await db.query(
      `
        INSERT INTO contest_owned_problems (contest_id, problem_id)
        VALUES ($1, $2)
        ON CONFLICT (contest_id, problem_id) DO NOTHING
      `,
      [contestId, problemId],
    );
  }
}

export async function listContestOwnedProblemIds(contestId, db = pool) {
  const result = await db.query(
    `
      SELECT problem_id
      FROM contest_owned_problems
      WHERE contest_id = $1
      ORDER BY problem_id ASC
    `,
    [contestId],
  );

  return result.rows.map((row) => Number(row.problem_id));
}

export async function insertContest(
  {
    title,
    teacherId,
    groupId = null,
    startsAt = null,
    endsAt = null,
  },
  db = pool,
) {
  const result = await db.query(
    `
      INSERT INTO contests (title, teacher_id, group_id, starts_at, ends_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, title, teacher_id, group_id, starts_at, ends_at, created_at, updated_at
    `,
    [title.trim(), teacherId, groupId, startsAt, endsAt],
  );

  return serializeContestSummary({
    ...result.rows[0],
    group_name: null,
    problem_ids: [],
  });
}

export async function updateContestWindow(
  contestId,
  {
    startsAt = null,
    endsAt = null,
  },
  db = pool,
) {
  const result = await db.query(
    `
      UPDATE contests
      SET starts_at = $2,
          ends_at = $3,
          updated_at = NOW()
      WHERE id = $1
      RETURNING id, title, teacher_id, group_id, starts_at, ends_at, created_at, updated_at
    `,
    [contestId, startsAt, endsAt],
  );

  return serializeContestSummary({
    ...result.rows[0],
    group_name: null,
    problem_ids: [],
  });
}

export async function deleteContestById(contestId, db = pool) {
  const ownedProblemIdsResult = await db.query(
    `
      SELECT cop.problem_id
      FROM contest_owned_problems cop
      WHERE cop.contest_id = $1
        AND NOT EXISTS (
          SELECT 1
          FROM contest_problems cp
          WHERE cp.problem_id = cop.problem_id
            AND cp.contest_id <> $1
        )
      ORDER BY cop.problem_id ASC
    `,
    [contestId],
  );
  const ownedProblemIds = ownedProblemIdsResult.rows.map((row) => Number(row.problem_id));

  if (ownedProblemIds.length) {
    await db.query(
      `
        DELETE FROM problems
        WHERE id = ANY($1::bigint[])
      `,
      [ownedProblemIds],
    );
  }

  const result = await db.query(
    `
      DELETE FROM contests
      WHERE id = $1
    `,
    [contestId],
  );

  return result.rowCount > 0;
}

export async function insertContestProblems(contestId, problemIds, db = pool) {
  for (const [index, problemId] of problemIds.entries()) {
    await db.query(
      `
        INSERT INTO contest_problems (contest_id, problem_id, ordinal)
        VALUES ($1, $2, $3)
        ON CONFLICT (contest_id, problem_id)
        DO UPDATE SET ordinal = EXCLUDED.ordinal
      `,
      [contestId, problemId, index],
    );
  }
}

export async function buildContestScoreboard(contest, db = pool) {
  const students = await listContestStudents(contest.id, db);
  const problemIds = contest.problemIds ?? [];

  if (!students.length) {
    return [];
  }

  const scoreboard = new Map(
    students.map((student) => [
      student.id,
      {
        id: student.id,
        name: student.name,
        login: student.login,
        email: student.email,
        totalSolved: 0,
        attemptedProblems: 0,
        totalAttempts: 0,
        unsolvedProblems: problemIds.length,
        progressPercent: 0,
        lastSubmittedAt: null,
        problems: Object.fromEntries(
          problemIds.map((problemId) => [
            problemId,
            {
              status: 'none',
              attempts: 0,
              lastSubmittedAt: null,
            },
          ]),
        ),
      },
    ]),
  );

  const studentIds = students.map((student) => student.id);
  const progressRows = await listContestProgressRows(contest.id, studentIds, problemIds, db);

  for (const row of progressRows) {
    const student = scoreboard.get(row.userId);

    if (!student || !student.problems[row.problemId]) {
      continue;
    }

    const currentStatus = student.problems[row.problemId];
    currentStatus.attempts += 1;
    currentStatus.lastSubmittedAt = currentStatus.lastSubmittedAt ?? row.submittedAt;
    student.totalAttempts += 1;
    student.lastSubmittedAt = student.lastSubmittedAt ?? row.submittedAt;

    if (currentStatus.status === 'none') {
      currentStatus.status = row.status;
    }

    if (row.status === 'OK') {
      currentStatus.status = 'OK';
    }
  }

  const normalizedScoreboard = Array.from(scoreboard.values()).map((student) => ({
    ...student,
    totalSolved: Object.values(student.problems).filter((problem) => problem.status === 'OK').length,
    attemptedProblems: Object.values(student.problems).filter((problem) => problem.attempts > 0).length,
  })).map((student) => {
    const totalProblems = problemIds.length;
    const unsolvedProblems = Math.max(totalProblems - student.totalSolved, 0);

    return {
      ...student,
      unsolvedProblems,
      progressPercent: totalProblems ? Math.round((student.totalSolved / totalProblems) * 100) : 0,
    };
  });

  normalizedScoreboard.sort(
    (left, right) =>
      right.totalSolved - left.totalSolved || left.name.localeCompare(right.name, 'ru'),
  );

  return normalizedScoreboard;
}

async function listContestProgressRows(contestId, studentIds, problemIds, db = pool) {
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
      WHERE contest_id = $1
        AND user_id = ANY($2::bigint[])
        AND problem_id = ANY($3::bigint[])
      ORDER BY user_id ASC, problem_id ASC, submitted_at DESC, id DESC
    `,
    [contestId, studentIds, problemIds],
  );

  return result.rows.map((row) => ({
    id: Number(row.id),
    userId: Number(row.user_id),
    problemId: Number(row.problem_id),
    status: row.status,
    submittedAt: toIsoString(row.submitted_at),
  }));
}

export async function getContestDetailForUser(contestId, user, db = pool) {
  const contest = await findContestByIdForUser(contestId, user, db);

  if (!contest) {
    return null;
  }

  const problems = await listContestProblems(contestId, db);
  return {
    ...contest,
    problems,
  };
}
