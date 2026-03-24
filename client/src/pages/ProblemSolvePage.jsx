import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

import { getProblem, getProblemSubmissions, getSubmission, submitSolution } from '../api';
import { useAuth } from '../context/AuthContext';

const POLLING_INTERVAL_MS = 2000;

const LANGUAGES = [
    { value: 'python', label: 'Python', ext: python },
    { value: 'cpp', label: 'C++', ext: cpp },
    { value: 'javascript', label: 'JavaScript', ext: javascript },
];

const TEMPLATES = {
    python: '# Ваше решение на Python\nimport sys\n\ndef solve():\n    data = input()\n    print(data)\n\nsolve()\n',
    cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n    int n;\n    cin >> n;\n    cout << n << endl;\n    return 0;\n}\n',
    javascript: 'process.stdin.resume();\nprocess.stdin.setEncoding("utf8");\n\nlet input = "";\nprocess.stdin.on("data", (d) => { input += d; });\nprocess.stdin.on("end", () => {\n    const lines = input.trim().split("\\n");\n    // решение здесь\n    console.log(lines[0]);\n});\n',
};

function getStatusInfo(status) {
    const map = {
        OK: { label: 'Принято', className: 'status-ok' },
        WA: { label: 'Неверный ответ', className: 'status-wa' },
        TLE: { label: 'Превышение времени', className: 'status-tle' },
        RE: { label: 'Ошибка выполнения', className: 'status-re' },
        CE: { label: 'Ошибка компиляции', className: 'status-ce' },
        ML: { label: 'Превышение памяти', className: 'status-ml' },
        Pending: { label: 'Проверяется...', className: 'status-pending' },
    };

    return map[status] || { label: status, className: '' };
}

function getBackLink(contestContext, user, contestId) {
    if (contestContext?.contestId || contestId) {
        return {
            to: `/contests/${contestContext?.contestId || contestId}`,
            label: '← Назад к заданию',
        };
    }

    return {
        to: user?.role === 'student' ? '/contests' : '/problems',
        label: '← Назад',
    };
}

function getContestBanner(contestContext) {
    if (!contestContext) {
        return null;
    }

    if (contestContext.contestStatus === 'scheduled') {
        return 'Задание еще не началось.';
    }

    if (contestContext.contestStatus === 'finished') {
        return 'Задание завершено. Можно просматривать задачу и историю, но новые отправки закрыты.';
    }

    return `Работаем внутри задания: ${contestContext.contestTitle}.`;
}

