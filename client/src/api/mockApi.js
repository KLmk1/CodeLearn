/**
 * Mock API — full simulation of backend REST API
 * Uses localStorage for data persistence
 */
import { getMockData, setMockData, initMockData, STATUS_LIST } from './mockData';
import { toApiDateTime } from '../utils/contestTime';

// Initialize mock data on first load
initMockData();

function delay(ms = 300) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function generateToken(user) {
    return btoa(JSON.stringify({ id: user.id, email: user.email, role: user.role }));
}

function parseToken(token) {
    try {
        return JSON.parse(atob(token));
    } catch {
        return null;
    }
}

function normalizeLogin(value) {
    return String(value || '').trim().toLowerCase();
}

function resolveSavedUserToMockUser(savedUser, users) {
    if (!savedUser) {
        return null;
    }

    const exactMatch = users.find((user) => user.email === savedUser.email);
    if (exactMatch) {
        return exactMatch;
    }

    if (savedUser.role === 'teacher') {
        return users.find((user) => user.role === 'teacher') || null;
    }

    if (savedUser.role === 'admin') {
        return users.find((user) => user.role === 'admin') || null;
    }

    return null;
}

function getCurrentUser() {
    const users = getMockData('users');
    const savedUser = (() => {
        try {
            return JSON.parse(localStorage.getItem('user') || 'null');
        } catch {
            return null;
        }
    })();
    const mappedSavedUser = resolveSavedUserToMockUser(savedUser, users) || savedUser;
    const token = localStorage.getItem('token');
    if (!token) return mappedSavedUser;
    const decoded = parseToken(token);
    if (!decoded) return mappedSavedUser;
    return users.find(u => u.id === decoded.id || u.email === decoded.email) || mappedSavedUser;
}

function canManageContest(user, contest, groups) {
    if (!user || !contest) {
        return false;
    }

    if (user.role === 'admin') {
        return true;
    }

    if (user.role !== 'teacher') {
        return false;
    }

    return contest.teacherId === user.id;
}

function getContestStatus(contest, now = new Date()) {
    const startsAt = contest?.startsAt ? new Date(contest.startsAt) : null;
    const endsAt = contest?.endsAt ? new Date(contest.endsAt) : null;

    if (startsAt && !Number.isNaN(startsAt.getTime()) && now < startsAt) {
        return 'scheduled';
    }

    if (endsAt && !Number.isNaN(endsAt.getTime()) && now > endsAt) {
        return 'finished';
    }

    return 'active';
}

function addContestAccessState(contest, user, now = new Date()) {
    const status = getContestStatus(contest, now);
    const isStudent = user?.role === 'student';

    return {
        ...contest,
        status,
        canOpenProblems: !isStudent || status !== 'scheduled',
        canSubmit: !isStudent || status === 'active',
    };
}

function getContestForUser(contestId, user, groups, contests) {
    const contest = contests.find(candidate => candidate.id === Number(contestId));

    if (!contest) {
        throw new Error('Контест не найден');
    }

    if (user?.role === 'admin') {
        return contest;
    }

    if (user?.role === 'teacher') {
        if (contest.teacherId !== user.id) {
            throw new Error('Нет доступа');
        }

        return contest;
    }

    const myGroupIds = groups
        .filter(group => (group.studentIds || []).includes(user?.id))
        .map(group => group.id);

    if (!myGroupIds.includes(contest.groupId)) {
        throw new Error('Нет доступа');
    }

    return contest;
}

function ensureContestProblemAccess(
    { contestId, problemId, user, requireStarted = false, requireActive = false },
    { contests = getMockData('contests'), groups = getMockData('groups') } = {},
) {
    const contest = addContestAccessState(
        getContestForUser(contestId, user, groups, contests),
        user,
    );
    const isProblemInContest = (contest.problemIds || []).includes(Number(problemId));

    if (!isProblemInContest) {
        throw new Error('Эта задача не входит в выбранный контест');
    }

    if (requireStarted && !contest.canOpenProblems) {
        throw new Error('Этот контест ещё не начался');
    }

    if (requireActive && !contest.canSubmit) {
        throw new Error('Отправка решений для этого контеста закрыта');
    }

    return contest;
}

function getManagedTeacherId(student, groups) {
    if (!student || student.role !== 'student') {
        return null;
    }

    if (student.teacherId) {
        return student.teacherId;
    }

    const teacherIds = new Set(
        groups
            .filter(group => (group.studentIds || []).includes(student.id))
            .map(group => group.teacherId)
    );

    return teacherIds.size === 1 ? [...teacherIds][0] : null;
}

function canTeacherManageStudent(student, teacherId, groups) {
    return getManagedTeacherId(student, groups) === teacherId;
}

function buildStudentName(firstName, lastName, fallbackLogin = '') {
    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
    return fullName || fallbackLogin;
}

