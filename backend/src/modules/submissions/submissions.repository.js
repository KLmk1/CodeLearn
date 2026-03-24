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

function serializeSubmission(row) {
  if (!row) {
    return null;
  }

  const payload = {
    id: Number(row.id),
    problemId: Number(row.problem_id),
    contestId: toNullableNumber(row.contest_id),
    userId: Number(row.user_id),
    language: row.language,
    code: row.code,
    status: row.status,
    errorMessage: row.error_message ?? null,
    executionTimeMs: toNullableNumber(row.execution_time_ms),
    memoryUsedKb: toNullableNumber(row.memory_used_kb),
    startedAt: toIsoString(row.started_at),
    finishedAt: toIsoString(row.finished_at),
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };

  if (row.user_name) {
    payload.userName = row.user_name;
  }

  return payload;
}

function serializeJudgeJob(row) {
  if (!row) {
    return null;
  }

  return {
    id: Number(row.id),
    submissionId: Number(row.submission_id),
    status: row.status,
    attempts: Number(row.attempts),
    lockedBy: row.locked_by ?? null,
    lockedAt: toIsoString(row.locked_at),
    availableAt: toIsoString(row.available_at),
    lastError: row.last_error ?? null,
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

const SUBMISSION_COLUMNS = `
  s.id,
  s.problem_id,
  s.contest_id,
  s.user_id,
  s.language,
  s.code,
  s.status,
  s.error_message,
  s.execution_time_ms,
  s.memory_used_kb,
  s.started_at,
  s.finished_at,
  s.created_at,
  s.updated_at
`;

async function withTransaction(callback, db = pool) {
  const client = db === pool ? await pool.connect() : db;
  const managesTransaction = db === pool;

  try {
    if (managesTransaction) {
      await client.query('BEGIN');
    }

    const result = await callback(client);

    if (managesTransaction) {
      await client.query('COMMIT');
    }

    return result;
  } catch (error) {
    if (managesTransaction) {
      await client.query('ROLLBACK');
    }

    throw error;
  } finally {
    if (managesTransaction) {
      client.release();
    }
  }
}

export async function createSubmissionWithJob(
  { problemId, contestId = null, userId, language, code },
  db = pool,
) {
  return withTransaction(async (client) => {
    const submissionResult = await client.query(
      `
        INSERT INTO submissions (problem_id, contest_id, user_id, language, code)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING ${SUBMISSION_COLUMNS.replaceAll('s.', '')}
      `,
      [problemId, contestId, userId, language, code],
    );
    const submissionRow = submissionResult.rows[0];

    await client.query(
      `
        INSERT INTO judge_jobs (submission_id)
        VALUES ($1)
      `,
      [submissionRow.id],
    );

    return serializeSubmission(submissionRow);
  }, db);
}

export async function findSubmissionByIdForUser(submissionId, user, db = pool) {
  const result = await db.query(
    `
      SELECT
        ${SUBMISSION_COLUMNS},
        u.name AS user_name
      FROM submissions s
      JOIN users u ON u.id = s.user_id
      JOIN problems p ON p.id = s.problem_id
      WHERE s.id = $1
        AND (
          $2 = 'admin'
          OR ($2 = 'student' AND s.user_id = $3)
          OR (
            $2 = 'teacher'
            AND (
              p.author_id = $3
              OR EXISTS (
                SELECT 1
                FROM contests c
                WHERE c.id = s.contest_id AND c.teacher_id = $3
              )
            )
          )
        )
      LIMIT 1
    `,
    [submissionId, user.role, user.id],
  );

  return serializeSubmission(result.rows[0] ?? null);
}

export async function listScopedSubmissionsForUser(user, db = pool) {
  const result = await db.query(
    `
      SELECT
        ${SUBMISSION_COLUMNS},
        u.name AS user_name
      FROM submissions s
      JOIN users u ON u.id = s.user_id
      JOIN problems p ON p.id = s.problem_id
      WHERE
        $1 = 'admin'
        OR ($1 = 'student' AND s.user_id = $2)
        OR (
          $1 = 'teacher'
          AND (
            p.author_id = $2
            OR EXISTS (
              SELECT 1
              FROM contests c
              WHERE c.id = s.contest_id AND c.teacher_id = $2
            )
          )
        )
      ORDER BY s.created_at DESC, s.id DESC
    `,
    [user.role, user.id],
  );

  return result.rows.map(serializeSubmission);
}

export async function listAllSubmissions(db = pool) {
  const result = await db.query(
    `
      SELECT
        ${SUBMISSION_COLUMNS},
        u.name AS user_name
      FROM submissions s
      JOIN users u ON u.id = s.user_id
      ORDER BY s.created_at DESC, s.id DESC
    `,
  );

  return result.rows.map(serializeSubmission);
}

export async function listSubmissionsForProblem(
  problemId,
  user,
  { contestId = null } = {},
  db = pool,
) {
  const values = [problemId];
  const whereConditions = ['s.problem_id = $1'];

  if (contestId !== null) {
    values.push(contestId);
    whereConditions.push(`s.contest_id = $${values.length}`);
  }

  if (user.role === 'student') {
    values.push(user.id);
    whereConditions.push(`s.user_id = $${values.length}`);
  } else if (user.role === 'teacher') {
    values.push(user.id);
    whereConditions.push(`
      (
        p.author_id = $${values.length}
        OR EXISTS (
          SELECT 1
          FROM contests c
          WHERE c.id = s.contest_id AND c.teacher_id = $${values.length}
        )
      )
    `);
  }

  const result = await db.query(
    `
      SELECT
        ${SUBMISSION_COLUMNS},
        u.name AS user_name
      FROM submissions s
      JOIN users u ON u.id = s.user_id
      JOIN problems p ON p.id = s.problem_id
      WHERE ${whereConditions.join(' AND ')}
      ORDER BY s.created_at DESC, s.id DESC
    `,
    values,
  );

  return result.rows.map(serializeSubmission);
}

export async function getSubmissionForJudge(submissionId, db = pool) {
  const result = await db.query(
    `
      SELECT
        s.id,
        s.problem_id,
        s.contest_id,
        s.user_id,
        s.language,
        s.code,
        s.status,
        s.error_message,
        s.execution_time_ms,
        s.memory_used_kb,
        s.started_at,
        s.finished_at,
        s.created_at,
        s.updated_at,
        p.time_limit_ms,
        p.memory_limit_mb
      FROM submissions s
      JOIN problems p ON p.id = s.problem_id
      WHERE s.id = $1
      LIMIT 1
    `,
    [submissionId],
  );

  const row = result.rows[0] ?? null;

  if (!row) {
    return null;
  }

  return {
    ...serializeSubmission(row),
    timeLimitMs: Number(row.time_limit_ms),
    memoryLimitMb: Number(row.memory_limit_mb),
  };
}

export async function markSubmissionStarted(submissionId, db = pool) {
  await db.query(
    `
      UPDATE submissions
      SET started_at = COALESCE(started_at, NOW()), updated_at = NOW()
      WHERE id = $1
    `,
    [submissionId],
  );
}

export async function completeSubmission(
  submissionId,
  { status, errorMessage = null, executionTimeMs = null, memoryUsedKb = null },
  db = pool,
) {
  const result = await db.query(
    `
      UPDATE submissions
      SET
        status = $2,
        error_message = $3,
        execution_time_ms = $4,
        memory_used_kb = $5,
        finished_at = NOW(),
        updated_at = NOW()
      WHERE id = $1
      RETURNING ${SUBMISSION_COLUMNS.replaceAll('s.', '')}
    `,
    [
      submissionId,
      status,
      errorMessage,
      executionTimeMs,
      memoryUsedKb,
    ],
  );

  return serializeSubmission(result.rows[0] ?? null);
}

export async function finishSubmissionAndJudgeJob(jobId, submissionId, result, db = pool) {
  return withTransaction(async (client) => {
    const submission = await completeSubmission(submissionId, result, client);
    await markJudgeJobDone(jobId, client);
    return submission;
  }, db);
}

export async function claimNextJudgeJob(workerId, lockTimeoutMs, db = pool) {
  const result = await db.query(
    `
      WITH candidate AS (
        SELECT j.id
        FROM judge_jobs j
        WHERE (
          (j.status = 'queued' AND j.available_at <= NOW())
          OR (
            j.status = 'failed'
            AND j.available_at <= NOW()
          )
          OR (
            j.status = 'running'
            AND j.locked_at IS NOT NULL
            AND j.locked_at <= NOW() - ($2 * INTERVAL '1 millisecond')
          )
        )
        ORDER BY j.available_at ASC, j.created_at ASC, j.id ASC
        LIMIT 1
        FOR UPDATE SKIP LOCKED
      )
      UPDATE judge_jobs j
      SET
        status = 'running',
        attempts = j.attempts + 1,
        locked_by = $1,
        locked_at = NOW(),
        updated_at = NOW(),
        last_error = NULL
      FROM candidate
      WHERE j.id = candidate.id
      RETURNING
        j.id,
        j.submission_id,
        j.status,
        j.attempts,
        j.locked_by,
        j.locked_at,
        j.available_at,
        j.last_error,
        j.created_at,
        j.updated_at
    `,
    [workerId, lockTimeoutMs],
  );

  return serializeJudgeJob(result.rows[0] ?? null);
}

export async function markJudgeJobDone(jobId, db = pool) {
  await db.query(
    `
      UPDATE judge_jobs
      SET
        status = 'done',
        locked_by = NULL,
        locked_at = NULL,
        last_error = NULL,
        updated_at = NOW()
      WHERE id = $1
    `,
    [jobId],
  );
}

export async function markJudgeJobFailed(jobId, errorMessage, retryDelayMs, db = pool) {
  await db.query(
    `
      UPDATE judge_jobs
      SET
        status = 'failed',
        locked_by = NULL,
        locked_at = NULL,
        last_error = $2,
        available_at = NOW() + ($3 * INTERVAL '1 millisecond'),
        updated_at = NOW()
      WHERE id = $1
    `,
    [jobId, errorMessage, retryDelayMs],
  );
}

export { serializeJudgeJob, serializeSubmission };
