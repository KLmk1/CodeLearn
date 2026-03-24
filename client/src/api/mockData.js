/**
 * Mock data for development without backend
 * All data stored in localStorage for persistence between page reloads
 */

export const TOPICS = {
    math: { text: 'Математика', emoji: '🔢' },
    strings: { text: 'Строки', emoji: '📝' },
    arrays: { text: 'Массивы', emoji: '📊' },
    sorting: { text: 'Сортировка', emoji: '🔄' },
    dp: { text: 'Динамика', emoji: '🧩' },
    graphs: { text: 'Графы', emoji: '🌐' },
    other: { text: 'Другое', emoji: '📌' },
};

const DEFAULT_PROBLEMS = [
    {
        id: 1,
        title: 'Сумма двух чисел',
        statement: 'Даны два целых числа A и B. Выведите их сумму.\n\n### Формат входных данных\nДва целых числа A и B (-10⁹ ≤ A, B ≤ 10⁹), каждое на отдельной строке.\n\n### Формат выходных данных\nОдно целое число — сумма A и B.',
        timeLimit: 1000,
        memoryLimit: 256,
        difficulty: 'easy',
        topic: 'math',
        authorId: 1,
        createdAt: '2026-02-20T10:00:00Z',
        tests: [
            { input: '2\n3', output: '5', isSample: true },
            { input: '-1\n1', output: '0', isSample: true },
            { input: '1000000000\n1000000000', output: '2000000000', isSample: false },
        ],
    },
    {
        id: 2,
        title: 'Чётное или нечётное',
        statement: 'Дано целое число N. Определите, является ли оно чётным или нечётным.\n\n### Формат входных данных\nОдно целое число N (1 ≤ N ≤ 10⁹).\n\n### Формат выходных данных\nВыведите "Even" если число чётное, "Odd" если нечётное.',
        timeLimit: 1000,
        memoryLimit: 256,
        difficulty: 'easy',
        topic: 'math',
        authorId: 1,
        createdAt: '2026-02-20T11:00:00Z',
        tests: [
            { input: '4', output: 'Even', isSample: true },
            { input: '7', output: 'Odd', isSample: true },
            { input: '1000000000', output: 'Even', isSample: false },
        ],
    },
    {
        id: 3,
        title: 'Разворот строки',
        statement: 'Дана строка S. Выведите её в обратном порядке.\n\n### Формат входных данных\nОдна строка S (1 ≤ |S| ≤ 10⁵), состоящая из латинских букв.\n\n### Формат выходных данных\nСтрока S, записанная задом наперёд.',
        timeLimit: 1000,
        memoryLimit: 256,
        difficulty: 'easy',
        topic: 'strings',
        authorId: 1,
        createdAt: '2026-02-21T09:00:00Z',
        tests: [
            { input: 'hello', output: 'olleh', isSample: true },
            { input: 'a', output: 'a', isSample: true },
            { input: 'abcdef', output: 'fedcba', isSample: false },
        ],
    },
    {
        id: 4,
        title: 'Факториал числа',
        statement: 'Дано натуральное число N. Вычислите N! (факториал).\n\n### Формат входных данных\nОдно целое число N (0 ≤ N ≤ 20).\n\n### Формат выходных данных\nОдно число — N!.',
        timeLimit: 1000,
        memoryLimit: 256,
        difficulty: 'medium',
        topic: 'math',
        authorId: 1,
        createdAt: '2026-02-21T10:00:00Z',
        tests: [
            { input: '5', output: '120', isSample: true },
            { input: '0', output: '1', isSample: true },
            { input: '10', output: '3628800', isSample: false },
        ],
    },
    {
        id: 5,
        title: 'Числа Фибоначчи',
        statement: 'Дано натуральное число N. Выведите N-е число Фибоначчи.\n\nПоследовательность Фибоначчи: F(0)=0, F(1)=1, F(n) = F(n-1) + F(n-2).\n\n### Формат входных данных\nОдно целое число N (0 ≤ N ≤ 45).\n\n### Формат выходных данных\nОдно число — N-е число Фибоначчи.',
        timeLimit: 2000,
        memoryLimit: 256,
        difficulty: 'medium',
        topic: 'dp',
        authorId: 1,
        createdAt: '2026-02-22T08:00:00Z',
        tests: [
            { input: '6', output: '8', isSample: true },
            { input: '0', output: '0', isSample: true },
            { input: '10', output: '55', isSample: false },
        ],
    },
    {
        id: 6,
        title: 'Сортировка массива',
        statement: 'Дан массив из N целых чисел. Отсортируйте его по возрастанию.\n\n### Формат входных данных\nПервая строка — число N (1 ≤ N ≤ 10⁵).\nВторая строка — N целых чисел через пробел.\n\n### Формат выходных данных\nN чисел через пробел в порядке возрастания.',
        timeLimit: 2000,
        memoryLimit: 256,
        difficulty: 'hard',
        topic: 'sorting',
        authorId: 1,
        createdAt: '2026-02-22T12:00:00Z',
        tests: [
            { input: '5\n3 1 4 1 5', output: '1 1 3 4 5', isSample: true },
            { input: '1\n42', output: '42', isSample: true },
            { input: '3\n-1 0 1', output: '-1 0 1', isSample: false },
        ],
    },
];

