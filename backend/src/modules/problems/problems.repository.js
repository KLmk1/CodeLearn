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

function serializeProblemSummary(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    title: row.title,
    timeLimit: Number(row.time_limit_ms),
    memoryLimit: Number(row.memory_limit_mb),
    difficulty: row.difficulty,
    topic: row.topic ?? null,
    groupId: toNullableNumber(row.group_id),
    authorId: Number(row.author_id),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function serializeProblemDetail(row, tests = []) {
  if (!row) {
    return null;
  }

  return {
    ...serializeProblemSummary(row),
    statement: row.statement,
    tests,
  };
}

function serializeTest(row) {
  if (!row) {
    return null;
  }

  return {
    input: row.input,
    output: row.output,
    isSample: Boolean(row.is_sample),
  };
}

function buildProblemVisibilityClause(user, userParamIndex) {
  switch (user.role) {
    case 'admin':
      return {
        clause: 'TRUE',
        values: [],
      };
    case 'teacher':
      return {
        clause: `
          (
            p.group_id IS NULL
            OR EXISTS (
              SELECT 1
              FROM groups g
              WHERE g.id = p.group_id AND g.teacher_id = $${userParamIndex}
            )
          )
        `,
        values: [user.id],
      };
    case 'student':
      return {
        clause: 'FALSE',
        values: [],
      };
    default:
      return {
        clause: 'FALSE',
        values: [],
      };
  }
}

const PROBLEM_COLUMNS = `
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
`;

export async function listVisibleProblemsForUser(user, db = pool) {
  const { clause, values } = buildProblemVisibilityClause(user, 1);
  const result = await db.query(
    `
      SELECT ${PROBLEM_COLUMNS}
      FROM problems p
      WHERE ${clause}
      ORDER BY p.created_at DESC, p.id DESC
    `,
    values,
  );

  return result.rows.map(serializeProblemSummary);
}

export async function listVisibleProblemsByIdsForUser(problemIds, user, db = pool) {
  if (!problemIds.length) {
    return [];
  }

  const { clause, values } = buildProblemVisibilityClause(user, 2);
  const result = await db.query(
    `
      SELECT ${PROBLEM_COLUMNS}
      FROM problems p
      WHERE p.id = ANY($1::bigint[]) AND ${clause}
      ORDER BY p.created_at DESC, p.id DESC
    `,
    [problemIds, ...values],
  );

  return result.rows.map(serializeProblemSummary);
}

export async function findProblemById(problemId, db = pool) {
  const result = await db.query(
    `
      SELECT ${PROBLEM_COLUMNS}
      FROM problems p
      WHERE p.id = $1
      LIMIT 1
    `,
    [problemId],
  );

  return serializeProblemSummary(result.rows[0] ?? null);
}

export async function findProblemByIdForUser(
  problemId,
  user,
  { includeHiddenTests = false } = {},
  db = pool,
) {
  const { clause, values } = buildProblemVisibilityClause(user, 2);
  const result = await db.query(
    `
      SELECT ${PROBLEM_COLUMNS}
      FROM problems p
      WHERE p.id = $1 AND ${clause}
      LIMIT 1
    `,
    [problemId, ...values],
  );
  const row = result.rows[0] ?? null;

  if (!row) {
    return null;
  }

  const tests = await listTestsByProblemId(problemId, { includeHiddenTests }, db);
  return serializeProblemDetail(row, tests);
}

export async function findProblemByIdWithTests(
  problemId,
  { includeHiddenTests = false } = {},
  db = pool,
) {
  const result = await db.query(
    `
      SELECT ${PROBLEM_COLUMNS}
      FROM problems p
      WHERE p.id = $1
      LIMIT 1
    `,
    [problemId],
  );
  const row = result.rows[0] ?? null;

  if (!row) {
    return null;
  }

  const tests = await listTestsByProblemId(problemId, { includeHiddenTests }, db);
  return serializeProblemDetail(row, tests);
}

export async function listTestsByProblemId(problemId, { includeHiddenTests = false } = {}, db = pool) {
  const values = [problemId];
  const visibilityClause = includeHiddenTests ? '' : 'AND is_sample = TRUE';
  const result = await db.query(
    `
      SELECT input, output, is_sample, ordinal, id
      FROM tests
      WHERE problem_id = $1 ${visibilityClause}
      ORDER BY ordinal ASC, id ASC
    `,
    values,
  );

  return result.rows.map(serializeTest);
}

export async function insertProblem(
  {
    title,
    statement,
    timeLimitMs,
    memoryLimitMb,
    difficulty,
    topic,
    groupId,
    authorId,
  },
  db = pool,
) {
  const result = await db.query(
    `
      INSERT INTO problems (
        title,
        statement,
        time_limit_ms,
        memory_limit_mb,
        difficulty,
        topic,
        group_id,
        author_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING ${PROBLEM_COLUMNS.replaceAll('p.', '')}
    `,
    [
      title.trim(),
      statement.trim(),
      timeLimitMs,
      memoryLimitMb,
      difficulty,
      topic,
      groupId,
      authorId,
    ],
  );

  return result.rows[0] ?? null;
}

export async function insertProblemTests(problemId, tests, db = pool) {
  const insertedTests = [];

  for (const [index, test] of tests.entries()) {
    const result = await db.query(
      `
        INSERT INTO tests (problem_id, input, output, is_sample, ordinal)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING input, output, is_sample
      `,
      [
        problemId,
        test.input,
        test.output,
        test.isSample,
        Number.isInteger(test.ordinal) ? test.ordinal : index,
      ],
    );

    insertedTests.push(serializeTest(result.rows[0]));
  }

  return insertedTests;
}

export { serializeProblemDetail, serializeProblemSummary, serializeTest };
