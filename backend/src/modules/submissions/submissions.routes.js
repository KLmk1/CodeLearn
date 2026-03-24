import { Router } from 'express';

import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { ApiError } from '../../utils/api-error.js';
import { ensureContestProblemAccess } from '../contests/contest-access.js';
import { findProblemById, findProblemByIdForUser } from '../problems/problems.repository.js';
import {
  createSubmissionWithJob,
  findSubmissionByIdForUser,
  listAllSubmissions,
  listScopedSubmissionsForUser,
} from './submissions.repository.js';

const submissionsRouter = Router();

const ALLOWED_LANGUAGES = new Set(['python', 'cpp', 'javascript']);

function getRequiredString(value, fieldName) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, `${fieldName} is required`);
  }

  return value.trim();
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

function parseLanguage(value) {
  const language = getRequiredString(value, 'Language');

  if (!ALLOWED_LANGUAGES.has(language)) {
    throw new ApiError(400, 'Language must be one of: python, cpp, javascript');
  }

  return language;
}

submissionsRouter.use(requireAuth);

submissionsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const problemId = parsePositiveInteger(req.body?.problemId, 'Problem id');
    const contestId = parseOptionalPositiveInteger(req.body?.contestId, 'Contest id');
    const language = parseLanguage(req.body?.language);
    const code = getRequiredString(req.body?.code, 'Code');

    const problem = await findProblemById(problemId);

    if (!problem) {
      throw new ApiError(404, 'Problem not found');
    }

    if (contestId !== null) {
      await ensureContestProblemAccess({
        contestId,
        problemId,
        user: req.user,
        requireActive: req.user.role === 'student',
      });
    } else {
      if (req.user.role === 'student') {
        throw new ApiError(403, 'Students can only submit inside an assigned contest');
      }

      const visibleProblem = await findProblemByIdForUser(problemId, req.user);

      if (!visibleProblem) {
        throw new ApiError(403, 'You do not have permission to submit to this problem');
      }
    }

    const submission = await createSubmissionWithJob({
      problemId,
      contestId,
      userId: req.user.id,
      language,
      code,
    });

    res.status(201).json(submission);
  }),
);

submissionsRouter.get(
  '/my',
  asyncHandler(async (req, res) => {
    const submissions = await listScopedSubmissionsForUser(req.user);
    res.status(200).json(submissions);
  }),
);

submissionsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const submissionId = parsePositiveInteger(req.params.id, 'Submission id');
    const submission = await findSubmissionByIdForUser(submissionId, req.user);

    if (!submission) {
      throw new ApiError(404, 'Submission not found');
    }

    res.status(200).json(submission);
  }),
);

submissionsRouter.get(
  '/',
  requireRole('teacher', 'admin'),
  asyncHandler(async (req, res) => {
    const submissions =
      req.user.role === 'admin'
        ? await listAllSubmissions()
        : await listScopedSubmissionsForUser(req.user);

    res.status(200).json(submissions);
  }),
);

export { submissionsRouter };
