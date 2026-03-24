import { Router } from 'express';

import { pool } from '../../db/pool.js';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { logAuditEvent } from '../../utils/audit-log.js';
import { findGroupById, listStudentsByGroupId } from '../groups/groups.repository.js';
import { addContestAccessState, ensureContestAccess } from './contest-access.js';
import {
  buildContestScoreboard,
  deleteContestById,
  insertContest,
  insertContestOwnedProblems,
  insertContestProblems,
  insertContestStudents,
  listContestOwnedProblemIds,
  listContestProblems,
  listContestsForUser,
  updateContestWindow,
} from './contests.repository.js';
import {
  findProblemByIdForUser,
  insertProblem,
  insertProblemTests,
  listVisibleProblemsByIdsForUser,
} from '../problems/problems.repository.js';

const contestsRouter = Router();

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

function parseOptionalDate(value, fieldName) {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const parsedDate = new Date(value);

  if (Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, `${fieldName} must be a valid date`);
  }

  return parsedDate.toISOString();
}

function hasProvidedValue(value) {
  return value !== null && value !== undefined && value !== '';
}

function parseDifficulty(value) {
  const normalizedValue = getRequiredString(value, 'Difficulty');

  if (!ALLOWED_DIFFICULTIES.has(normalizedValue)) {
    throw new ApiError(400, 'Difficulty must be one of: easy, medium, hard');
  }

  return normalizedValue;
}

function parseTests(value, fieldNamePrefix = 'Test') {
  if (!Array.isArray(value) || value.length === 0) {
    throw new ApiError(400, 'At least one test is required');
  }

  const tests = value.map((test, index) => {
    if (!test || typeof test !== 'object') {
      throw new ApiError(400, `${fieldNamePrefix} #${index + 1} must be an object`);
    }

    const input = getRequiredString(test.input, `${fieldNamePrefix} #${index + 1} input`);
    const output = getRequiredString(test.output, `${fieldNamePrefix} #${index + 1} output`);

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

function parseProblemIds(value) {
  if (value === null || value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new ApiError(400, 'Problem ids must be an array');
  }

  return [...new Set(value.map((problemId) => parsePositiveInteger(problemId, 'Problem id')))];
}

function parseImportedProblems(value) {
  if (value === null || value === undefined) {
    return [];
  }

  if (!Array.isArray(value)) {
    throw new ApiError(400, 'Imported problems must be an array');
  }

  return value.map((problem, index) => {
    if (!problem || typeof problem !== 'object') {
      throw new ApiError(400, `Imported problem #${index + 1} must be an object`);
    }

    const title = getRequiredString(problem.title, `Imported problem #${index + 1} title`);
    const statement = getRequiredString(
      problem.statement,
      `Imported problem #${index + 1} statement`,
    );
    const timeLimitMs =
      problem.timeLimit === null || problem.timeLimit === undefined
        ? 1000
        : parsePositiveInteger(problem.timeLimit, `Imported problem #${index + 1} time limit`);
    const memoryLimitMb =
      problem.memoryLimit === null || problem.memoryLimit === undefined
        ? 256
        : parsePositiveInteger(problem.memoryLimit, `Imported problem #${index + 1} memory limit`);
    const difficulty =
      problem.difficulty === null || problem.difficulty === undefined || problem.difficulty === ''
        ? 'medium'
        : parseDifficulty(problem.difficulty);
    const topic = getOptionalString(problem.topic);
    const tests = parseTests(problem.tests, `Imported problem #${index + 1} test`);

    return {
      title,
      statement,
      timeLimitMs,
      memoryLimitMb,
      difficulty,
      topic,
      tests,
    };
  });
}

function getActorAuditDetails(user) {
  return {
    actorId: user.id,
    actorRole: user.role,
    actorLogin: user.login ?? user.email,
  };
}

function getContestAuditDetails(contest) {
  return {
    contestId: contest.id,
    contestTitle: contest.title,
    groupId: contest.groupId,
    startsAt: contest.startsAt,
    endsAt: contest.endsAt,
  };
}

contestsRouter.use(requireAuth);

contestsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const contests = await listContestsForUser(req.user);
    res.status(200).json(contests.map((contest) => addContestAccessState(contest, req.user)));
  }),
);

