import { Router } from 'express';

import { findGroupById } from '../groups/groups.repository.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { ensureContestProblemAccess } from '../contests/contest-access.js';
import {
  findProblemByIdForUser,
  findProblemById,
  findProblemByIdWithTests,
  insertProblem,
  insertProblemTests,
  listVisibleProblemsForUser,
  serializeProblemDetail,
} from './problems.repository.js';
import { pool } from '../../db/pool.js';
import { listSubmissionsForProblem } from '../submissions/submissions.repository.js';

const problemsRouter = Router();

const ALLOWED_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

function getRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${fieldName} is required`);
  }

  return value.trim();
}

function getOptionalString(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalizedValue = value.trim();
  return normalizedValue === '' ? null : normalizedValue;
}

function parsePositiveInteger(value, fieldName) {
  const parsedValue = Number.parseInt(value, 10);

  if (!Number.isSafeInteger(parsedValue) || parsedValue <= 0) {
    throw new ApiError(400, `${fieldName} must be a positive integer`);
  }

  return parsedValue;
}

function parseOptionalPositiveInteger(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  return parsePositiveInteger(value, fieldName);
}

function parseDifficulty(value) {
  const normalizedValue = getRequiredString(value, 'Difficulty');

  if (!ALLOWED_DIFFICULTIES.has(normalizedValue)) {
    throw new ApiError(400, 'Difficulty must be one of: easy, medium, hard');
  }

  return normalizedValue;
}

function parseTests(value) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiError(400, 'At least one test is required');
  }

  const tests = value.map((test, index) => {
    if (!test || typeof test !== 'object') {
      throw new ApiError(400, `Test #${index + 1} must be an object`);
    }

    const input = getRequiredString(test.input, `Test #${index + 1} input`);
    const output = getRequiredString(test.output, `Test #${index + 1} output`);

    return {
      input,
      output,
      isSample: Boolean(test.isSample),
      ordinal: index,
    };
  });

  if (!tests.some((test) => test.isSample)) {
    throw new ApiError(400, 'At least one sample test is required');
  }

  return tests;
}

function buildProblemResponse(problem, contest) {
  if (!contest) {
    return problem;
  }

  return {
    ...problem,
    accessContext: {
      contestId: contest.id,
      contestTitle: contest.title,
      contestStatus: contest.status,
      startsAt: contest.startsAt,
      endsAt: contest.endsAt,
      canSubmit: contest.canSubmit,
      canOpenProblems: contest.canOpenProblems,
    },
  };
}

problemsRouter.use(requireAuth);

problemsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const problems = await listVisibleProblemsForUser(req.user);
    res.status(200).json(problems);
  }),
);

problemsRouter.post(
  '/',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const title = getRequiredString(req.body?.title, 'Title');
    const statement = getRequiredString(req.body?.statement, 'Statement');
    const timeLimitMs = parsePositiveInteger(req.body?.timeLimit, 'Time limit');
    const memoryLimitMb = parsePositiveInteger(req.body?.memoryLimit, 'Memory limit');
    const difficulty = parseDifficulty(req.body?.difficulty);
    const topic = getOptionalString(req.body?.topic);
    const groupId = parseOptionalPositiveInteger(req.body?.groupId, 'Group id');
    const tests = parseTests(req.body?.tests);

    if (groupId !== null) {
      const group = await findGroupById(groupId);

      if (!group) {
        throw new ApiError(404, 'Group not found');
      }

      if (req.user.role !== 'admin' && group.teacherId !== req.user.id) {
        throw new ApiError(403, 'You do not have permission to use this group');
      }
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');
      const problemRow = await insertProblem(
        {
          title,
          statement,
          timeLimitMs,
          memoryLimitMb,
          difficulty,
          topic,
          groupId,
          authorId: req.user.id,
        },
        client,
      );
      const insertedTests = await insertProblemTests(problemRow.id, tests, client);

      await client.query('COMMIT');
      res.status(201).json(serializeProblemDetail(problemRow, insertedTests));
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

problemsRouter.get(
  '/:id/submissions',
  asyncHandler(async (req, res) => {
    const problemId = parsePositiveInteger(req.params.id, 'Problem id');
    const contestId = parseOptionalPositiveInteger(req.query?.contestId, 'Contest id');
    const problem = await findProblemById(problemId);

    if (!problem) {
      throw new ApiError(404, 'Problem not found');
    }

    if (contestId !== null) {
      await ensureContestProblemAccess({
        contestId,
        problemId,
        user: req.user,
        requireStarted: req.user.role === 'student',
      });
    } else {
      if (req.user.role === 'student') {
        throw new ApiError(403, 'Students can only open problems from an assigned contest');
      }

      const visibleProblem = await findProblemByIdForUser(problemId, req.user);

      if (!visibleProblem) {
        throw new ApiError(403, 'You do not have permission to access this problem');
      }
    }

    const submissions = await listSubmissionsForProblem(problemId, req.user, { contestId });
    res.status(200).json(submissions);
  }),
);

problemsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const problemId = parsePositiveInteger(req.params.id, 'Problem id');
    const contestId = parseOptionalPositiveInteger(req.query?.contestId, 'Contest id');
    const problem = await findProblemById(problemId);

    if (!problem) {
      throw new ApiError(404, 'Problem not found');
    }

    let contest = null;
    let visibleProblem = null;

    if (contestId !== null) {
      contest = await ensureContestProblemAccess({
        contestId,
        problemId,
        user: req.user,
        requireStarted: req.user.role === 'student',
      });
      visibleProblem = await findProblemByIdWithTests(problemId);
    } else {
      if (req.user.role === 'student') {
        throw new ApiError(403, 'Students can only open problems from an assigned contest');
      }

      visibleProblem = await findProblemByIdForUser(problemId, req.user);
    }

    if (!visibleProblem) {
      throw new ApiError(403, 'You do not have permission to access this problem');
    }

    res.status(200).json(buildProblemResponse(visibleProblem, contest));
  }),
);

export { problemsRouter };