function serializeStudentAccount(student, groups) {
    const relatedGroups = groups
        .filter(group => (group.studentIds || []).includes(student.id))
        .map(group => ({
            id: group.id,
            name: group.name,
        }));

    return {
        id: student.id,
        login: student.login || student.email,
        email: student.email,
        name: student.name,
        firstName: student.firstName || null,
        lastName: student.lastName || null,
        teacherId: student.teacherId ?? getManagedTeacherId(student, groups),
        groups: relatedGroups,
        createdAt: student.createdAt,
        updatedAt: student.updatedAt || student.createdAt,
    };
}

// ========== AUTH ==========

export async function login(email, password) {
    await delay(500);
    const users = getMockData('users');
    const login = normalizeLogin(email);
    const user = users.find(u => normalizeLogin(u.login || u.email) === login && u.password === password);
    if (!user) {
        throw new Error('Неверный email или пароль');
    }
    const token = generateToken(user);
    const { password: _, ...safeUser } = user;
    return { token, user: safeUser };
}

export async function register(email, password, name, role) {
    await delay(500);
    const users = getMockData('users');
    const normalizedLogin = normalizeLogin(email);
    if (users.find(u => normalizeLogin(u.login || u.email) === normalizedLogin)) {
        throw new Error('Пользователь с таким email уже существует');
    }
    const newUser = {
        id: users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1,
        email: normalizedLogin,
        login: normalizedLogin,
        password,
        name,
        role,
        createdAt: new Date().toISOString(),
    };
    users.push(newUser);
    setMockData('users', users);
    const token = generateToken(newUser);
    const { password: _, ...safeUser } = newUser;
    return { token, user: safeUser };
}

export async function googleAuth(credential, role = 'student') {
    await delay(500);
    // Decode Google JWT to get user info
    let googleUser;
    try {
        const { jwtDecode } = await import('jwt-decode');
        googleUser = jwtDecode(credential);
    } catch {
        // Fallback for mock mode without real token
        googleUser = {
            email: 'google.user@gmail.com',
            name: 'Google User',
            sub: 'google_mock_' + Date.now(),
        };
    }

    const users = getMockData('users');
    let user = users.find(u => u.email === googleUser.email);

    if (user) {
        // Existing user — login
        const token = generateToken(user);
        const { password: _, ...safeUser } = user;
        return { token, user: safeUser, isNewUser: false };
    }

    // New user — register with chosen role
    const newUser = {
        id: users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1,
        email: googleUser.email,
        password: null,
        name: googleUser.name || googleUser.email.split('@')[0],
        role,
        avatar: googleUser.picture || null,
        googleId: googleUser.sub,
        createdAt: new Date().toISOString(),
    };
    users.push(newUser);
    setMockData('users', users);
    const token = generateToken(newUser);
    const { password: _, ...safeUser } = newUser;
    return { token, user: safeUser, isNewUser: true };
}

export async function getMe() {
    await delay(200);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const { password: _, ...safeUser } = user;
    return safeUser;
}

// ========== PROBLEMS ==========

export async function getProblems() {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const problems = getMockData('problems');
    const groups = getMockData('groups');

    let visibleProblems = [];

    if (user.role === 'admin') {
        visibleProblems = problems;
    } else if (user.role === 'teacher') {
        const myGroupIds = groups.filter(g => g.teacherId === user.id).map(g => g.id);
        visibleProblems = problems.filter(p => !p.groupId || myGroupIds.includes(p.groupId));
    } else {
        const myGroupIds = groups.filter(g => g.studentIds.includes(user.id)).map(g => g.id);
        visibleProblems = problems.filter(p => p.groupId && myGroupIds.includes(p.groupId));
    }

    // eslint-disable-next-line no-unused-vars
    return visibleProblems.map(({ tests, ownerContestId, ...p }) => p);
}

