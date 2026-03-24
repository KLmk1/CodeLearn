/**
 * API entry point — switches between mock and real API
 * To switch: set VITE_USE_MOCK=false in .env
 */
import { USE_MOCK, USE_REAL_AUTH } from './config';
import * as mockApi from './mockApi';
import * as realApi from './realApi';
import { createContest } from './contestCreateApi';
import { getContestAvailabilityStatus, getContestDisplayStatus } from '../utils/contestStatus';
export { TOPICS } from './mockData';

const dataApi = USE_MOCK ? mockApi : realApi;
const authApi = USE_REAL_AUTH ? realApi : dataApi;

function getStoredUser() {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        return null;
    }
}

function decorateContestsWithSolvedState(contests, submissions) {
    if (!Array.isArray(contests) || !Array.isArray(submissions)) {
        return contests;
    }

    const solvedProblemKeys = new Set(
        submissions
            .filter((submission) => submission.status === 'OK' && submission.contestId)
            .map((submission) => `${submission.contestId}:${submission.problemId}`),
    );

    return contests.map((contest) => {
        const problemIds = Array.isArray(contest?.problemIds) ? contest.problemIds : [];
        const isSolved = problemIds.length > 0
            && problemIds.every((problemId) => solvedProblemKeys.has(`${contest.id}:${problemId}`));

        return {
            ...contest,
            isSolved,
        };
    });
}

function withContestAccessState(contest) {
    if (!contest) {
        return contest;
    }

    const user = getStoredUser();
    const isStudent = user?.role === 'student';
    const availabilityStatus = contest.availabilityStatus
        || contest.status
        || getContestAvailabilityStatus(contest);
    const displayStatus = contest.displayStatus
        || getContestDisplayStatus(
            {
                ...contest,
                availabilityStatus,
            },
            { isStudent },
        );
    const canOpenProblems = contest.canOpenProblems ?? (!isStudent || availabilityStatus !== 'scheduled');
    const canSubmit = contest.canSubmit ?? (!isStudent || availabilityStatus === 'active');

    return {
        ...contest,
        status: availabilityStatus,
        availabilityStatus,
        displayStatus,
        canOpenProblems,
        canSubmit,
    };
}

export const {
    login,
    register,
    googleAuth,
    getMe,
} = authApi;

export const {
    getProblems,
    getProblem,
    createProblem,
    submitSolution,
    getSubmission,
    getMySubmissions,
    getProblemSubmissions,
    getAllSubmissions,
    getStats,
    // Groups
    getGroups,
    getGroup,
    createGroup,
    createStudent,
    importStudents,
    getStudents,
    updateStudent,
    deleteStudent,
    addStudentToGroup,
    removeStudentFromGroup,
    deleteGroup,
    // Contests
    getContestScoreboard,
    cloneContestToGroup,
    deleteContest,
} = dataApi;

export { createContest };

export async function getContests() {
    const contests = await dataApi.getContests();
    const user = getStoredUser();
    const hydratedContests = user?.role === 'student' && Array.isArray(contests)
        ? decorateContestsWithSolvedState(contests, await dataApi.getMySubmissions())
        : contests;

    return Array.isArray(hydratedContests)
        ? hydratedContests.map((contest) => withContestAccessState(contest))
        : hydratedContests;
}

export async function getContest(id) {
    const user = getStoredUser();
    const rawContest = await dataApi.getContest(id);
    const hydratedContest = user?.role === 'student' && rawContest
        ? decorateContestsWithSolvedState([rawContest], await dataApi.getMySubmissions())[0]
        : rawContest;
    const contest = withContestAccessState(hydratedContest);

    if (!contest) {
        return contest;
    }

    return {
        ...contest,
        problems: contest.canOpenProblems ? (contest.problems ?? []) : [],
    };
}

export async function updateContest(id, data) {
    return withContestAccessState(await dataApi.updateContest(id, data));
}
