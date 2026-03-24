const STATEMENT_FILE_NAMES = new Set([
    'statement.md',
    'statement.txt',
    'problem.md',
    'problem.txt',
    'readme.md',
    'readme.txt',
]);

const META_FILE_NAME = 'meta.json';
const INPUT_EXTENSIONS = new Set(['.in', '.input']);
const OUTPUT_EXTENSIONS = new Set(['.out', '.output']);
const SAMPLE_MARKERS = ['sample', 'samples', 'example', 'examples'];
const ALLOWED_DIFFICULTIES = new Set(['easy', 'medium', 'hard']);

function normalizePath(value) {
    return String(value || '').replace(/\\/g, '/');
}

function normalizeText(value) {
    return String(value || '').replace(/\r\n/g, '\n').trim();
}

function splitRelativePath(file) {
    const rawPath = normalizePath(file.webkitRelativePath || file.name);
    return rawPath.split('/').filter(Boolean);
}

function splitPath(value) {
    return normalizePath(value).split('/').filter(Boolean);
}

function getFileName(path) {
    const normalizedPath = normalizePath(path);
    const parts = normalizedPath.split('/');
    return parts[parts.length - 1] || '';
}

function getExtension(path) {
    const fileName = getFileName(path);
    const dotIndex = fileName.lastIndexOf('.');
    return dotIndex >= 0 ? fileName.slice(dotIndex).toLowerCase() : '';
}

function stripExtension(path) {
    const fileName = getFileName(path);
    const extension = getExtension(fileName);
    return extension ? normalizePath(path).slice(0, -extension.length) : normalizePath(path);
}

function naturalCompare(left, right) {
    return left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
}

function isStatementFile(path) {
    const fileName = getFileName(path).toLowerCase();
    return STATEMENT_FILE_NAMES.has(fileName)
        || fileName.startsWith('statement.')
        || fileName.startsWith('problem.')
        || fileName.startsWith('readme.');
}

function looksLikeSample(path) {
    const normalizedPath = normalizePath(path).toLowerCase();
    return SAMPLE_MARKERS.some((marker) => normalizedPath.includes(marker));
}