export async function getProblem(id, { contestId } = {}) {
    await delay(200);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const problems = getMockData('problems');
    const problem = problems.find(p => p.id === Number(id));
    if (!problem) throw new Error('Задача не найдена');
    // Return only sample tests to students
    const sampleTests = Array.isArray(problem.tests)
        ? problem.tests.filter(test => test.isSample)
        : [];

    if (contestId !== null && contestId !== undefined && contestId !== '') {
        const contest = ensureContestProblemAccess({
            contestId,
            problemId: id,
            user,
            requireStarted: user.role === 'student',
        });

        return {
            ...problem,
            tests: sampleTests,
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

    if (user.role === 'student') {
        throw new Error('Студенты могут открывать задачи только из назначенного контеста');
    }

    return { ...problem, tests: sampleTests };
}

export async function createProblem(data) {
    await delay(500);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const problems = getMockData('problems');
    const newProblem = {
        id: problems.length > 0 ? Math.max(...problems.map(p => p.id)) + 1 : 1,
        ...data,
        groupId: data.groupId || undefined,
        authorId: user.id,
        createdAt: new Date().toISOString(),
    };
    problems.push(newProblem);
    setMockData('problems', problems);
    return newProblem;
}

// ========== SUBMISSIONS ==========

export async function submitSolution(problemId, language, code, { contestId } = {}) {
    await delay(600);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const problems = getMockData('problems');
    const problem = problems.find(candidate => candidate.id === Number(problemId));
    if (!problem) throw new Error('Задача не найдена');

    let contest = null;

    if (contestId !== null && contestId !== undefined && contestId !== '') {
        contest = ensureContestProblemAccess({
            contestId,
            problemId,
            user,
            requireActive: user.role === 'student',
        });
    } else if (user.role === 'student') {
        throw new Error('Студенты могут отправлять решения только внутри назначенного контеста');
    }

    const submissions = getMockData('submissions');
    const newSubmission = {
        id: submissions.length > 0 ? Math.max(...submissions.map(s => s.id)) + 1 : 1,
        problemId: Number(problemId),
        contestId: contest?.id ?? null,
        userId: user.id,
        language,
        code,
        status: 'Pending',
        createdAt: new Date().toISOString(),
    };
    submissions.push(newSubmission);
    setMockData('submissions', submissions);

    // Simulate judging after 2-4 seconds
    setTimeout(() => {
        const subs = getMockData('submissions');
        const sub = subs.find(s => s.id === newSubmission.id);
        if (sub && sub.status === 'Pending') {
            const statuses = ['OK', 'OK', 'OK', 'WA', 'TLE', 'RE'];
            sub.status = statuses[Math.floor(Math.random() * statuses.length)];
            setMockData('submissions', subs);
        }
    }, 2000 + Math.random() * 2000);

    return newSubmission;
}

export async function getSubmission(id) {
    await delay(150);
    const submissions = getMockData('submissions');
    const submission = submissions.find(s => s.id === Number(id));
    if (!submission) throw new Error('Решение не найдено');
    return submission;
}

export async function getMySubmissions() {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const submissions = getMockData('submissions');
    const users = getMockData('users');
    const problems = getMockData('problems');

    let filtered = [];

    if (user.role === 'student') {
        filtered = submissions.filter(s => s.userId === user.id);
    } else if (user.role === 'teacher') {
        const myProblemIds = problems.filter(p => p.authorId === user.id).map(p => p.id);
        filtered = submissions.filter(s => myProblemIds.includes(s.problemId));
    } else if (user.role === 'admin') {
        filtered = submissions;
    }

    const withNames = filtered.map(s => {
        const u = users.find(u => u.id === s.userId);
        return { ...s, userName: u ? u.name : 'Неизвестный' };
    });

    return withNames.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getProblemSubmissions(problemId, { contestId } = {}) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const submissions = getMockData('submissions');
    const users = getMockData('users');

    let filtered = submissions.filter(s => s.problemId === Number(problemId));

    if (contestId !== null && contestId !== undefined && contestId !== '') {
        ensureContestProblemAccess({
            contestId,
            problemId,
            user,
            requireStarted: user.role === 'student',
        });

        filtered = filtered.filter(s => Number(s.contestId) === Number(contestId));
    } else if (user.role === 'student') {
        throw new Error('Студенты могут просматривать посылки только внутри назначенного контеста');
    }

    if (user.role === 'student') {
        filtered = filtered.filter(s => s.userId === user.id);
    }

    return filtered.map(s => {
        const u = users.find(u => u.id === s.userId);
        return { ...s, userName: u ? u.name : 'Неизвестный' };
    }).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function getAllSubmissions() {
    await delay(300);
    const submissions = getMockData('submissions');
    return submissions.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

// ========== STATS ==========

export async function getStats() {
    await delay(200);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const problems = getMockData('problems');
    const submissions = getMockData('submissions');

    if (user.role === 'teacher') {
        const myProblems = problems.filter(p => p.authorId === user.id);
        const myProblemIds = myProblems.map(p => p.id);
        const relatedSubmissions = submissions.filter(s => myProblemIds.includes(s.problemId));
        return {
            totalProblems: myProblems.length,
            totalSubmissions: relatedSubmissions.length,
            totalStudents: new Set(relatedSubmissions.map(s => s.userId)).size,
            successRate: relatedSubmissions.length > 0
                ? Math.round((relatedSubmissions.filter(s => s.status === 'OK').length / relatedSubmissions.length) * 100)
                : 0,
        };
    } else {
        const mySubmissions = submissions.filter(s => s.userId === user.id);
        const solvedProblemIds = new Set(
            mySubmissions.filter(s => s.status === 'OK').map(s => s.problemId)
        );
        return {
            totalProblems: problems.length,
            solvedProblems: solvedProblemIds.size,
            totalSubmissions: mySubmissions.length,
            successRate: mySubmissions.length > 0
                ? Math.round((mySubmissions.filter(s => s.status === 'OK').length / mySubmissions.length) * 100)
                : 0,
        };
    }
}

// ========== GROUPS ==========

export async function getGroups() {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const groups = getMockData('groups');
    return groups
        .filter(group => user.role === 'admin' || group.teacherId === user.id)
        .map(g => ({ ...g, studentCount: g.studentIds.length }));
}

export async function getGroup(id) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const groups = getMockData('groups');
    const group = groups.find(g => g.id === Number(id));
    if (!group) throw new Error('Группа не найдена');
    if (user.role !== 'admin' && group.teacherId !== user.id) throw new Error('Нет доступа');

    const users = getMockData('users');
    const problems = getMockData('problems').filter(p => p.groupId === group.id);
    const contests = getMockData('contests')
        .filter(contest => contest.groupId === group.id)
        .map(contest => ({ ...contest, groupName: group.name }));
    const problemIds = new Set(problems.map(p => p.id));
    const submissions = getMockData('submissions');

    const students = group.studentIds.map(sid => {
        const u = users.find(usr => usr.id === sid);
        if (!u) return null;
        const studentSubs = submissions.filter(s => s.userId === sid && problemIds.has(s.problemId));
        const solvedIds = new Set(studentSubs.filter(s => s.status === 'OK').map(s => s.problemId));
        const attemptedIds = new Set(studentSubs.map(s => s.problemId));

        // Build progress per problem
        const progress = problems.map(p => {
            const probSubs = studentSubs.filter(s => s.problemId === p.id);
            const best = probSubs.find(s => s.status === 'OK');
            const lastSub = probSubs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0];
            return {
                problemId: p.id,
                status: best ? 'OK' : lastSub ? lastSub.status : null,
                attempts: probSubs.length,
            };
        });

        return {
            id: u.id,
            name: u.name,
            login: u.login || u.email,
            email: u.email,
            solved: solvedIds.size,
            attempted: attemptedIds.size,
            totalSubmissions: studentSubs.length,
            progress,
        };
    }).filter(Boolean);

    const problemsList = problems.map(p => ({ id: p.id, title: p.title, difficulty: p.difficulty }));

    return { ...group, students, problems: problemsList, contests };
}

export async function createGroup(name) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    if (!['teacher', 'admin'].includes(user.role)) {
        throw new Error('Only teachers can create groups');
    }
    const groups = getMockData('groups');
    const newGroup = {
        id: groups.length > 0 ? Math.max(...groups.map(g => g.id)) + 1 : 1,
        name,
        teacherId: user.id,
        studentIds: [],
        createdAt: new Date().toISOString(),
    };
    groups.push(newGroup);
    setMockData('groups', groups);
    return newGroup;
}

export async function getStudents() {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Not authenticated');
    if (user.role !== 'teacher') throw new Error('Only teachers can manage students');

    const groups = getMockData('groups');
    const students = getMockData('users')
        .filter(student => student.role === 'student' && canTeacherManageStudent(student, user.id, groups))
        .map(student => serializeStudentAccount(student, groups))
        .sort((left, right) =>
            (left.name || left.login).localeCompare(right.name || right.login, 'ru', { sensitivity: 'base' })
        );

    return students;
}

export async function createStudent({ firstName, lastName, login, password }) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('Not authenticated');
    if (user.role !== 'teacher') throw new Error('Only teachers can create students');

    const normalizedLogin = normalizeLogin(login);
    const normalizedFirstName = String(firstName || '').trim();
    const normalizedLastName = String(lastName || '').trim();
    if (!normalizedLogin) throw new Error('Login is required');
    if (!normalizedFirstName) throw new Error('First name is required');
    if (!normalizedLastName) throw new Error('Last name is required');
    if (!password || password.length < 6) {
        throw new Error('Password must be at least 6 characters long');
    }

    const users = getMockData('users');
    if (users.find(candidate => normalizeLogin(candidate.login || candidate.email) === normalizedLogin)) {
        throw new Error('User with this login already exists');
    }

    const timestamp = new Date().toISOString();
    const newUser = {
        id: users.length > 0 ? Math.max(...users.map(candidate => candidate.id)) + 1 : 1,
        email: normalizedLogin,
        login: normalizedLogin,
        password,
        firstName: normalizedFirstName,
        lastName: normalizedLastName,
        name: buildStudentName(normalizedFirstName, normalizedLastName, normalizedLogin),
        role: 'student',
        teacherId: user.id,
        createdAt: timestamp,
        updatedAt: timestamp,
    };

    users.push(newUser);
    setMockData('users', users);

    return {
        id: newUser.id,
        name: newUser.name,
        firstName: newUser.firstName,
        lastName: newUser.lastName,
        login: normalizedLogin,
        email: normalizedLogin,
    };
}

