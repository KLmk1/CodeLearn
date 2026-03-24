import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import CodeMirror from '@uiw/react-codemirror';
import { cpp } from '@codemirror/lang-cpp';
import { javascript } from '@codemirror/lang-javascript';
import { python } from '@codemirror/lang-python';
import { oneDark } from '@codemirror/theme-one-dark';

import { getMySubmissions, getProblems, getSubmission } from '../api';
import { useAuth } from '../context/AuthContext';

const POLLING_INTERVAL_MS = 2000;

const STATUS_INFO = {
    OK: { label: 'Принято', className: 'status-ok', emoji: '✅' },
    WA: { label: 'Неверный ответ', className: 'status-wa', emoji: '❌' },
    TLE: { label: 'Превышение времени', className: 'status-tle', emoji: '⏱' },
    RE: { label: 'Ошибка выполнения', className: 'status-re', emoji: '💥' },
    CE: { label: 'Ошибка компиляции', className: 'status-ce', emoji: '🔧' },
    ML: { label: 'Превышение памяти', className: 'status-ml', emoji: '💾' },
    Pending: { label: 'Проверяется', className: 'status-pending', emoji: '⏳' },
};

const STATUSES = ['all', 'OK', 'WA', 'TLE', 'RE', 'CE', 'ML', 'Pending'];

function getEditorExtensions(language) {
    if (language === 'python') {
        return [python()];
    }

    if (language === 'cpp') {
        return [cpp()];
    }

    return [javascript()];
}