contestsRouter.post(
  '/',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const title = getRequiredString(req.body?.title, 'Title');
    const groupId = parseOptionalPositiveInteger(req.body?.groupId, 'Group id');
    const problemIds = parseProblemIds(req.body?.problemIds);
    const importedProblems = parseImportedProblems(req.body?.importedProblems);

    if (!problemIds.length && !importedProblems.length) {
      throw new ApiError(400, 'Contest must include at least one problem');
    }

    if (groupId !== null) {
      throw new ApiError(400, 'Use contest assignment to attach a contest to a group');
    }

    if (hasProvidedValue(req.body?.startsAt) || hasProvidedValue(req.body?.endsAt)) {
      throw new ApiError(400, 'Contest template cannot have a time window');
    }

    if (problemIds.length) {
      const visibleProblems = await listVisibleProblemsByIdsForUser(problemIds, req.user);

      if (visibleProblems.length !== problemIds.length) {
        throw new ApiError(403, 'Some selected problems are unavailable');
      }
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const insertedProblemIds = [];
      const students = groupId === null ? [] : await listStudentsByGroupId(groupId, client);

      for (const importedProblem of importedProblems) {
        const problemRow = await insertProblem(
          {
            title: importedProblem.title,
            statement: importedProblem.statement,
            timeLimitMs: importedProblem.timeLimitMs,
            memoryLimitMb: importedProblem.memoryLimitMb,
            difficulty: importedProblem.difficulty,
            topic: importedProblem.topic,
            groupId: null,
            authorId: req.user.id,
          },
          client,
        );

        await insertProblemTests(problemRow.id, importedProblem.tests, client);
        insertedProblemIds.push(problemRow.id);
      }

      const contest = await insertContest(
        {
          title,
          teacherId: req.user.id,
          groupId: null,
        },
        client,
      );

      const allProblemIds = [...problemIds, ...insertedProblemIds];
      await insertContestProblems(contest.id, allProblemIds, client);
      await insertContestOwnedProblems(contest.id, insertedProblemIds, client);
      if (students.length) {
        await insertContestStudents(contest.id, students.map((student) => student.id), client);
      }

      const contestWithAccess = await ensureContestAccess(contest.id, req.user, client);
      const problems = await listContestProblems(contest.id, client);

      await client.query('COMMIT');
      res.status(201).json({
        ...contestWithAccess,
        problems,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

contestsRouter.post(
  '/:id/clone',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const sourceContestId = parsePositiveInteger(req.params.id, 'Contest id');
    const groupId = parsePositiveInteger(req.body?.groupId, 'Group id');
    const startsAt = parseOptionalDate(req.body?.startsAt, 'Starts at');
    const endsAt = parseOptionalDate(req.body?.endsAt, 'Ends at');
    const requestedTitle =
      typeof req.body?.title === 'string' && req.body.title.trim()
        ? req.body.title.trim()
        : null;

    if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
      throw new ApiError(400, 'Ends at must be later than starts at');
    }

    const sourceContest = await ensureContestAccess(sourceContestId, req.user);
    const targetGroup = await findGroupById(groupId);

    if (!targetGroup) {
      throw new ApiError(404, 'Group not found');
    }

    if (req.user.role !== 'admin' && targetGroup.teacherId !== req.user.id) {
      throw new ApiError(403, 'You do not have permission to use this group');
    }

    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const targetProblemIds = [];
      const clonedProblemIds = [];
      const sourceOwnedProblemIds = new Set(await listContestOwnedProblemIds(sourceContestId, client));
      const students = await listStudentsByGroupId(groupId, client);

      for (const problemId of sourceContest.problemIds ?? []) {
        const sourceProblem = await findProblemByIdForUser(
          problemId,
          req.user,
          { includeHiddenTests: true },
          client,
        );

        if (!sourceProblem) {
          throw new ApiError(404, `Problem #${problemId} not found`);
        }

        if (
          (sourceProblem.groupId !== null && sourceProblem.groupId !== groupId)
          || sourceOwnedProblemIds.has(problemId)
        ) {
          const clonedProblem = await insertProblem(
            {
              title: sourceProblem.title,
              statement: sourceProblem.statement,
              timeLimitMs: sourceProblem.timeLimit,
              memoryLimitMb: sourceProblem.memoryLimit,
              difficulty: sourceProblem.difficulty,
              topic: sourceProblem.topic,
              groupId,
              authorId: req.user.id,
            },
            client,
          );

          await insertProblemTests(clonedProblem.id, sourceProblem.tests, client);
          targetProblemIds.push(clonedProblem.id);
          clonedProblemIds.push(clonedProblem.id);
          continue;
        }

        targetProblemIds.push(sourceProblem.id);
      }

      const contest = await insertContest(
        {
          title: requestedTitle || sourceContest.title,
          teacherId: req.user.id,
          groupId,
          startsAt,
          endsAt,
        },
        client,
      );

      await insertContestProblems(contest.id, targetProblemIds, client);
      await insertContestOwnedProblems(contest.id, clonedProblemIds, client);
      await insertContestStudents(contest.id, students.map((student) => student.id), client);

      const contestWithAccess = await ensureContestAccess(contest.id, req.user, client);
      const problems = await listContestProblems(contest.id, client);

      await client.query('COMMIT');
      res.status(201).json({
        ...contestWithAccess,
        problems,
      });
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }),
);

contestsRouter.get(
  '/:id/scoreboard',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const contestId = parsePositiveInteger(req.params.id, 'Contest id');
    const contest = await ensureContestAccess(contestId, req.user);
    const scoreboard = await buildContestScoreboard(contest);
    res.status(200).json(scoreboard);
  }),
);