export async function importStudents(students = [], { groupIds = [] } = {}) {
    await delay(500);
    const user = getCurrentUser();
    if (!user) throw new Error('Not authenticated');
    if (user.role !== 'teacher') throw new Error('Only teachers can create students');
    if (!Array.isArray(students) || students.length === 0) {
        throw new Error('Students list is required');
    }
    if (students.length > 500) {
        throw new Error('You can import up to 500 students at once');
    }
    if (!Array.isArray(groupIds)) {
        throw new Error('Group ids must be an array');
    }

    const groups = getMockData('groups');
    const users = getMockData('users');
    const normalizedGroupIds = [...new Set(groupIds.map((value, index) => {
        const parsedValue = Number(value);

        if (!Number.isSafeInteger(parsedValue) || parsedValue <= 0) {
            throw new Error(`Group ids[${index}] must be a positive integer`);
        }

        return parsedValue;
    }))];
    const selectedGroups = normalizedGroupIds.map((groupId) => {
        const group = groups.find((candidate) => candidate.id === groupId);

        if (!group) {
            throw new Error(`Group with id ${groupId} was not found`);
        }

        if (group.teacherId !== user.id) {
            throw new Error('You can only import students into your groups');
        }

        return group;
    });
    const seenLogins = new Set();
    const createdStudents = [];
    const errors = [];
    let nextId = users.length > 0 ? Math.max(...users.map(candidate => candidate.id)) + 1 : 1;

    for (const [index, rawStudent] of students.entries()) {
        const rowNumber = Number(rawStudent?.rowNumber) > 0 ? Number(rawStudent.rowNumber) : index + 2;
        const firstName = String(rawStudent?.firstName || '').trim();
        const lastName = String(rawStudent?.lastName || '').trim();
        const rawLogin = String(rawStudent?.login || rawStudent?.email || '').trim();
        const password = String(rawStudent?.password || '').trim();

        if (!firstName || !lastName || !rawLogin || !password) {
            errors.push({
                rowNumber,
                login: rawLogin || null,
                message: 'Each row must contain first name, last name, login and password',
            });
            continue;
        }

        if (password.length < 6) {
            errors.push({
                rowNumber,
                login: rawLogin,
                message: 'Password must be at least 6 characters long',
            });
            continue;
        }

        const normalizedLogin = normalizeLogin(rawLogin);

        if (seenLogins.has(normalizedLogin)) {
            errors.push({
                rowNumber,
                login: normalizedLogin,
                message: 'Duplicate login in the imported file',
            });
            continue;
        }

        if (users.find(candidate => normalizeLogin(candidate.login || candidate.email) === normalizedLogin)) {
            errors.push({
                rowNumber,
                login: normalizedLogin,
                message: 'User with this login already exists',
            });
            continue;
        }

        seenLogins.add(normalizedLogin);

        const timestamp = new Date().toISOString();
        const newUser = {
            id: nextId,
            email: normalizedLogin,
            login: normalizedLogin,
            password,
            firstName,
            lastName,
            name: buildStudentName(firstName, lastName, normalizedLogin),
            role: 'student',
            teacherId: user.id,
            createdAt: timestamp,
            updatedAt: timestamp,
        };

        nextId += 1;
        users.push(newUser);

        for (const group of selectedGroups) {
            if (!group.studentIds.includes(newUser.id)) {
                group.studentIds.push(newUser.id);
            }
        }

        createdStudents.push(serializeStudentAccount(newUser, groups));
    }

    if (createdStudents.length > 0) {
        setMockData('users', users);
        setMockData('groups', groups);
    }

    return {
        totalRows: students.length,
        createdCount: createdStudents.length,
        skippedCount: errors.length,
        createdStudents,
        groups: selectedGroups.map((group) => ({
            id: group.id,
            name: group.name,
        })),
        errors,
    };
}

