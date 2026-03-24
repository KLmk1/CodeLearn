const REQUIRED_COLUMNS = {
    firstName: ['имя', 'firstname', 'first name', 'name'],
    lastName: ['фамилия', 'lastname', 'last name', 'surname'],
    login: ['логин', 'login', 'email'],
    password: ['пароль', 'password', 'pass'],
};

const TEMPLATE_HEADERS = ['имя', 'фамилия', 'логин', 'пароль'];

const TEMPLATE_ROWS = [
    ['Иван', 'Петров', 'ivan-7a', 'school2026'],
    ['Мария', 'Смирнова', 'maria-7a', 'school2026'],
];

function normalizeHeader(value) {
    return String(value || '')
        .trim()
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .replace(/[._-]+/g, '');
}

function findHeaderKey(headers, aliases) {
    const aliasSet = new Set(aliases.map(normalizeHeader));
    return headers.find((header) => aliasSet.has(normalizeHeader(header))) || null;
}

function resolveColumnMap(headers) {
    const columnMap = {
        firstName: findHeaderKey(headers, REQUIRED_COLUMNS.firstName),
        lastName: findHeaderKey(headers, REQUIRED_COLUMNS.lastName),
        login: findHeaderKey(headers, REQUIRED_COLUMNS.login),
        password: findHeaderKey(headers, REQUIRED_COLUMNS.password),
    };

    const missingColumns = Object.entries(columnMap)
        .filter(([, value]) => !value)
        .map(([key]) => key);

    if (missingColumns.length > 0) {
        throw new Error('Excel-файл должен содержать колонки: имя, фамилия, логин, пароль.');
    }

    return columnMap;
}

function getCellValue(row, columnName) {
    return String(row?.[columnName] ?? '').trim();
}

function isEmptyStudentRow(student) {
    return !student.firstName && !student.lastName && !student.login && !student.password;
}

export async function downloadStudentsExcelTemplate() {
    const XLSX = await import('xlsx');
    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.aoa_to_sheet([TEMPLATE_HEADERS, ...TEMPLATE_ROWS]);

    worksheet['!cols'] = [
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
        { wch: 18 },
    ];

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Ученики');
    XLSX.writeFile(workbook, 'primer-importa-uchenikov.xlsx');
}

export async function parseStudentsExcelFile(file) {
    if (!file) {
        throw new Error('Файл не выбран.');
    }

    const XLSX = await import('xlsx');
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(buffer, { type: 'array' });
    const sheetName = workbook.SheetNames[0];

    if (!sheetName) {
        throw new Error('В Excel-файле не найдено ни одного листа.');
    }

    const worksheet = workbook.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(worksheet, {
        defval: '',
        raw: false,
    });

    if (!rows.length) {
        throw new Error('Файл пустой или не содержит строк с данными.');
    }

    const columnMap = resolveColumnMap(Object.keys(rows[0] || {}));
    const students = rows
        .map((row, index) => ({
            rowNumber: index + 2,
            firstName: getCellValue(row, columnMap.firstName),
            lastName: getCellValue(row, columnMap.lastName),
            login: getCellValue(row, columnMap.login),
            password: getCellValue(row, columnMap.password),
        }))
        .filter((student) => !isEmptyStudentRow(student));

    if (!students.length) {
        throw new Error('В файле не найдено ни одной строки с учениками.');
    }

    return {
        sheetName,
        students,
    };
}