export default function ProblemSolvePage() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const contestId = searchParams.get('contestId') || '';
    const { user } = useAuth();

    const [problem, setProblem] = useState(null);
    const [history, setHistory] = useState([]);
    const [contestContext, setContestContext] = useState(null);
    const [language, setLanguage] = useState(() => localStorage.getItem(`lang_${id}`) || 'python');
    const [code, setCode] = useState(() => {
        const savedLang = localStorage.getItem(`lang_${id}`) || 'python';
        return localStorage.getItem(`code_${id}_${savedLang}`) || TEMPLATES[savedLang];
    });
    const [submitting, setSubmitting] = useState(false);
    const [submission, setSubmission] = useState(null);
    const [selectedSubmission, setSelectedSubmission] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const pollingRef = useRef(null);
    const pendingSubmissionIdsRef = useRef([]);

    useEffect(() => {
        const savedLang = localStorage.getItem(`lang_${id}`) || 'python';
        setLanguage(savedLang);
        setCode(localStorage.getItem(`code_${id}_${savedLang}`) || TEMPLATES[savedLang]);
    }, [id]);

    useEffect(() => {
        let isCancelled = false;

        async function fetchData() {
            try {
                setLoading(true);
                setError('');

                const [problemData, historyData] = await Promise.all([
                    getProblem(id, { contestId }),
                    getProblemSubmissions(id, { contestId }),
                ]);

                if (!isCancelled) {
                    setProblem(problemData);
                    setHistory(historyData);
                    setContestContext(problemData.accessContext || null);
                }
            } catch (requestError) {
                if (!isCancelled) {
                    setError(requestError.message);
                }
            } finally {
                if (!isCancelled) {
                    setLoading(false);
                }
            }
        }

        fetchData();

        return () => {
            isCancelled = true;
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
        };
    }, [contestId, id]);

    useEffect(() => {
        const pendingIds = [
            ...new Set(
                [
                    ...history.filter((item) => item.status === 'Pending').map((item) => item.id),
                    submission?.status === 'Pending' ? submission.id : null,
                ].filter(Boolean),
            ),
        ];

        pendingSubmissionIdsRef.current = pendingIds;

        if (pendingIds.length === 0) {
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
            return undefined;
        }

        if (pollingRef.current) {
            return undefined;
        }

        const pollPendingSubmissions = async () => {
            const idsToPoll = [...pendingSubmissionIdsRef.current];

            if (idsToPoll.length === 0) {
                if (pollingRef.current) {
                    clearInterval(pollingRef.current);
                    pollingRef.current = null;
                }
                return;
            }

            const updates = await Promise.all(
                idsToPoll.map(async (submissionId) => {
                    try {
                        return await getSubmission(submissionId);
                    } catch {
                        return null;
                    }
                }),
            );
            const validUpdates = updates.filter(Boolean);

            if (validUpdates.length === 0) {
                return;
            }

            setSubmission((previousSubmission) => {
                const matchingUpdate = validUpdates.find((item) => item.id === previousSubmission?.id);
                return matchingUpdate || previousSubmission;
            });
            setHistory((previousHistory) => previousHistory.map((item) => {
                const matchingUpdate = validUpdates.find((update) => update.id === item.id);
                return matchingUpdate ? { ...item, ...matchingUpdate } : item;
            }));
            setSelectedSubmission((previousSubmission) => {
                const matchingUpdate = validUpdates.find((item) => item.id === previousSubmission?.id);
                return matchingUpdate ? { ...previousSubmission, ...matchingUpdate } : previousSubmission;
            });
        };

        pollPendingSubmissions().catch(() => {});
        pollingRef.current = setInterval(() => {
            pollPendingSubmissions().catch(() => {});
        }, POLLING_INTERVAL_MS);

        return () => {
            if (pollingRef.current) {
                clearInterval(pollingRef.current);
                pollingRef.current = null;
            }
        };
    }, [history, submission]);

    function handleLanguageChange(newLanguage) {
        setLanguage(newLanguage);
        localStorage.setItem(`lang_${id}`, newLanguage);
        setCode(localStorage.getItem(`code_${id}_${newLanguage}`) || TEMPLATES[newLanguage]);
    }

    function handleCodeChange(value) {
        setCode(value);
        localStorage.setItem(`code_${id}_${language}`, value);
    }

    async function handleSubmit() {
        if (!code.trim()) {
            setError('Напишите код перед отправкой');
            return;
        }

        setSubmitting(true);
        setError('');
        setSubmission(null);

        try {
            const createdSubmission = await submitSolution(
                Number(id),
                language,
                code,
                { contestId: contestContext?.contestId || contestId || undefined },
            );
            setSubmission(createdSubmission);
            setHistory((previousHistory) => [
                { ...createdSubmission, userName: user?.name || 'Я' },
                ...previousHistory,
            ]);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmitting(false);
        }
    }

    function handleFileUpload(event) {
        const file = event.target.files[0];

        if (!file) {
            return;
        }

        const reader = new FileReader();
        reader.onload = (loadEvent) => {
            const content = loadEvent.target.result;
            const extension = file.name.split('.').pop().toLowerCase();
            let newLanguage = language;

            if (extension === 'py') {
                newLanguage = 'python';
            } else if (['cpp', 'cxx', 'cc', 'c'].includes(extension)) {
                newLanguage = 'cpp';
            } else if (extension === 'js') {
                newLanguage = 'javascript';
            }

            setLanguage(newLanguage);
            localStorage.setItem(`lang_${id}`, newLanguage);
            setCode(content);
            localStorage.setItem(`code_${id}_${newLanguage}`, content);
        };
        reader.readAsText(file);
        event.target.value = null;
    }

    const backLink = getBackLink(contestContext, user, contestId);
    const contestBanner = getContestBanner(contestContext);
    const canSubmit = contestContext ? contestContext.canSubmit : (contestId ? true : user?.role !== 'student');
    const langExtension = LANGUAGES.find((lang) => lang.value === language)?.ext;
    const showOwnerColumn = user?.role === 'teacher' || user?.role === 'admin';

    if (loading) {
        return <div className="page-loader"><div className="spinner"></div><p>Загрузка задачи...</p></div>;
    }

    if (error && !problem) {
        return (
            <div className="error-state">
                <h2>Ошибка</h2>
                <p>{error}</p>
                <Link to={backLink.to} className="btn btn-primary">{backLink.label}</Link>
            </div>
        );
    }

    return (
        <div className="solve-page">
            <div className="solve-layout">
                <div className="solve-statement">
                    <div className="statement-header">
                        <Link to={backLink.to} className="back-link">{backLink.label}</Link>
                        <h1>{problem.title}</h1>
                        <div className="problem-meta">
                            <span className="meta-item">⏱ {problem.timeLimit}мс</span>
                            <span className="meta-item">💾 {problem.memoryLimit}МБ</span>
                        </div>
                    </div>

                    {contestBanner && (
                        <div className={`alert ${canSubmit ? 'alert-success' : 'alert-warning'}`} style={{ marginBottom: '1rem' }}>
                            {contestBanner}
                        </div>
                    )}

                    <div className="statement-body">
                        {problem.statement.split('\n').map((line, index) => {
                            if (line.startsWith('### ')) {
                                return <h3 key={index}>{line.replace('### ', '')}</h3>;
                            }

                            if (line.trim() === '') {
                                return <br key={index} />;
                            }

                            return <p key={index}>{line}</p>;
                        })}
                    </div>

                    {problem.tests && problem.tests.length > 0 && (
                        <div className="sample-tests">
                            <h3>Примеры</h3>
                            {problem.tests.map((test, index) => (
                                <div key={index} className="sample-test">
                                    <div className="test-block">
                                        <div className="test-label">Вход</div>
                                        <pre>{test.input}</pre>
                                    </div>
                                    <div className="test-block">
                                        <div className="test-label">Выход</div>
                                        <pre>{test.output}</pre>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}


                </div>

                <div className="solve-editor">
                    <div className="editor-toolbar" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div className="lang-selector">
                            {LANGUAGES.map((lang) => (
                                <button
                                    key={lang.value}
                                    className={`lang-btn ${language === lang.value ? 'active' : ''}`}
                                    onClick={() => handleLanguageChange(lang.value)}
                                >
                                    {lang.label}
                                </button>
                            ))}
                        </div>
                        <div className="file-upload">
                            <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', margin: 0 }}>
                                Загрузить файл
                                <input
                                    type="file"
                                    accept=".py,.cpp,.c,.cxx,.js,.txt"
                                    style={{ display: 'none' }}
                                    onChange={handleFileUpload}
                                />
                            </label>
                        </div>
                    </div>

                    <div className="editor-wrapper">
                        <CodeMirror
                            value={code}
                            height="100%"
                            theme={oneDark}
                            extensions={langExtension ? [langExtension()] : []}
                            onChange={handleCodeChange}
                            className="code-editor"
                        />
                    </div>

                    <div className="editor-actions">
                        {error && <div className="alert alert-error">{error}</div>}
                        <button
                            className="btn btn-primary btn-submit"
                            onClick={handleSubmit}
                            disabled={submitting || !canSubmit}
                        >
                            {submitting
                                ? <><span className="spinner-sm"></span> Отправка...</>
                                : canSubmit
                                    ? 'Отправить решение'
                                    : 'Отправка закрыта'}
                        </button>
                        {submission && (
                            <div className={`submission-result ${getStatusInfo(submission.status).className}`}>
                                <span className="result-label">Результат:</span>
                                <span className="result-status">{getStatusInfo(submission.status).label}</span>
                                {submission.status === 'Pending' && <span className="spinner-sm"></span>}
                            </div>
                        )}
                    </div>

                    <div className="editor-history">
                        <h3>История посылок</h3>
                        {history.length === 0 ? (
                            <p className="text-muted">Пока нет посылок</p>
                        ) : (
                            <div className="submissions-table-wrapper">
                                <table className="submissions-table">
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Время</th>
                                            {showOwnerColumn && <th>Владелец</th>}
                                            <th>Язык</th>
                                            <th>Статус</th>
                                            <th>Действия</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {history.map((historyItem) => {
                                            const statusInfo = getStatusInfo(historyItem.status);
                                            return (
                                                <tr key={historyItem.id}>
                                                    <td>#{historyItem.id}</td>
                                                    <td>{new Date(historyItem.createdAt).toLocaleString()}</td>
                                                    {showOwnerColumn && <td>{historyItem.userName || 'Неизвестный'}</td>}
                                                    <td>{historyItem.language}</td>
                                                    <td>
                                                        <span className={`status-badge-sm ${statusInfo.className}`}>
                                                            {statusInfo.label}
                                                        </span>
                                                    </td>
                                                    <td>
                                                        <button
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => setSelectedSubmission(historyItem)}
                                                        >
                                                            Код
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {selectedSubmission && (
                <div className="modal-overlay" onClick={() => setSelectedSubmission(null)}>
                    <div className="modal" onClick={(event) => event.stopPropagation()} style={{ width: '800px', maxWidth: '90%' }}>
                        <div className="modal-header">
                            <h2>Код решения #{selectedSubmission.id}</h2>
                            <button className="modal-close" onClick={() => setSelectedSubmission(null)}>x</button>
                        </div>
                        <div className="editor-wrapper" style={{ height: '400px', marginTop: '1rem', border: '1px solid var(--border-color)', borderRadius: 'var(--radius)' }}>
                            <CodeMirror
                                value={selectedSubmission.code || 'Код не найден'}
                                height="100%"
                                theme={oneDark}
                                extensions={
                                    LANGUAGES.find((lang) => lang.value === selectedSubmission.language)?.ext
                                        ? [LANGUAGES.find((lang) => lang.value === selectedSubmission.language).ext()]
                                        : []
                                }
                                editable={false}
                                className="code-editor"
                            />
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