export async function updateStudent(studentId, { firstName, lastName, login, password }) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('Not authenticated');
    if (user.role !== 'teacher') throw new Error('Only teachers can manage students');

    const groups = getMockData('groups');
    const users = getMockData('users');
    const student = users.find(candidate => candidate.id === Number(studentId) && candidate.role === 'student');

    if (!student || !canTeacherManageStudent(student, user.id, groups)) {
        throw new Error('Student not found');
    }

    const normalizedLogin = normalizeLogin(login);
    const normalizedFirstName = String(firstName || '').trim();
    const normalizedLastName = String(lastName || '').trim();
    if (!normalizedLogin) throw new Error('Login is required');
    if (!normalizedFirstName) throw new Error('First name is required');
    if (!normalizedLastName) throw new Error('Last name is required');
    if (password && password.length < 6) {
        throw new Error('Password must be at least 6 characters long');
    }

    const duplicateUser = users.find(
        candidate =>
            candidate.id !== student.id &&
            normalizeLogin(candidate.login || candidate.email) === normalizedLogin
    );

    if (duplicateUser) {
        throw new Error('User with this login already exists');
    }

    student.email = normalizedLogin;
    student.login = normalizedLogin;
    student.firstName = normalizedFirstName;
    student.lastName = normalizedLastName;
    student.name = buildStudentName(normalizedFirstName, normalizedLastName, normalizedLogin);
    student.updatedAt = new Date().toISOString();

    if (password) {
        student.password = password;
    }

    setMockData('users', users);
    return serializeStudentAccount(student, groups);
}