const DEFAULT_USERS = [
    {
        id: 5,
        email: 'admin@test.com',
        name: 'Администратор Сайта',
        password: 'admin',
        role: 'admin',
        createdAt: '2026-02-15T08:00:00Z',
    },
    {
        id: 1,
        email: 'teacher@test.com',
        name: 'Иван Петрович',
        password: 'teacher123',
        role: 'teacher',
        createdAt: '2026-02-15T08:00:00Z',
    },
    {
        id: 2,
        email: 'student@test.com',
        name: 'Алексей Смирнов',
        password: 'student123',
        role: 'student',
        teacherId: 1,
        createdAt: '2026-02-16T09:00:00Z',
    },
    {
        id: 3,
        email: 'maria@test.com',
        name: 'Мария Иванова',
        password: 'student123',
        role: 'student',
        teacherId: 1,
        createdAt: '2026-02-17T10:00:00Z',
    },
    {
        id: 4,
        email: 'dmitry@test.com',
        name: 'Дмитрий Козлов',
        password: 'student123',
        role: 'student',
        teacherId: 1,
        createdAt: '2026-02-18T11:00:00Z',
    },
];

const STATUS_LIST = ['OK', 'WA', 'TLE', 'RE', 'CE', 'ML', 'Pending'];

const DEFAULT_SUBMISSIONS = [
    {
        id: 1,
        problemId: 1,
        userId: 2,
        language: 'python',
        code: 'a = int(input())\nb = int(input())\nprint(a + b)',
        status: 'OK',
        createdAt: '2026-02-22T14:00:00Z',
    },
    {
        id: 2,
        problemId: 2,
        userId: 2,
        language: 'python',
        code: 'n = int(input())\nprint("Even" if n % 2 == 0 else "Odd")',
        status: 'OK',
        createdAt: '2026-02-22T14:30:00Z',
    },
    {
        id: 3,
        problemId: 3,
        userId: 2,
        language: 'cpp',
        code: '#include <iostream>\nusing namespace std;\nint main() { string s; cin >> s; for(int i=s.size()-1;i>=0;i--) cout<<s[i]; }',
        status: 'WA',
        createdAt: '2026-02-22T15:00:00Z',
    },
    {
        id: 4,
        problemId: 4,
        userId: 2,
        language: 'python',
        code: 'import math\nn = int(input())\nprint(math.factorial(n))',
        status: 'OK',
        createdAt: '2026-02-23T10:00:00Z',
    },
    // Submissions from Maria
    {
        id: 5,
        problemId: 1,
        userId: 3,
        language: 'python',
        code: 'a = int(input())\nb = int(input())\nprint(a + b)',
        status: 'OK',
        createdAt: '2026-02-22T16:00:00Z',
    },
    {
        id: 6,
        problemId: 2,
        userId: 3,
        language: 'python',
        code: 'n = int(input())\nif n % 2 == 0:\n    print("Even")\nelse:\n    print("Odd")',
        status: 'OK',
        createdAt: '2026-02-22T17:00:00Z',
    },
    {
        id: 7,
        problemId: 5,
        userId: 3,
        language: 'python',
        code: 'def fib(n):\n    if n <= 1: return n\n    return fib(n-1) + fib(n-2)\nprint(fib(int(input())))',
        status: 'TLE',
        createdAt: '2026-02-23T09:00:00Z',
    },
    // Submissions from Dmitry
    {
        id: 8,
        problemId: 1,
        userId: 4,
        language: 'cpp',
        code: '#include <iostream>\nusing namespace std;\nint main() { int a, b; cin >> a >> b; cout << a + b; }',
        status: 'OK',
        createdAt: '2026-02-22T18:00:00Z',
    },
    {
        id: 9,
        problemId: 3,
        userId: 4,
        language: 'cpp',
        code: '#include <iostream>\n#include <algorithm>\nusing namespace std;\nint main() { string s; cin >> s; reverse(s.begin(), s.end()); cout << s; }',
        status: 'OK',
        createdAt: '2026-02-23T11:00:00Z',
    },
    {
        id: 10,
        problemId: 4,
        userId: 4,
        language: 'python',
        code: 'n = int(input())\nresult = 1\nfor i in range(1, n+1): result *= i\nprint(result)',
        status: 'WA',
        createdAt: '2026-02-23T12:00:00Z',
    },
];

