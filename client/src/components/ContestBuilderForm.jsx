import { useEffect, useState } from 'react';

import { createContest, getProblems } from '../api';
import { parseContestDirectory } from '../utils/contestImport';

const INITIAL_FORM = {
    title: '',
    problemIds: [],
    importedProblems: [],
};

function getTotalProblemCount(formData) {
    return formData.problemIds.length + formData.importedProblems.length;
}

export default function ContestBuilderForm({
    onCreated,
    submitLabel = 'Создать контест',
    submittingLabel = 'Создаём контест...',
    showExampleHint = false,
    examplePath = '',
}) {
    const [problems, setProblems] = useState([]);
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [loadingOptions, setLoadingOptions] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [loadError, setLoadError] = useState('');
    const [importWarnings, setImportWarnings] = useState([]);
    const [importError, setImportError] = useState('');
    const [sourceFolderName, setSourceFolderName] = useState('');
    const [directoryInputKey, setDirectoryInputKey] = useState(0);
    const [problemSearch, setProblemSearch] = useState('');

    useEffect(() => {
        let isCancelled = false;

        async function loadOptions() {
            setLoadingOptions(true);
            setLoadError('');

            try {
                const loadedProblems = await getProblems();

                if (isCancelled) {
                    return;
                }

                setProblems(Array.isArray(loadedProblems) ? loadedProblems : []);
                setFormData(INITIAL_FORM);
                setImportWarnings([]);
                setImportError('');
                setSourceFolderName('');
                setProblemSearch('');
                setDirectoryInputKey((previousKey) => previousKey + 1);
            } catch (requestError) {
                if (!isCancelled) {
                    setLoadError(requestError.message);
                }
            } finally {
                if (!isCancelled) {
                    setLoadingOptions(false);
                }
            }
        }

        loadOptions();

        return () => {
            isCancelled = true;
        };
    }, []);

    function handleProblemSelect(problemId) {
        setFormData((previousForm) => {
            const hasProblem = previousForm.problemIds.includes(problemId);

            return {
                ...previousForm,
                problemIds: hasProblem
                    ? previousForm.problemIds.filter((id) => id !== problemId)
                    : [...previousForm.problemIds, problemId],
            };
        });
    }

    async function handleDirectoryImport(event) {
        const files = event.target.files;

        if (!files?.length) {
            return;
        }

        try {
            setImportError('');
            const parsedContest = await parseContestDirectory(files);

            setFormData((previousForm) => ({
                ...previousForm,
                title: previousForm.title.trim() ? previousForm.title : parsedContest.title,
                importedProblems: parsedContest.importedProblems,
            }));
            setImportWarnings(parsedContest.warnings);
            setSourceFolderName(parsedContest.sourceFolderName);
        } catch (parseError) {
            setImportError(parseError.message);
            setImportWarnings([]);
            setSourceFolderName('');
            setFormData((previousForm) => ({
                ...previousForm,
                importedProblems: [],
            }));
        }
    }

    function clearImportedProblems() {
        setFormData((previousForm) => ({
            ...previousForm,
            importedProblems: [],
        }));
        setImportWarnings([]);
        setImportError('');
        setSourceFolderName('');
        setDirectoryInputKey((previousKey) => previousKey + 1);
    }

    async function handleCreateContest(event) {
        event.preventDefault();

        if (!formData.title.trim()) {
            window.alert('Введите название контеста.');
            return;
        }

        if (getTotalProblemCount(formData) === 0) {
            window.alert('Добавьте хотя бы одну задачу: выберите из пула или импортируйте из папки.');
            return;
        }

        try {
            setSubmitting(true);

            const createdContest = await createContest({
                title: formData.title.trim(),
                problemIds: formData.problemIds,
                importedProblems: formData.importedProblems,
            });

            await onCreated?.(createdContest);
        } catch (requestError) {
            window.alert(requestError.message);
        } finally {
            setSubmitting(false);
        }
    }

    const searchValue = problemSearch.trim().toLowerCase();
    const filteredProblems = searchValue
        ? problems.filter((problem) => {
            const normalizedTitle = String(problem.title || '').toLowerCase();
            const normalizedTopic = String(problem.topic || '').toLowerCase();

            return String(problem.id).includes(searchValue)
                || normalizedTitle.includes(searchValue)
                || normalizedTopic.includes(searchValue);
        })
        : problems;
    const totalProblemCount = getTotalProblemCount(formData);
    const importedProblemCount = formData.importedProblems.length;

    if (loadingOptions) {
        return (
            <div className="page-loader contest-builder-surface" style={{ minHeight: '220px' }}>
                <div className="spinner"></div>
                <p>Загрузка данных для контеста...</p>
            </div>
        );
    }

    return (
        <form onSubmit={handleCreateContest} className="create-form contest-create-form contest-builder-surface">
            {loadError && <div className="alert alert-error">{loadError}</div>}

            <p className="contest-create-lead">
                Контест теперь создаётся как самостоятельный шаблон. Позже его можно назначить нужной
                группе со страницы группы, а задачи собрать из общего пула или импортировать из папки.
            </p>

            {showExampleHint && (
                <div className="glass-card contest-example-card">
                    <h3>Проверка на реальном примере</h3>
                    <p>
                        Импорт умеет читать не только простой формат с `statement.md`, но и polygon-style
                        пакет. Для проверки можно выбрать папку <strong>{examplePath || 'backend/problems_example'}</strong>.
                    </p>
                </div>
            )}

            <div className="glass-card contest-flow-card">
                <h3>Как удобнее работать с задачами</h3>
                <div className="contest-flow-grid">
                    <div className="contest-flow-item">
                        <strong>Одна новая задача</strong>
                        <p>Удобнее создать её отдельно в пуле, если вы планируете использовать её повторно.</p>
                    </div>
                    <div className="contest-flow-item">
                        <strong>Готовая папка с пакетом</strong>
                        <p>Импортируйте её прямо в шаблон контеста, а потом назначьте нужной группе.</p>
                    </div>
                    <div className="contest-flow-item">
                        <strong>Быстрая сборка</strong>
                        <p>Выберите уже существующие задачи из пула и соберите контест без повторного создания.</p>
                    </div>
                </div>
            </div>

            <section className="glass-card contest-create-section">
                <div className="contest-create-section-header">
                    <span className="contest-step-badge">Шаг 1</span>
                    <div>
                        <h3>Основа контеста</h3>
                        <p>Задайте название шаблона. Временное окно задаётся позже, когда контест назначается группе.</p>
                    </div>
                </div>

                <div className="contest-input-grid">
                    <div className="form-group" style={{ marginBottom: 0 }}>
                        <label>Название контеста</label>
                        <input
                            type="text"
                            required
                            value={formData.title}
                            onChange={(event) => setFormData((previousForm) => ({
                                ...previousForm,
                                title: event.target.value,
                            }))}
                            placeholder="Например: Подготовка к олимпиаде"
                        />
                    </div>
                </div>

                <p className="text-muted" style={{ margin: 0 }}>
                    Шаблон сохраняется без ограничений по времени. Когда будете назначать его группе, тогда
                    можно будет опционально задать период доступа.
                </p>
            </section>

            <section className="glass-card contest-create-section">
                <div className="contest-create-section-header">
                    <span className="contest-step-badge">Шаг 2</span>
                    <div>
                        <h3>Добавьте задачи</h3>
                        <p>Можно комбинировать оба способа: взять задачи из пула и одновременно импортировать новые из папки.</p>
                    </div>
                </div>

                <div className="contest-subsection">
                    <div className="contest-import-footer">
                        <div>
                            <h3>Импорт пакета задач из папки</h3>
                            <p className="text-muted" style={{ margin: '0.35rem 0 0 0', fontSize: '0.9rem' }}>
                                Поддерживаются и наш простой формат (`statement.*`, `.in/.out`), и polygon-style пакет
                                вроде примера из `backend/problems_example`.
                            </p>
                        </div>
                        {importedProblemCount > 0 && (
                            <button type="button" className="btn btn-secondary" onClick={clearImportedProblems}>
                                Очистить импорт
                            </button>
                        )}
                    </div>

                    <input
                        key={directoryInputKey}
                        className="contest-import-input"
                        type="file"
                        multiple
                        webkitdirectory=""
                        directory=""
                        onChange={handleDirectoryImport}
                    />

                    <p className="text-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                        Простой формат: `Contest/A/meta.json`, `Contest/A/statement.md`, `Contest/A/tests/sample1.in`.
                        Polygon-формат тоже поддержан: `A/statements/russian/problem-properties.json`, `A/tests/01`, `A/tests/01.a`.
                    </p>

                    {sourceFolderName && (
                        <p style={{ margin: 0 }}>
                            Загружена папка: <strong>{sourceFolderName}</strong>. Импортировано задач: <strong>{importedProblemCount}</strong>
                        </p>
                    )}

                    {importError && <div className="alert alert-error">{importError}</div>}

                    {importWarnings.length > 0 && (
                        <div className="alert alert-warning">
                            <strong>Предупреждения импорта:</strong>
                            <ul style={{ margin: '0.5rem 0 0 1.2rem' }}>
                                {importWarnings.map((warning, index) => (
                                    <li key={`${warning}-${index}`}>{warning}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {importedProblemCount > 0 && (
                        <div className="contest-imported-list">
                            {formData.importedProblems.map((problem, index) => (
                                <div key={`${problem.title}-${index}`} className="contest-imported-item">
                                    <div className="contest-imported-item-header">
                                        <strong>{index + 1}. {problem.title}</strong>
                                        <span className="text-muted" style={{ fontSize: '0.9rem' }}>
                                            {problem.tests.length} тест(ов), {problem.difficulty}, {problem.timeLimit} мс / {problem.memoryLimit} МБ
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                <div className="contest-subsection">
                    <div className="contest-problem-toolbar">
                        <div>
                            <h3>Готовые задачи из пула</h3>
                            <p className="text-muted" style={{ margin: '0.35rem 0 0 0', fontSize: '0.9rem' }}>
                                Выбрано: {formData.problemIds.length}. Этот блок отвечает именно за переиспользование уже созданных задач.
                            </p>
                        </div>

                        <div className="contest-problem-search">
                            <div className="form-group">
                                <label htmlFor="contest-problem-search">Поиск по пулу</label>
                                <input
                                    id="contest-problem-search"
                                    type="text"
                                    value={problemSearch}
                                    onChange={(event) => setProblemSearch(event.target.value)}
                                    placeholder="Название, id или тема"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="contest-problems-selector">
                        {filteredProblems.map((problem) => (
                            <label key={problem.id} className="contest-problem-option">
                                <input
                                    type="checkbox"
                                    checked={formData.problemIds.includes(problem.id)}
                                    onChange={() => handleProblemSelect(problem.id)}
                                />
                                <span className="contest-problem-option-content">
                                    <span className="contest-problem-option-title">#{problem.id} {problem.title}</span>
                                    <span className="contest-problem-option-meta">
                                        <span>{problem.difficulty || 'medium'}</span>
                                        <span>{problem.timeLimit} мс</span>
                                        <span>{problem.memoryLimit} МБ</span>
                                        {problem.topic && <span>{problem.topic}</span>}
                                    </span>
                                </span>
                            </label>
                        ))}

                        {problems.length === 0 && (
                            <p className="contest-empty-state">В общем пуле пока нет доступных задач.</p>
                        )}

                        {problems.length > 0 && filteredProblems.length === 0 && (
                            <p className="contest-empty-state">По текущему поиску задачи не найдены.</p>
                        )}
                    </div>
                </div>
            </section>

            <section className="glass-card contest-summary-card">
                <div className="contest-create-section-header">
                    <span className="contest-step-badge">Шаг 3</span>
                    <div>
                        <h3>Проверьте итоговый сценарий</h3>
                        <p>Здесь видно, что попадёт в шаблон сейчас и что сохранится для последующего назначения группе.</p>
                    </div>
                </div>

                <div className="contest-summary-list">
                    <div className="contest-summary-row">
                        <span>Всего задач в новом контесте</span>
                        <strong>{totalProblemCount}</strong>
                    </div>
                    <div className="contest-summary-row">
                        <span>Из общего пула</span>
                        <span>{formData.problemIds.length}</span>
                    </div>
                    <div className="contest-summary-row">
                        <span>Новых по импорту</span>
                        <span>{importedProblemCount}</span>
                    </div>
                </div>

                <p className="text-muted" style={{ margin: 0 }}>
                    Контест создаётся без привязки к конкретной группе. После сохранения его можно назначить
                    нужной группе отдельно.
                </p>
            </section>

            <p className="text-muted" style={{ margin: '0 0 1rem 0' }}>
                Imported contest problems are removed together with that contest. Reused pool problems stay available.
            </p>

            <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || loadingOptions}
                style={{ width: '100%' }}
            >
                {submitting ? submittingLabel : submitLabel}
            </button>
        </form>
    );
}