export default function SubmissionsPage() {
    const { isTeacher, isAdmin, isStudent } = useAuth();
    const canViewAll = isTeacher || isAdmin;

    const [selectedSubmission, setSelectedSubmission] = useState(null);
    const [submissions, setSubmissions] = useState([]);
    const [problems, setProblems] = useState({});
    const [filterStatus, setFilterStatus] = useState('all');
    const [loading, setLoading] = useState(true);

    const pollingRef = useRef(null);
    const pendingSubmissionIdsRef = useRef([]);

    useEffect(() => {
        async function fetchData() {
            try {
                const [subs, probs] = await Promise.all([getMySubmissions(), getProblems()]);
                setSubmissions(subs);

                const problemMap = {};
                probs.forEach((problem) => {
                    problemMap[problem.id] = problem;
                });
                setProblems(problemMap);
            } catch (err) {
                console.error('Failed to load submissions:', err);
            } finally {
                setLoading(false);
            }
        }

        fetchData();
    }, []);

    useEffect(() => {
        const pendingIds = [
            ...new Set(submissions.filter((item) => item.status === 'Pending').map((item) => item.id)),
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

            setSubmissions((previousSubmissions) =>
                previousSubmissions.map((item) => {
                    const matchingUpdate = validUpdates.find((update) => update.id === item.id);
                    return matchingUpdate ? { ...item, ...matchingUpdate } : item;
                }),
            );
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
    }, [submissions]);

    const filteredSubmissions = filterStatus === 'all'
        ? submissions
        : submissions.filter((submission) => submission.status === filterStatus);

    const pageTitle = canViewAll ? 'Решения учеников' : isStudent ? 'Последние решения' : 'История отправок';
    const pageSubtitle = canViewAll
        ? 'История всех отправок по задачам и контестам'
        : 'Ваши последние отправки по задачам и контестам';
    const emptyStateLink = isStudent ? '/contests' : '/problems';
    const emptyStateLabel = isStudent ? 'Перейти к заданиям' : 'Перейти к задачам';

    const formatDate = (value) => {
        const date = new Date(value);
        return date.toLocaleDateString('ru-RU', {
            day: 'numeric',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    };

    const getProblemLink = (submission) => {
        if (!submission?.contestId) {
            return `/problems/${submission.problemId}`;
        }

        return `/problems/${submission.problemId}?contestId=${submission.contestId}`;
    };

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка решений...</p>
            </div>
        );
    }

    return (
        <div className="submissions-page">
            <div className="page-header">
                <h1>📊 {pageTitle}</h1>
                <p className="page-subtitle">{pageSubtitle}</p>
            </div>

            <div className="filters-bar">
                <div className="filter-buttons">
                    {STATUSES.map((status) => (
                        <button
                            key={status}
                            className={`filter-btn ${filterStatus === status ? 'active' : ''}`}
                            onClick={() => setFilterStatus(status)}
                        >
                            {status === 'all' ? 'Все' : `${STATUS_INFO[status]?.emoji} ${status}`}
                        </button>
                    ))}
                </div>
            </div>

            {filteredSubmissions.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <h3>Решений пока нет</h3>
                    <p>Решите задачу, чтобы она появилась здесь.</p>
                    <Link to={emptyStateLink} className="btn btn-primary">
                        {emptyStateLabel}
                    </Link>
                </div>
            ) : (
                <div className="submissions-table-wrapper">
                    <table className="submissions-table">
                        <thead>
                            <tr>
                                <th>#</th>
                                {canViewAll && <th>Ученик</th>}
                                <th>Задача</th>
                                <th>Язык</th>
                                <th>Статус</th>
                                <th>Дата</th>
                                <th>Действия</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredSubmissions.map((submission) => {
                                const info = STATUS_INFO[submission.status] || {
                                    label: submission.status,
                                    className: '',
                                    emoji: '',
                                };

                                return (
                                    <tr key={submission.id} className="submission-row">
                                        <td className="sub-id">{submission.id}</td>
                                        {canViewAll && (
                                            <td>
                                                <span className="sub-user">{submission.userName}</span>
                                            </td>
                                        )}
                                        <td>
                                            <Link
                                                to={getProblemLink(submission)}
                                                className="sub-problem-link"
                                            >
                                                {problems[submission.problemId]?.title || `Задача #${submission.problemId}`}
                                            </Link>
                                        </td>
                                        <td>
                                            <span className="lang-badge">{submission.language}</span>
                                        </td>
                                        <td>
                                            <span className={`status-badge ${info.className}`}>
                                                {info.emoji} {info.label}
                                            </span>
                                        </td>
                                        <td className="sub-date">{formatDate(submission.createdAt)}</td>
                                        <td>
                                            <button
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => setSelectedSubmission(submission)}
                                                title="Посмотреть код"
                                            >
                                                👁️ Код
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}

            {selectedSubmission && (
                <div className="modal-overlay" onClick={() => setSelectedSubmission(null)}>
                    <div
                        className="modal glass-card"
                        onClick={(event) => event.stopPropagation()}
                        style={{ maxWidth: '800px', width: '90%' }}
                    >
                        <div className="modal-header">
                            <h2>Просмотр кода (решение #{selectedSubmission.id})</h2>
                            <button className="btn-close" onClick={() => setSelectedSubmission(null)}>
                                ×
                            </button>
                        </div>

                        <div className="modal-body">
                            <div
                                className="submission-details-row"
                                style={{ display: 'flex', gap: '1rem', marginBottom: '1rem', flexWrap: 'wrap' }}
                            >
                                {canViewAll && (
                                    <span className="detail-item">
                                        <strong>Ученик:</strong> {selectedSubmission.userName}
                                    </span>
                                )}
                                <span className="detail-item">
                                    <strong>Язык:</strong> {selectedSubmission.language}
                                </span>
                                <span className="detail-item">
                                    <strong>Статус:</strong>{' '}
                                    <span className={`status-badge ${STATUS_INFO[selectedSubmission.status]?.className || ''}`}>
                                        {STATUS_INFO[selectedSubmission.status]?.emoji || ''}{' '}
                                        {STATUS_INFO[selectedSubmission.status]?.label || selectedSubmission.status}
                                    </span>
                                </span>
                            </div>

                            <div className="code-viewer">
                                <CodeMirror
                                    value={selectedSubmission.code}
                                    height="400px"
                                    theme={oneDark}
                                    extensions={getEditorExtensions(selectedSubmission.language)}
                                    editable={false}
                                    onChange={() => {}}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
