import { USE_MOCK } from './config';
import { getMockData, setMockData } from './mockData';
import * as realApi from './realApi';
function delay(ms = 400) {
    return new Promise((resolve) => {
        window.setTimeout(resolve, ms);
    });
}

function getCurrentMockUser() {
    try {
        return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
        return null;
    }
}

export async function createContest(data) {
    if (!USE_MOCK) {
        return realApi.createContest(data);
    }

    await delay();

    const user = getCurrentMockUser();
    if (!user) {
        throw new Error('Не авторизован');
    }

    const contests = getMockData('contests');
    const problems = getMockData('problems');
    const importedProblems = Array.isArray(data.importedProblems) ? data.importedProblems : [];
    const importedProblemIds = [];
    const newContestId = contests.length > 0 ? Math.max(...contests.map((contest) => contest.id)) + 1 : 1;

    for (const importedProblem of importedProblems) {
        const nextProblemId = problems.length > 0 ? Math.max(...problems.map((problem) => problem.id)) + 1 : 1;
        const newProblem = {
            id: nextProblemId,
            title: importedProblem.title,
            statement: importedProblem.statement,
            timeLimit: Number(importedProblem.timeLimit) || 1000,
            memoryLimit: Number(importedProblem.memoryLimit) || 256,
            difficulty: importedProblem.difficulty || 'medium',
            topic: importedProblem.topic || undefined,
            tests: Array.isArray(importedProblem.tests) ? importedProblem.tests : [],
            groupId: undefined,
            authorId: user.id,
            ownerContestId: newContestId,
            createdAt: new Date().toISOString(),
        };

        problems.push(newProblem);
        importedProblemIds.push(newProblem.id);
    }

    if (importedProblems.length > 0) {
        setMockData('problems', problems);
    }

    const newContest = {
        id: newContestId,
        title: data.title,
        teacherId: user.id,
        problemIds: [...(data.problemIds || []), ...importedProblemIds],
        startsAt: null,
        endsAt: null,
        createdAt: new Date().toISOString(),
    };

    contests.push(newContest);
    setMockData('contests', contests);
    return newContest;
}