export async function deleteStudent(studentId) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Not authenticated');
    if (user.role !== 'teacher') throw new Error('Only teachers can manage students');

    const groups = getMockData('groups');
    const users = getMockData('users');
    const student = users.find(candidate => candidate.id === Number(studentId) && candidate.role === 'student');

    if (!student || !canTeacherManageStudent(student, user.id, groups)) {
        throw new Error('Student not found');
    }

    const nextUsers = users.filter(candidate => candidate.id !== Number(studentId));
    const nextGroups = groups.map(group => ({
        ...group,
        studentIds: (group.studentIds || []).filter(id => id !== Number(studentId)),
    }));
    const nextSubmissions = getMockData('submissions').filter(
        submission => submission.userId !== Number(studentId)
    );

    setMockData('users', nextUsers);
    setMockData('groups', nextGroups);
    setMockData('submissions', nextSubmissions);

    return { success: true };
}

export async function addStudentToGroup(groupId, login) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const groups = getMockData('groups');
    const group = groups.find(g => g.id === Number(groupId));
    if (!group) throw new Error('Группа не найдена');
    if (user.role !== 'admin' && group.teacherId !== user.id) throw new Error('Нет доступа');

    const users = getMockData('users');
    const normalizedLogin = normalizeLogin(login);
    const student = users.find(
        u => normalizeLogin(u.login || u.email) === normalizedLogin && u.role === 'student'
    );
    if (!student) throw new Error('Ученик с таким email не найден');
    if (group.studentIds.includes(student.id)) throw new Error('Ученик уже в группе');
    if (user.role === 'teacher' && !canTeacherManageStudent(student, user.id, groups)) {
        throw new Error('You can only add students that belong to your account');
    }

    group.studentIds.push(student.id);
    setMockData('groups', groups);
    return {
        id: student.id,
        name: student.name,
        login: student.login || student.email,
        email: student.email,
    };
}

export async function legacyCreateStudent({ name, login, password }) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('РќРµ Р°РІС‚РѕСЂРёР·РѕРІР°РЅ');

    const normalizedLogin = normalizeLogin(login);
    if (!normalizedLogin) throw new Error('Р›РѕРіРёРЅ РѕР±СЏР·Р°С‚РµР»РµРЅ');
    if (!password || password.length < 6) {
        throw new Error('РџР°СЂРѕР»СЊ РґРѕР»Р¶РµРЅ Р±С‹С‚СЊ РЅРµ РєРѕСЂРѕС‡Рµ 6 СЃРёРјРІРѕР»РѕРІ');
    }

    const users = getMockData('users');
    if (users.find(u => normalizeLogin(u.login || u.email) === normalizedLogin)) {
        throw new Error('РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ СЃ С‚Р°РєРёРј Р»РѕРіРёРЅРѕРј СѓР¶Рµ СЃСѓС‰РµСЃС‚РІСѓРµС‚');
    }

    const newUser = {
        id: users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1,
        email: normalizedLogin,
        login: normalizedLogin,
        password,
        name: name?.trim() || normalizedLogin,
        role: 'student',
        createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    setMockData('users', users);

    return { id: newUser.id, name: newUser.name, login: normalizedLogin, email: normalizedLogin };
}

export async function legacyCreateStudentInGroup(groupId, { name, login, password }) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('РќРµ Р°РІС‚РѕСЂРёР·РѕРІР°РЅ');

    const normalizedLogin = normalizeLogin(login);
    if (!normalizedLogin) throw new Error('Р›РѕРіРёРЅ РѕР±СЏР·Р°С‚РµР»РµРЅ');
    if (!password || password.length < 6) {
        throw new Error('РџР°СЂРѕР»СЊ РґРѕР»Р¶РµРЅ Р±С‹С‚СЊ РЅРµ РєРѕСЂРѕС‡Рµ 6 СЃРёРјРІРѕР»РѕРІ');
    }

    if (!['teacher', 'admin'].includes(user.role)) {
        throw new Error('Only teachers can create groups');
    }
    const groups = getMockData('groups');
    const group = groups.find(g => g.id === Number(groupId));
    if (!group) throw new Error('Р“СЂСѓРїРїР° РЅРµ РЅР°Р№РґРµРЅР°');
    if (user.role !== 'admin' && group.teacherId !== user.id) throw new Error('РќРµС‚ РґРѕСЃС‚СѓРїР°');

    const users = getMockData('users');
    if (users.find(u => normalizeLogin(u.login || u.email) === normalizedLogin)) {
        throw new Error('РџРѕР»СЊР·РѕРІР°С‚РµР»СЊ С‚Р°РєРёРј Р»РѕРіРёРЅРѕРј СѓР¶Рµ СЃСѓС‰РµСЃС‚РІСѓРµС‚');
    }

    const newUser = {
        id: users.length > 0 ? Math.max(...users.map(u => u.id)) + 1 : 1,
        email: normalizedLogin,
        login: normalizedLogin,
        password,
        name: name?.trim() || normalizedLogin,
        role: 'student',
        createdAt: new Date().toISOString(),
    };

    users.push(newUser);
    setMockData('users', users);
    group.studentIds.push(newUser.id);
    setMockData('groups', groups);

    return { id: newUser.id, name: newUser.name, login: normalizedLogin, email: normalizedLogin };
}

