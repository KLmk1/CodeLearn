import { pool } from '../../db/pool.js';
import { ApiError } from '../../utils/api-error.js';
import {
  contestIncludesProblem,
  findContestById,
  findContestByIdForUser,
} from './contests.repository.js';

export function getContestStatus(contest, now = new Date()) {
  const startsAt = contest?.startsAt ? new Date(contest.startsAt) : null;
  const endsAt = contest?.endsAt ? new Date(contest.endsAt) : null;

  if (startsAt && now < startsAt) {
    return 'scheduled';
  }

  if (endsAt && now > endsAt) {
    return 'finished';
  }

  return 'active';
}

export function addContestAccessState(contest, user, now = new Date()) {
  const status = getContestStatus(contest, now);
  const isStudent = user?.role === 'student';

  return {
    ...contest,
    status,
    canOpenProblems: !isStudent || status !== 'scheduled',
    canSubmit: !isStudent || status === 'active',
  };
}

export async function ensureContestAccess(contestId, user, db = pool) {
  const contest = await findContestById(contestId, db);

  if (!contest) {
    throw new ApiError(404, 'Contest not found');
  }

  const visibleContest = await findContestByIdForUser(contestId, user, db);

  if (!visibleContest) {
    throw new ApiError(403, 'You do not have permission to access this contest');
  }

  return addContestAccessState(visibleContest, user);
}

export async function ensureContestProblemAccess(
  { contestId, problemId, user, requireStarted = false, requireActive = false },
  db = pool,
) {
  const contest = await ensureContestAccess(contestId, user, db);
  const isProblemInContest = await contestIncludesProblem(contestId, problemId, db);

  if (!isProblemInContest) {
    throw new ApiError(403, 'This problem is not part of the selected contest');
  }

  if (requireStarted && !contest.canOpenProblems) {
    throw new ApiError(403, 'This contest has not started yet');
  }

  if (requireActive && !contest.canSubmit) {
    throw new ApiError(403, 'Submissions are closed for this contest');
  }

  return contest;
}