contestsRouter.patch(
  '/:id',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const contestId = parsePositiveInteger(req.params.id, 'Contest id');
    const existingContest = await ensureContestAccess(contestId, req.user);
    const startsAt = parseOptionalDate(req.body?.startsAt, 'Starts at');
    const endsAt = parseOptionalDate(req.body?.endsAt, 'Ends at');

    if (existingContest.groupId === null) {
      throw new ApiError(400, 'Contest template is always open. Set the time window during assignment.');
    }

    if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
      throw new ApiError(400, 'Ends at must be later than starts at');
    }

    const updatedContest = await updateContestWindow(contestId, { startsAt, endsAt });

    if (!updatedContest) {
      throw new ApiError(404, 'Contest not found');
    }

    const visibleContest = await ensureContestAccess(contestId, req.user);

    logAuditEvent('contests', 'window updated', {
      ...getActorAuditDetails(req.user),
      contestId,
      contestTitle: existingContest.title,
      previousStartsAt: existingContest.startsAt,
      previousEndsAt: existingContest.endsAt,
      nextStartsAt: visibleContest.startsAt,
      nextEndsAt: visibleContest.endsAt,
    });

    res.status(200).json(visibleContest);
  }),
);

contestsRouter.delete(
  '/:id',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const contestId = parsePositiveInteger(req.params.id, 'Contest id');
    const contest = await ensureContestAccess(contestId, req.user);
    const client = await pool.connect();

    let deleted = false;

    try {
      await client.query('BEGIN');
      deleted = await deleteContestById(contestId, client);

      if (!deleted) {
        throw new ApiError(404, 'Contest not found');
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    if (!deleted) {
      throw new ApiError(404, 'Contest not found');
    }

    logAuditEvent('contests', 'deleted', {
      ...getActorAuditDetails(req.user),
      ...getContestAuditDetails(contest),
    });

    res.status(200).json({ success: true });
  }),
);

contestsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const contestId = parsePositiveInteger(req.params.id, 'Contest id');
    const contest = await ensureContestAccess(contestId, req.user);
    const problems = contest.canOpenProblems ? await listContestProblems(contestId) : [];
    res.status(200).json({
      ...contest,
      problems,
    });
  }),
);

export { contestsRouter };