function extractMarkdownTitle(statement) {
    const lines = String(statement || '').split(/\r?\n/);

    for (const line of lines) {
        const match = line.trim().match(/^#\s+(.+)$/);
        if (match) {
            return match[1].trim();
        }
    }

    return null;
}

function normalizeDifficulty(value) {
    const normalizedValue = String(value || '').trim().toLowerCase();
    return ALLOWED_DIFFICULTIES.has(normalizedValue) ? normalizedValue : 'medium';
}

function parsePositiveInteger(value, fallback) {
    const parsedValue = Number.parseInt(value, 10);
    return Number.isSafeInteger(parsedValue) && parsedValue > 0 ? parsedValue : fallback;
}

function normalizeTopic(value) {
    if (typeof value !== 'string') {
        return null;
    }

    const normalizedValue = value.trim();
    return normalizedValue === '' ? null : normalizedValue;
}

async function readJson(file, label) {
    try {
        return JSON.parse(await file.text());
    } catch {
        throw new Error(`Не удалось прочитать ${label} как JSON`);
    }
}

function buildProblemGroups(files) {
    const groupedProblems = new Map();
    let rootFolderName = null;
    let contestMetaFile = null;
    const warnings = [];

    for (const file of files) {
        const segments = splitRelativePath(file);

        if (!segments.length) {
            continue;
        }

        if (!rootFolderName) {
            rootFolderName = segments[0];
        }

        if (segments.length === 2 && segments[1].toLowerCase() === 'contest.json') {
            contestMetaFile = file;
            continue;
        }

        if (segments.length < 3) {
            warnings.push(`Файл ${segments.join('/')} пропущен: задачи должны лежать в отдельных подпапках.`);
            continue;
        }

        const problemFolder = segments[1];
        const relativePath = segments.slice(2).join('/');
        const existingEntries = groupedProblems.get(problemFolder) ?? [];
        existingEntries.push({
            file,
            relativePath,
        });
        groupedProblems.set(problemFolder, existingEntries);
    }

    return {
        rootFolderName,
        contestMetaFile,
        groupedProblems,
        warnings,
    };
}

async function parseContestMeta(file) {
    if (!file) {
        return {
            title: null,
            startsAt: null,
            endsAt: null,
            warnings: [],
        };
    }

    const payload = await readJson(file, 'contest.json');
    const warnings = [];

    const title = typeof payload.title === 'string' && payload.title.trim()
        ? payload.title.trim()
        : null;
    const startsAt = typeof payload.startsAt === 'string' && payload.startsAt.trim()
        ? payload.startsAt.trim()
        : null;
    const endsAt = typeof payload.endsAt === 'string' && payload.endsAt.trim()
        ? payload.endsAt.trim()
        : null;

    if (payload.title !== undefined && title === null) {
        warnings.push('Поле title в contest.json проигнорировано: ожидается непустая строка.');
    }

    return {
        title,
        startsAt,
        endsAt,
        warnings,
    };
}

function findEntry(entries, matcher) {
    return entries.find((entry) => matcher(normalizePath(entry.relativePath).toLowerCase()));
}

function findEntries(entries, matcher) {
    return entries.filter((entry) => matcher(normalizePath(entry.relativePath).toLowerCase()));
}

function parseMemoryLimit(value, fallback = 256) {
    const parsedValue = parsePositiveInteger(value, fallback);

    if (parsedValue > 4096) {
        return Math.max(1, Math.round(parsedValue / (1024 * 1024)));
    }

    return parsedValue;
}

function pushStatementSection(target, heading, body) {
    const normalizedBody = normalizeText(body);

    if (!normalizedBody) {
        return;
    }

    target.push(`## ${heading}\n${normalizedBody}`);
}

function buildPolygonStatement(problemFolder, properties, fallbackSections = {}) {
    const rawTitle = normalizeText(properties?.name || fallbackSections.name || problemFolder);
    const sections = [`# ${rawTitle}`];

    const legend = normalizeText(properties?.legend || fallbackSections.legend);
    if (legend) {
        sections.push(legend);
    }

    pushStatementSection(sections, 'Формат ввода', properties?.input || fallbackSections.input);
    pushStatementSection(sections, 'Формат вывода', properties?.output || fallbackSections.output);
    pushStatementSection(sections, 'Примечание', properties?.notes || fallbackSections.notes);
    pushStatementSection(sections, 'Разбор', properties?.tutorial || fallbackSections.tutorial);

    return sections.join('\n\n').trim();
}

async function readFallbackStatementSections(entries) {
    const nameEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/name.tex'));
    const legendEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/legend.tex'));
    const inputEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/input.tex'));
    const outputEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/output.tex'));
    const notesEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/notes.tex'));
    const tutorialEntry = findEntry(entries, (path) => path.endsWith('statement-sections/russian/tutorial.tex'));

    const sources = [
        ['name', nameEntry],
        ['legend', legendEntry],
        ['input', inputEntry],
        ['output', outputEntry],
        ['notes', notesEntry],
        ['tutorial', tutorialEntry],
    ];

    const values = await Promise.all(
        sources.map(async ([key, entry]) => [key, entry ? normalizeText(await entry.file.text()) : '']),
    );

    return Object.fromEntries(values);
}

function buildUniqueTestKey(input, output, isSample) {
    return `${isSample ? 'sample' : 'hidden'}::${normalizeText(input)}::${normalizeText(output)}`;
}

function createTestRecord(input, output, isSample) {
    return {
        input: normalizeText(input),
        output: normalizeText(output),
        isSample: Boolean(isSample),
    };
}

async function collectConventionTests(entries, warnings, problemFolder) {
    const inputFiles = new Map();
    const outputFiles = new Map();

    for (const entry of entries) {
        const extension = getExtension(entry.relativePath);
        const normalizedBaseName = stripExtension(entry.relativePath).toLowerCase();

        if (INPUT_EXTENSIONS.has(extension)) {
            inputFiles.set(normalizedBaseName, entry);
            continue;
        }

        if (OUTPUT_EXTENSIONS.has(extension)) {
            outputFiles.set(normalizedBaseName, entry);
        }
    }

    const testKeys = [...new Set([...inputFiles.keys(), ...outputFiles.keys()])].sort(naturalCompare);
    const tests = [];

    for (const testKey of testKeys) {
        const inputEntry = inputFiles.get(testKey);
        const outputEntry = outputFiles.get(testKey);

        if (!inputEntry || !outputEntry) {
            warnings.push(
                `В задаче "${problemFolder}" пропущена пара для теста "${testKey}": нужны и входной, и выходной файл.`,
            );
            continue;
        }

        const [input, output] = await Promise.all([
            inputEntry.file.text(),
            outputEntry.file.text(),
        ]);

        tests.push(createTestRecord(
            input,
            output,
            looksLikeSample(inputEntry.relativePath) || looksLikeSample(outputEntry.relativePath),
        ));
    }

    return tests;
}

function isPolygonInputEntry(relativePath) {
    const parts = splitPath(relativePath);
    if (!parts.length) {
        return false;
    }

    const fileName = getFileName(relativePath);
    const hasExtension = getExtension(relativePath) !== '';

    if (hasExtension) {
        return false;
    }

    if (!/^\d+$/.test(fileName)) {
        return false;
    }

    return parts[0].toLowerCase() === 'tests' || /^\d+$/.test(parts[0]);
}

function isPolygonOutputEntry(relativePath) {
    const parts = splitPath(relativePath);
    if (!parts.length) {
        return false;
    }

    const fileName = getFileName(relativePath);
    const extension = getExtension(relativePath);

    if (extension !== '.a') {
        return false;
    }

    const fileBaseName = fileName.slice(0, -extension.length);
    if (!/^\d+$/.test(fileBaseName)) {
        return false;
    }

    return parts[0].toLowerCase() === 'tests' || /^\d+$/.test(parts[0]);
}

async function collectPolygonTests(entries, warnings, problemFolder) {
    const inputFiles = new Map();
    const outputFiles = new Map();

    for (const entry of entries) {
        const normalizedPath = normalizePath(entry.relativePath);

        if (isPolygonInputEntry(normalizedPath)) {
            inputFiles.set(normalizedPath.toLowerCase(), entry);
            continue;
        }

        if (isPolygonOutputEntry(normalizedPath)) {
            outputFiles.set(stripExtension(normalizedPath).toLowerCase(), entry);
        }
    }

    const testKeys = [...new Set([...inputFiles.keys(), ...outputFiles.keys()])].sort(naturalCompare);
    const tests = [];

    for (const testKey of testKeys) {
        const inputEntry = inputFiles.get(testKey);
        const outputEntry = outputFiles.get(testKey);

        if (!inputEntry || !outputEntry) {
            warnings.push(
                `В задаче "${problemFolder}" пропущена пара polygon-теста "${testKey}": нужны и вход, и ответ.`,
            );
            continue;
        }

        const [input, output] = await Promise.all([
            inputEntry.file.text(),
            outputEntry.file.text(),
        ]);

        tests.push(createTestRecord(input, output, false));
    }

    return tests;
}

function appendUniqueTests(target, source, seen) {
    for (const test of source) {
        const key = buildUniqueTestKey(test.input, test.output, test.isSample);

        if (seen.has(key)) {
            continue;
        }

        seen.add(key);
        target.push(test);
    }
}

async function parsePolygonProblem(entries, problemFolder) {
    const propertiesEntry = findEntry(entries, (path) => path.endsWith('statements/russian/problem-properties.json'));

    if (!propertiesEntry) {
        return null;
    }

    const properties = await readJson(propertiesEntry.file, `${problemFolder}/problem-properties.json`);
    const fallbackSections = await readFallbackStatementSections(entries);
    const tests = [];
    const warnings = [];
    const seenTests = new Set();

    const sampleTests = Array.isArray(properties.sampleTests) ? properties.sampleTests : [];
    appendUniqueTests(
        tests,
        sampleTests
            .filter((sampleTest) => sampleTest && typeof sampleTest === 'object')
            .map((sampleTest) => createTestRecord(sampleTest.input, sampleTest.output, true)),
        seenTests,
    );

    appendUniqueTests(tests, await collectConventionTests(entries, warnings, problemFolder), seenTests);
    appendUniqueTests(tests, await collectPolygonTests(entries, warnings, problemFolder), seenTests);

    return {
        warnings,
        problem: {
            title: normalizeText(properties.name || fallbackSections.name || problemFolder) || problemFolder,
            statement: buildPolygonStatement(problemFolder, properties, fallbackSections),
            timeLimit: parsePositiveInteger(properties.timeLimit, 1000),
            memoryLimit: parseMemoryLimit(properties.memoryLimit, 256),
            difficulty: normalizeDifficulty(properties.difficulty),
            topic: normalizeTopic(properties.topic),
            tests,
        },
    };
}

async function parseSimpleProblem(entries, problemFolder) {
    const warnings = [];
    const sortedEntries = [...entries].sort((left, right) => naturalCompare(left.relativePath, right.relativePath));
    const metaEntry = sortedEntries.find((entry) => entry.relativePath.toLowerCase() === META_FILE_NAME);
    const statementEntry = sortedEntries.find((entry) => isStatementFile(entry.relativePath));

    const meta = metaEntry ? await readJson(metaEntry.file, `${problemFolder}/meta.json`) : {};
    const statement = statementEntry ? normalizeText(await statementEntry.file.text()) : '';

    if (!statement) {
        throw new Error(`В задаче "${problemFolder}" не найдено условие. Добавьте statement.md, problem.md или README.md.`);
    }

    const tests = await collectConventionTests(sortedEntries, warnings, problemFolder);

    if (!tests.length) {
        throw new Error(`В задаче "${problemFolder}" не найдено ни одной пары тестов .in/.out.`);
    }

    const extractedTitle = extractMarkdownTitle(statement);
    const title = typeof meta.title === 'string' && meta.title.trim()
        ? meta.title.trim()
        : extractedTitle || problemFolder;

    return {
        warnings,
        problem: {
            title,
            statement,
            timeLimit: parsePositiveInteger(meta.timeLimit ?? meta.timeLimitMs, 1000),
            memoryLimit: parsePositiveInteger(meta.memoryLimit ?? meta.memoryLimitMb, 256),
            difficulty: normalizeDifficulty(meta.difficulty),
            topic: normalizeTopic(meta.topic),
            tests,
        },
    };
}

async function parseProblem(problemFolder, entries) {
    const polygonProblem = await parsePolygonProblem(entries, problemFolder);
    const parsedProblem = polygonProblem || await parseSimpleProblem(entries, problemFolder);

    if (!parsedProblem.problem.tests.length) {
        throw new Error(`В задаче "${problemFolder}" не найдено ни одного теста.`);
    }

    if (!parsedProblem.problem.tests.some((test) => test.isSample)) {
        parsedProblem.problem.tests[0].isSample = true;
    }

    return parsedProblem;
}

export async function parseContestDirectory(fileList) {
    const files = Array.from(fileList || []);

    if (!files.length) {
        throw new Error('Выберите папку контеста.');
    }

    const { rootFolderName, contestMetaFile, groupedProblems, warnings: rootWarnings } = buildProblemGroups(files);

    if (!groupedProblems.size) {
        throw new Error('Не удалось найти папки задач внутри выбранного контеста.');
    }

    const contestMeta = await parseContestMeta(contestMetaFile);
    const warnings = [...rootWarnings, ...contestMeta.warnings];
    const importedProblems = [];

    const problemFolders = [...groupedProblems.keys()].sort(naturalCompare);

    for (const problemFolder of problemFolders) {
        const parsedProblem = await parseProblem(problemFolder, groupedProblems.get(problemFolder));
        importedProblems.push(parsedProblem.problem);
        warnings.push(...parsedProblem.warnings);
    }

    return {
        title: contestMeta.title || rootFolderName || 'Новый контест',
        startsAt: contestMeta.startsAt,
        endsAt: contestMeta.endsAt,
        importedProblems,
        warnings,
        sourceFolderName: rootFolderName || 'contest',
    };
}
