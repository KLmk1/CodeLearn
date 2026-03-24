import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { deleteContest, getContest, getContestScoreboard, updateContest } from '../api';
import { useAuth } from '../context/AuthContext';
import {
    formatContestWindow,
    isContestWindowValid,
    toDateTimeLocalValue,
} from '../utils/contestTime';
import { formatContestStatusLabel } from '../utils/contestStatus';

function formatActivityDate(value) {
    if (!value) {
        return 'Пока без отправок';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return 'Пока без отправок';
    }

    return date.toLocaleString('ru-RU');
}

function getContestStatusLabel(status) {
    switch (status) {
        case 'scheduled':
            return 'Скоро';
        case 'finished':
            return 'Завершено';
        default:
            return 'Активно';
    }
}

function normalizeStudentScore(student, totalProblems) {
    const problemStats = Object.values(student.problems || {});
    const totalSolved = typeof student.totalSolved === 'number'
        ? student.totalSolved
        : problemStats.filter((problem) => problem.status === 'OK').length;
    const attemptedProblems = typeof student.attemptedProblems === 'number'
        ? student.attemptedProblems
        : problemStats.filter((problem) => (problem.attempts || 0) > 0).length;
    const totalAttempts = typeof student.totalAttempts === 'number'
        ? student.totalAttempts
        : problemStats.reduce((sum, problem) => sum + (problem.attempts || 0), 0);
    const progressPercent = typeof student.progressPercent === 'number'
        ? student.progressPercent
        : (totalProblems ? Math.round((totalSolved / totalProblems) * 100) : 0);
    const inProgressProblems = Math.max(attemptedProblems - totalSolved, 0);
    const untouchedProblems = Math.max(totalProblems - attemptedProblems, 0);

    return {
        ...student,
        totalSolved,
        attemptedProblems,
        totalAttempts,
        progressPercent,
        inProgressProblems,
        untouchedProblems,
        lastSubmittedAt: student.lastSubmittedAt || null,
    };
}

function getProblemCellState(stat) {
    if (!stat || (stat.attempts || 0) === 0) {
        return {
            content: '-',
            className: 'is-empty',
        };
    }

    if (stat.status === 'OK') {
        return {
            content: `+${stat.attempts > 1 ? stat.attempts - 1 : ''}`,
            className: 'is-ok',
        };
    }

    if (stat.status === 'Pending') {
        return {
            content: '…',
            className: 'is-pending',
        };
    }

    return {
        content: `-${stat.attempts}`,
        className: 'is-attempted',
    };
}

function getProblemBadgeClass(stat) {
    return `student-problem-pill ${getProblemCellState(stat).className}`;
}

