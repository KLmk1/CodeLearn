/**
 * Real API — actual HTTP requests to backend server
 * Same function signatures as mockApi.js for seamless switching
 */
import { apiRequest } from './client';
import { toApiDateTime } from '../utils/contestTime';

function withQuery(endpoint, query = {}) {
    const params = new URLSearchParams();

    Object.entries(query).forEach(([key, value]) => {
        if (value !== null && value !== undefined && value !== '') {
            params.set(key, String(value));
        }
    });

    const queryString = params.toString();
    return queryString ? `${endpoint}?${queryString}` : endpoint;
}

function normalizeContestWindowPayload(data = {}) {
    return {
        ...data,
        startsAt: toApiDateTime(data?.startsAt),
        endsAt: toApiDateTime(data?.endsAt),
    };
}

// ========== AUTH ==========

export async function login(email, password) {
    return apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
    });
}

export async function register(email, password, name, role) {
    return apiRequest('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, password, name, role }),
    });
}

export async function googleAuth(credential, role = 'student') {
    return apiRequest('/auth/google', {
        method: 'POST',
        body: JSON.stringify({ credential, role }),
    });
}

export async function getMe() {
    return apiRequest('/auth/me');
}

// ========== PROBLEMS ==========

export async function getProblems() {
    return apiRequest('/problems');
}

export async function getProblem(id, { contestId } = {}) {
    return apiRequest(withQuery(`/problems/${id}`, { contestId }));
}

export async function createProblem(data) {
    return apiRequest('/problems', {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

// ========== SUBMISSIONS ==========

export async function submitSolution(problemId, language, code, { contestId } = {}) {
    return apiRequest('/submissions', {
        method: 'POST',
        body: JSON.stringify({ problemId, contestId, language, code }),
    });
}

export async function getSubmission(id) {
    return apiRequest(`/submissions/${id}`);
}

export async function getMySubmissions() {
    return apiRequest('/submissions/my');
}

export async function getProblemSubmissions(problemId, { contestId } = {}) {
    return apiRequest(withQuery(`/problems/${problemId}/submissions`, { contestId }));
}

export async function getAllSubmissions() {
    return apiRequest('/submissions');
}

// ========== STATS ==========

export async function getStats() {
    return apiRequest('/stats');
}

// ========== GROUPS ==========

export async function getGroups() {
    return apiRequest('/groups');
}

export async function getGroup(id) {
    return apiRequest(`/groups/${id}`);
}

export async function createGroup(name) {
    return apiRequest('/groups', {
        method: 'POST',
        body: JSON.stringify({ name }),
    });
}

export async function createStudent({ firstName, lastName, login, password }) {
    return apiRequest('/students', {
        method: 'POST',
        body: JSON.stringify({ firstName, lastName, login, password }),
    });
}

export async function importStudents(students, { groupIds = [] } = {}) {
    return apiRequest('/students/import', {
        method: 'POST',
        body: JSON.stringify({ students, groupIds }),
    });
}

export async function getStudents() {
    return apiRequest('/students');
}

export async function updateStudent(studentId, { firstName, lastName, login, password }) {
    return apiRequest(`/students/${studentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ firstName, lastName, login, password }),
    });
}

export async function deleteStudent(studentId) {
    return apiRequest(`/students/${studentId}`, {
        method: 'DELETE',
    });
}

export async function addStudentToGroup(groupId, login) {
    return apiRequest(`/groups/${groupId}/students`, {
        method: 'POST',
        body: JSON.stringify({ login }),
    });
}

export async function removeStudentFromGroup(groupId, studentId) {
    return apiRequest(`/groups/${groupId}/students/${studentId}`, {
        method: 'DELETE',
    });
}

export async function deleteGroup(id) {
    return apiRequest(`/groups/${id}`, {
        method: 'DELETE',
    });
}

// ========== CONTESTS ==========

export async function getContests() {
    return apiRequest('/contests');
}

export async function getContest(id) {
    return apiRequest(`/contests/${id}`);
}

export async function createContest(data) {
    return apiRequest('/contests', {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function updateContest(contestId, data) {
    return apiRequest(`/contests/${contestId}`, {
        method: 'PATCH',
        body: JSON.stringify(normalizeContestWindowPayload(data)),
    });
}

export async function cloneContestToGroup(contestId, data) {
    return apiRequest(`/contests/${contestId}/clone`, {
        method: 'POST',
        body: JSON.stringify(normalizeContestWindowPayload(data)),
    });
}

export async function getContestScoreboard(id) {
    return apiRequest(`/contests/${id}/scoreboard`);
}

export async function deleteContest(id) {
    return apiRequest(`/contests/${id}`, {
        method: 'DELETE',
    });
}