const DEFAULT_GROUPS = [
    {
        id: 1,
        name: 'Группа 11-А',
        teacherId: 1,
        studentIds: [2, 3],
        createdAt: '2026-02-20T10:00:00Z',
    },
    {
        id: 2,
        name: 'Кружок программирования',
        teacherId: 1,
        studentIds: [2, 3, 4],
        createdAt: '2026-02-21T09:00:00Z',
    },
];

const DEFAULT_CONTESTS = [
    {
        id: 1,
        title: 'Первый контест (Вводный)',
        teacherId: 1,
        groupId: 1,
        problemIds: [1, 2],
        createdAt: '2026-02-25T10:00:00Z',
    },
];

function migrateMockUsersTeacherIds() {
    const users = getMockData('users');
    const groups = getMockData('groups');

    if (!users.length || !groups.length) {
        return;
    }

    let hasChanges = false;
    const teacherIdsByStudent = new Map();

    groups.forEach((group) => {
        (group.studentIds || []).forEach((studentId) => {
            const teacherIds = teacherIdsByStudent.get(studentId) || new Set();
            teacherIds.add(group.teacherId);
            teacherIdsByStudent.set(studentId, teacherIds);
        });
    });

    const migratedUsers = users.map((user) => {
        if (user.role !== 'student' || user.teacherId) {
            return user;
        }

        const teacherIds = [...(teacherIdsByStudent.get(user.id) || [])];

        if (teacherIds.length !== 1) {
            return user;
        }

        hasChanges = true;
        return {
            ...user,
            teacherId: teacherIds[0],
        };
    });

    if (hasChanges) {
        setMockData('users', migratedUsers);
    }
}

export function initMockData() {
    if (!localStorage.getItem('mock_problems')) {
        localStorage.setItem('mock_problems', JSON.stringify(DEFAULT_PROBLEMS));
    }
    if (!localStorage.getItem('mock_users')) {
        localStorage.setItem('mock_users', JSON.stringify(DEFAULT_USERS));
    }
    if (!localStorage.getItem('mock_submissions')) {
        localStorage.setItem('mock_submissions', JSON.stringify(DEFAULT_SUBMISSIONS));
    }
    if (!localStorage.getItem('mock_groups')) {
        localStorage.setItem('mock_groups', JSON.stringify(DEFAULT_GROUPS));
    }
    if (!localStorage.getItem('mock_contests')) {
        localStorage.setItem('mock_contests', JSON.stringify(DEFAULT_CONTESTS));
    }

    migrateMockUsersTeacherIds();
}

export function getMockData(key) {
    const data = localStorage.getItem(`mock_${key}`);
    return data ? JSON.parse(data) : [];
}

export function setMockData(key, data) {
    localStorage.setItem(`mock_${key}`, JSON.stringify(data));
}

export { STATUS_LIST };