export async function removeStudentFromGroup(groupId, studentId) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const groups = getMockData('groups');
    const group = groups.find(g => g.id === Number(groupId));
    if (!group) throw new Error('Группа не найдена');
    if (user.role !== 'admin' && group.teacherId !== user.id) throw new Error('Нет доступа');

    group.studentIds = group.studentIds.filter(id => id !== Number(studentId));
    setMockData('groups', groups);
    return { success: true };
}

export async function deleteGroup(id) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    let groups = getMockData('groups');
    const group = groups.find(g => g.id === Number(id));
    if (!group) throw new Error('Группа не найдена');
    if (user.role !== 'admin' && group.teacherId !== user.id) throw new Error('Нет доступа');

    groups = groups.filter(g => g.id !== Number(id));
    setMockData('groups', groups);
    return { success: true };
}

// --- CONTESTS ---
export async function getContests() {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const contests = getMockData('contests');
    const groups = getMockData('groups');

    if (user.role === 'teacher') {
        return contests.filter(c => c.teacherId === user.id);
    } else if (user.role === 'admin') {
        return contests;
    } else {
        const myGroupIds = groups.filter(g => g.studentIds.includes(user.id)).map(g => g.id);
        return contests.filter(c => myGroupIds.includes(c.groupId));
    }
}

export async function getContest(id) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const contests = getMockData('contests');
    const groups = getMockData('groups');
    const allProblems = getMockData('problems');

    const contest = addContestAccessState(
        getContestForUser(id, user, groups, contests),
        user,
    );

    const group = groups.find(g => g.id === contest.groupId);
    const problems = allProblems.filter(p => contest.problemIds.includes(p.id))
        // eslint-disable-next-line no-unused-vars
        .map(({ tests, ownerContestId, ...p }) => p);

    return { ...contest, groupName: group?.name || null, problems };
}

export async function createContest(data) {
    await delay(400);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');
    const contests = getMockData('contests');
    const problems = getMockData('problems');
    const importedProblems = Array.isArray(data?.importedProblems) ? data.importedProblems : [];
    const newContestId = contests.length > 0 ? Math.max(...contests.map(c => c.id)) + 1 : 1;
    const createdAt = new Date().toISOString();
    const importedProblemIds = [];

    for (const importedProblem of importedProblems) {
        const nextProblemId = problems.length > 0 ? Math.max(...problems.map(problem => problem.id)) + 1 : 1;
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
            createdAt,
        };

        problems.push(newProblem);
        importedProblemIds.push(newProblem.id);
    }

    if (importedProblemIds.length) {
        setMockData('problems', problems);
    }

    const newContest = {
        id: newContestId,
        title: data.title,
        teacherId: user.id,
        problemIds: [...(data.problemIds || []), ...importedProblemIds],
        startsAt: null,
        endsAt: null,
        createdAt,
    };

    contests.push(newContest);
    setMockData('contests', contests);
    return newContest;
}

export async function updateContest(contestId, data) {
    await delay(300);

    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const contests = getMockData('contests');
    const groups = getMockData('groups');
    const contest = contests.find(candidate => candidate.id === Number(contestId));

    if (!contest) throw new Error('Контест не найден');
    if (!canManageContest(user, contest, groups)) throw new Error('Нет доступа');

    const startsAt = toApiDateTime(data?.startsAt);
    const endsAt = toApiDateTime(data?.endsAt);

    if (startsAt && endsAt && new Date(endsAt) < new Date(startsAt)) {
        throw new Error('Дата завершения должна быть не раньше даты открытия');
    }

    contest.startsAt = startsAt;
    contest.endsAt = endsAt;
    contest.updatedAt = new Date().toISOString();

    setMockData('contests', contests);

    const group = groups.find(candidate => candidate.id === contest.groupId);
    return {
        ...contest,
        groupName: group?.name || null,
    };
}

