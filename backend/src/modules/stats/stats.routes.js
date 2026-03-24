import { Router } from 'express';

import { pool } from '../../db/pool.js';
import { requireAuth } from '../../middlewares/auth.js';
import { asyncHandler } from '../../utils/async-handler.js';
import { listContestsForUser } from '../contests/contests.repository.js';
import { listVisibleProblemsForUser } from '../problems/problems.repository.js';
import { listScopedSubmissionsForUser } from '../submissions/submissions.repository.js';

const statsRouter = Router();

function calculateSuccessRate(submissions) {
  if (!submissions.length) {
    return 0;
  }

  const successfulSubmissions = submissions.filter((submission) => submission.status === 'OK').length;
  return Math.round((successfulSubmissions / submissions.length) * 100);
}

function countUniqueContestProblems(contests) {
  const problemIds = new Set();

  for (const contest of contests) {
    for (const problemId of contest.problemIds ?? []) {
      problemIds.add(problemId);
    }
  }

  return problemIds.size;
}

statsRouter.use(requireAuth);

statsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (req.user.role === 'teacher') {
      const [problemCountResult, submissions] = await Promise.all([
        pool.query(
          `
            SELECT COUNT(*)::int AS total_problems
            FROM problems
            WHERE author_id = $1
          `,
          [req.user.id],
        ),
        listScopedSubmissionsForUser(req.user),
      ]);

      res.status(200).json({
        totalProblems: Number(problemCountResult.rows[0]?.total_problems ?? 0),
        totalSubmissions: submissions.length,
        totalStudents: new Set(submissions.map((submission) => submission.userId)).size,
        successRate: calculateSuccessRate(submissions),
      });
      return;
    }

    const [totalProblems, submissions] = await Promise.all(
      req.user.role === 'student'
        ? [
          listContestsForUser(req.user).then(countUniqueContestProblems),
          listScopedSubmissionsForUser(req.user),
        ]
        : [
          listVisibleProblemsForUser(req.user).then((visibleProblems) => visibleProblems.length),
          listScopedSubmissionsForUser(req.user),
        ],
    );
    const solvedProblems = new Set(
      submissions
        .filter((submission) => submission.status === 'OK')
        .map((submission) => submission.problemId),
    );

    res.status(200).json({
      totalProblems,
      solvedProblems: solvedProblems.size,
      totalSubmissions: submissions.length,
      successRate: calculateSuccessRate(submissions),
    });
  }),
);

export { statsRouter };