export default function ContestDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, isTeacher, isAdmin } = useAuth();
    const canViewScoreboard = isTeacher || isAdmin;
    const canManageContest = isTeacher || isAdmin;

    const [contest, setContest] = useState(null);
    const [scoreboard, setScoreboard] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [activeTab, setActiveTab] = useState('problems');
    const [scheduleForm, setScheduleForm] = useState({ startsAt: '', endsAt: '' });
    const [actionError, setActionError] = useState('');
    const [actionSuccess, setActionSuccess] = useState('');
    const [savingSchedule, setSavingSchedule] = useState(false);
    const [deletingContest, setDeletingContest] = useState(false);

    useEffect(() => {
        let isCancelled = false;

        async function fetchAll() {
            try {
                setLoading(true);
                setError(null);

                const [contestData, scoreboardData] = await Promise.all([
                    getContest(id),
                    canViewScoreboard ? getContestScoreboard(id) : Promise.resolve([]),
                ]);

                if (!isCancelled) {
                    setContest(contestData);
                    setScoreboard(scoreboardData);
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

        fetchAll();

        return () => {
            isCancelled = true;
        };
    }, [canViewScoreboard, id]);

    useEffect(() => {
        if (!contest) {
            return;
        }

        setScheduleForm({
            startsAt: toDateTimeLocalValue(contest.startsAt),
            endsAt: toDateTimeLocalValue(contest.endsAt),
        });
    }, [contest]);

    useEffect(() => {
        if (!actionSuccess) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => setActionSuccess(''), 3000);
        return () => window.clearTimeout(timeoutId);
    }, [actionSuccess]);

    async function handleSaveSchedule(event) {
        event.preventDefault();

        if (!contest) {
            return;
        }

        if (!isContestWindowValid(scheduleForm.startsAt, scheduleForm.endsAt)) {
            setActionError('Время окончания не может быть раньше времени начала.');
            return;
        }

        try {
            setSavingSchedule(true);
            setActionError('');
            setActionSuccess('');

            const updatedContest = await updateContest(id, {
                startsAt: scheduleForm.startsAt || null,
                endsAt: scheduleForm.endsAt || null,
            });

            setContest((previousContest) => ({
                ...(previousContest ?? {}),
                ...updatedContest,
            }));
            setActionSuccess('Окно контеста обновлено.');
        } catch (requestError) {
            setActionError(requestError.message);
        } finally {
            setSavingSchedule(false);
        }
    }

    function handleClearScheduleFields() {
        setScheduleForm({ startsAt: '', endsAt: '' });
        setActionError('');
        setActionSuccess('');
    }

    async function handleDeleteContest() {
        if (!contest) {
            return;
        }

        const confirmed = window.confirm(`Удалить контест "${contest.title}"? Это действие нельзя отменить.`);

        if (!confirmed) {
            return;
        }

        try {
            setDeletingContest(true);
            setActionError('');
            setActionSuccess('');
            await deleteContest(id);
            navigate('/contests');
        } catch (requestError) {
            setActionError(requestError.message);
        } finally {
            setDeletingContest(false);
        }
    }

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка задания...</p>
            </div>
        );
    }

    if (error || !contest) {
        return (
            <div className="error-state">
                <h2>Ошибка</h2>
                <p>{error || 'Задание не найдено'}</p>
                <Link to="/contests" className="btn btn-primary">К списку заданий</Link>
            </div>
        );
    }

    const canOpenProblems = contest.canOpenProblems ?? true;
    const contestProblemCount = contest.problems?.length || contest.problemIds?.length || 0;
    const contestSubtitleParts = [
        contest.groupName ? `Группа: ${contest.groupName}` : 'Шаблон без группы',
        formatContestStatusLabel(contest, { isStudent: user?.role === 'student' }),
        formatContestWindow(contest.startsAt, contest.endsAt),
    ].filter(Boolean);
    const normalizedScoreboard = scoreboard.map((student) =>
        normalizeStudentScore(student, contestProblemCount)
    );

    return (
        <div className="contest-detail-page">
            <div className="page-header">
                <Link
                    to="/contests"
                    className="back-link"
                    style={{ display: 'inline-block', marginBottom: '1rem', color: 'var(--text-muted)', textDecoration: 'none' }}
                >
                    ← К списку заданий
                </Link>
                <h1>{contest.title}</h1>
                <p className="page-subtitle">{contestSubtitleParts.join(' • ')}</p>
            </div>

            {canManageContest && (
                <section className="glass-card contest-manage-card">
                    <div className="contest-manage-header">
                        <div>
                            <h3>Управление доступом</h3>
                            <p>
                                Учитель может открыть контест сразу, по расписанию или только на определенный промежуток времени.
                            </p>
                        </div>
                    </div>

                    {actionError && <div className="alert alert-error">{actionError}</div>}
                    {actionSuccess && <div className="alert alert-success">{actionSuccess}</div>}

                    {contest.groupId === null ? (
                        <div className="contest-manage-form">
                            <p className="contest-manage-note">
                                Шаблон контеста всегда открыт и не использует собственное окно доступа.
                                Временные рамки задаются в момент назначения группе.
                            </p>

                            <div className="contest-manage-actions">
                                <button
                                    type="button"
                                    className="btn btn-danger"
                                    onClick={handleDeleteContest}
                                    disabled={deletingContest}
                                >
                                    {deletingContest ? 'Удаляем...' : 'Удалить шаблон'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        <form className="contest-manage-form" onSubmit={handleSaveSchedule}>
                            <div className="contest-input-grid">
                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Открыть с</label>
                                    <input
                                        type="datetime-local"
                                        value={scheduleForm.startsAt}
                                        onChange={(event) => setScheduleForm((previousForm) => ({
                                            ...previousForm,
                                            startsAt: event.target.value,
                                        }))}
                                    />
                                </div>

                                <div className="form-group" style={{ marginBottom: 0 }}>
                                    <label>Закрыть в</label>
                                    <input
                                        type="datetime-local"
                                        value={scheduleForm.endsAt}
                                        min={scheduleForm.startsAt || undefined}
                                        onChange={(event) => setScheduleForm((previousForm) => ({
                                            ...previousForm,
                                            endsAt: event.target.value,
                                        }))}
                                    />
                                </div>
                            </div>

                            <p className="contest-manage-note">
                                Пустые поля означают, что контест открыт без ограничения по времени.
                            </p>

                            <div className="contest-manage-actions">
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={savingSchedule || deletingContest}
                                >
                                    {savingSchedule ? 'Сохраняем...' : 'Сохранить окно'}
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={handleClearScheduleFields}
                                    disabled={savingSchedule || deletingContest}
                                >
                                    Очистить даты
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-danger"
                                    onClick={handleDeleteContest}
                                    disabled={savingSchedule || deletingContest}
                                >
                                    {deletingContest ? 'Удаляем...' : 'Удалить контест'}
                                </button>
                            </div>
                        </form>
                    )}
                </section>
            )}

            <div className="contest-detail-tabs">
                <button
                    type="button"
                    className={`btn ${activeTab === 'problems' ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => setActiveTab('problems')}
                >
                    Задачи ({contestProblemCount})
                </button>
                {canViewScoreboard && (
                    <button
                        type="button"
                        className={`btn ${activeTab === 'scoreboard' ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => setActiveTab('scoreboard')}
                    >
                        Ученики и результаты
                    </button>
                )}
            </div>

            {activeTab === 'problems' && (
                <div className="contest-problems">
                    <div className="problems-list">
                        {!canOpenProblems ? (
                            <div className="glass-card contest-locked-card">
                                <strong>Задание еще не началось.</strong>
                                <p className="text-muted">
                                    Доступ к задачам откроется по расписанию: {formatContestWindow(contest.startsAt, contest.endsAt)}.
                                </p>
                            </div>
                        ) : contest.problems.length === 0 ? (
                            <p className="text-muted">В этом задании пока нет задач.</p>
                        ) : (
                            contest.problems.map((problem, index) => (
                                <Link
                                    to={`/problems/${problem.id}?contestId=${contest.id}`}
                                    key={problem.id}
                                    className="problem-card glass-card"
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        padding: '1.5rem',
                                        marginBottom: '1rem',
                                        textDecoration: 'none',
                                        color: 'inherit',
                                    }}
                                >
                                    <div>
                                        <h3 style={{ margin: 0, color: 'var(--primary-color)' }}>
                                            {String.fromCharCode(65 + index)}. {problem.title}
                                        </h3>
                                        <p className="text-muted" style={{ margin: '0.5rem 0 0 0', fontSize: '0.9rem' }}>
                                            Ограничения: {problem.timeLimit}мс, {problem.memoryLimit}МБ
                                        </p>
                                    </div>
                                    <div className="topic-badge">Перейти →</div>
                                </Link>
                            ))
                        )}
                    </div>
                </div>
            )}

            {canViewScoreboard && activeTab === 'scoreboard' && (
                <div className="contest-results-pane">
                    {normalizedScoreboard.length === 0 ? (
                        <div className="glass-card contest-results-empty">
                            <p className="text-muted">В этом задании пока нет результатов.</p>
                        </div>
                    ) : (
                        <>
                            <div className="contest-student-summary-grid">
                                {normalizedScoreboard.map((student, index) => (
                                    <article key={student.id} className="glass-card student-summary-card">
                                        <div className="student-summary-header">
                                            <div>
                                                <p className="student-summary-rank">{index + 1} место</p>
                                                <h3>{student.name}</h3>
                                                <p className="student-summary-login">
                                                    {student.login || student.email || 'Без логина'}
                                                </p>
                                            </div>

                                            <div className="student-summary-score">
                                                <strong>{student.totalSolved}/{contestProblemCount}</strong>
                                                <span>решено</span>
                                            </div>
                                        </div>

                                        <div className="student-summary-progress">
                                            <div
                                                className="student-summary-progress-fill"
                                                style={{ width: `${student.progressPercent}%` }}
                                            ></div>
                                        </div>

                                        <div className="student-summary-metrics">
                                            <div>
                                                <span>Решено</span>
                                                <strong>{student.totalSolved}</strong>
                                            </div>
                                            <div>
                                                <span>В работе</span>
                                                <strong>{student.inProgressProblems}</strong>
                                            </div>
                                            <div>
                                                <span>Без попыток</span>
                                                <strong>{student.untouchedProblems}</strong>
                                            </div>
                                            <div>
                                                <span>Отправок</span>
                                                <strong>{student.totalAttempts}</strong>
                                            </div>
                                        </div>

                                        <div className="student-problem-strip">
                                            {contest.problems.map((problem, problemIndex) => {
                                                const problemStat = student.problems?.[problem.id];

                                                return (
                                                    <span
                                                        key={problem.id}
                                                        className={getProblemBadgeClass(problemStat)}
                                                        title={`${problem.title}: ${getProblemCellState(problemStat).content}`}
                                                    >
                                                        {String.fromCharCode(65 + problemIndex)}
                                                    </span>
                                                );
                                            })}
                                        </div>

                                        <p className="student-summary-last">
                                            Последняя активность: {formatActivityDate(student.lastSubmittedAt)}
                                        </p>
                                    </article>
                                ))}
                            </div>

                            <div className="glass-card table-wrapper contest-scoreboard-card">
                                <table className="contest-scoreboard-table">
                                    <thead>
                                        <tr>
                                            <th>Ученик</th>
                                            <th>Решено</th>
                                            {contest.problems.map((problem, index) => (
                                                <th key={problem.id}>{String.fromCharCode(65 + index)}</th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {normalizedScoreboard.map((student, index) => (
                                            <tr
                                                key={student.id}
                                                className={user?.id === student.id ? 'is-current-user' : ''}
                                            >
                                                <td className="contest-scoreboard-student">
                                                    {index + 1}. {student.name}
                                                </td>
                                                <td className="contest-scoreboard-total">{student.totalSolved}</td>
                                                {contest.problems.map((problem) => {
                                                    const problemStat = student.problems?.[problem.id] || { status: 'none', attempts: 0 };
                                                    const cellState = getProblemCellState(problemStat);

                                                    return (
                                                        <td key={problem.id} className={`contest-scoreboard-cell ${cellState.className}`}>
                                                            {cellState.content}
                                                        </td>
                                                    );
                                                })}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