export async function cloneContestToGroup(contestId, data) {
    await delay(350);

    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const contests = getMockData('contests');
    const groups = getMockData('groups');
    const problems = getMockData('problems');

    const sourceContest = contests.find(contest => contest.id === Number(contestId));
    if (!sourceContest) throw new Error('Контест не найден');

    const targetGroupId = Number(data?.groupId);
    const targetGroup = groups.find(group => group.id === targetGroupId);
    if (!targetGroup) throw new Error('Группа не найдена');

    if (user.role === 'teacher' && targetGroup.teacherId !== user.id) {
        throw new Error('Нет прав для этой группы');
    }

    if (!canManageContest(user, sourceContest, groups)) {
        throw new Error('Нет прав для этого контеста');
    }

    const clonedProblemIds = [];
    const newContestId = contests.length > 0 ? Math.max(...contests.map(contest => contest.id)) + 1 : 1;
    const createdAt = new Date().toISOString();

    for (const problemId of sourceContest.problemIds || []) {
        const sourceProblem = problems.find(problem => problem.id === problemId);

        if (!sourceProblem) {
            continue;
        }

        if (
            (sourceProblem.groupId && sourceProblem.groupId !== targetGroupId)
            || sourceProblem.ownerContestId === sourceContest.id
        ) {
            const nextProblemId = problems.length > 0 ? Math.max(...problems.map(problem => problem.id)) + 1 : 1;
            const clonedProblem = {
                ...sourceProblem,
                id: nextProblemId,
                groupId: targetGroupId,
                authorId: user.id,
                ownerContestId: newContestId,
                tests: Array.isArray(sourceProblem.tests)
                    ? sourceProblem.tests.map(test => ({ ...test }))
                    : [],
                createdAt,
            };

            problems.push(clonedProblem);
            clonedProblemIds.push(clonedProblem.id);
            continue;
        }

        clonedProblemIds.push(sourceProblem.id);
    }

    setMockData('problems', problems);

    const newContest = {
        id: newContestId,
        title: data?.title?.trim() || sourceContest.title,
        teacherId: user.id,
        groupId: targetGroupId,
        problemIds: clonedProblemIds,
        startsAt: toApiDateTime(data?.startsAt),
        endsAt: toApiDateTime(data?.endsAt),
        createdAt,
    };

    contests.push(newContest);
    setMockData('contests', contests);
    return newContest;
}

export async function getContestScoreboard(id) {
    await delay(300);
    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const contests = getMockData('contests');
    const groups = getMockData('groups');
    const contest = getContestForUser(id, user, groups, contests);
    const group = groups.find(g => g.id === contest.groupId);
    if (!group) return [];

    const users = getMockData('users');
    const submissions = getMockData('submissions');
    const allProblems = getMockData('problems');

    const students = group.studentIds.map(sid => users.find(u => u.id === sid)).filter(Boolean);
    const problems = contest.problemIds.map(pid => allProblems.find(p => p.id === pid)).filter(Boolean);

    const scoreboard = students.map(student => {
        const studentSubs = submissions.filter(
            s =>
                s.userId === student.id
                && Number(s.contestId) === contest.id
                && contest.problemIds.includes(s.problemId),
        );

        const problemStatus = {};
        for (const prob of problems) {
            const probSubs = studentSubs.filter(s => s.problemId === prob.id);
            if (probSubs.length === 0) {
                problemStatus[prob.id] = { status: 'none', attempts: 0 };
            } else {
                const isSolved = probSubs.some(s => s.status === 'OK');
                problemStatus[prob.id] = {
                    status: isSolved ? 'OK' : 'WA',
                    attempts: probSubs.length
                };
            }
        }

        return {
            id: student.id,
            name: student.name,
            totalSolved: Object.values(problemStatus).filter(v => v.status === 'OK').length,
            problems: problemStatus
        };
    });

    return scoreboard.sort((a, b) => b.totalSolved - a.totalSolved);
}

export async function deleteContest(contestId) {
    await delay(300);

    const user = getCurrentUser();
    if (!user) throw new Error('Не авторизован');

    const groups = getMockData('groups');
    const contests = getMockData('contests');
    const contest = contests.find(candidate => candidate.id === Number(contestId));

    if (!contest) throw new Error('Контест не найден');
    if (!canManageContest(user, contest, groups)) throw new Error('Нет доступа');

    const nextContests = contests.filter(candidate => candidate.id !== Number(contestId));
    const problems = getMockData('problems');
    const otherContestProblemIds = new Set(nextContests.flatMap(candidate => candidate.problemIds || []));
    const deletedProblemIds = new Set();
    const nextProblems = problems.flatMap((problem) => {
        if (problem.ownerContestId !== Number(contestId)) {
            return [problem];
        }

        if (otherContestProblemIds.has(problem.id)) {
            const { ownerContestId, ...sharedProblem } = problem;
            return [sharedProblem];
        }

        deletedProblemIds.add(problem.id);
        return [];
    });

    setMockData('contests', nextContests);
    setMockData('problems', nextProblems);

    const submissions = getMockData('submissions')
        .filter((submission) => !deletedProblemIds.has(submission.problemId))
        .map((submission) => (
            submission.contestId === Number(contestId)
                ? { ...submission, contestId: null }
                : submission
        ));
    setMockData('submissions', submissions);

    return { success: true };
}

