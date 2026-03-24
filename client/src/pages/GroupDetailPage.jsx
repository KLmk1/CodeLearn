import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';

import { getStudents } from '../api';
import {
    addStudentToGroup,
    deleteGroup,
    getGroup,
    removeStudentFromGroup,
} from '../api/groupsApi';
import ContestAssignModal from '../components/ContestAssignModal';
import { useAuth } from '../context/AuthContext';
import { formatContestStatusLabel, getContestDisplayStatus } from '../utils/contestStatus';

function getStudentLogin(student) {
    return student.login || student.email;
}

function formatContestDates(contest) {
    if (!contest.startsAt && !contest.endsAt) {
        return 'Без ограничений по времени';
    }

    const startLabel = contest.startsAt
        ? new Date(contest.startsAt).toLocaleString('ru-RU')
        : 'сейчас';
    const endLabel = contest.endsAt
        ? new Date(contest.endsAt).toLocaleString('ru-RU')
        : 'без дедлайна';

    return `${startLabel} - ${endLabel}`;
}

function formatContestScheduleLabel(contest) {
    if (!contest.startsAt && !contest.endsAt) {
        return 'Без временного окна';
    }

    const startLabel = contest.startsAt
        ? new Date(contest.startsAt).toLocaleString('ru-RU')
        : 'сразу';
    const endLabel = contest.endsAt
        ? new Date(contest.endsAt).toLocaleString('ru-RU')
        : 'без дедлайна';

    return `${startLabel} - ${endLabel}`;
}

export default function GroupDetailPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { user, isAdmin, isTeacher } = useAuth();

    const [group, setGroup] = useState(null);
    const [loading, setLoading] = useState(true);
    const [existingLogin, setExistingLogin] = useState('');
    const [studentDirectory, setStudentDirectory] = useState([]);
    const [loadingStudentDirectory, setLoadingStudentDirectory] = useState(false);
    const [studentDirectoryError, setStudentDirectoryError] = useState('');
    const [addingStudent, setAddingStudent] = useState(false);
    const [showAssignContestModal, setShowAssignContestModal] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const canEdit = Boolean(group) && (isAdmin || user?.id === group.teacherId);

    const fetchGroup = useCallback(async () => {
        setLoading(true);

        try {
            const data = await getGroup(id);
            setGroup(data);
            setError('');
        } catch (requestError) {
            console.error('Failed to load group:', requestError);
            setError(requestError.message);
            setGroup(null);
        } finally {
            setLoading(false);
        }
    }, [id]);

    useEffect(() => {
        fetchGroup();
    }, [fetchGroup]);

    useEffect(() => {
        if (!successMsg) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => setSuccessMsg(''), 3000);
        return () => window.clearTimeout(timeoutId);
    }, [successMsg]);

    useEffect(() => {
        let cancelled = false;

        async function fetchStudentDirectory() {
            setLoadingStudentDirectory(true);

            try {
                const data = await getStudents();

                if (cancelled) {
                    return;
                }

                setStudentDirectory(Array.isArray(data) ? data : []);
                setStudentDirectoryError('');
            } catch (requestError) {
                console.error('Failed to load student suggestions:', requestError);

                if (cancelled) {
                    return;
                }

                setStudentDirectory([]);
                setStudentDirectoryError('Не удалось загрузить подсказки. Можно ввести логин вручную.');
            } finally {
                if (!cancelled) {
                    setLoadingStudentDirectory(false);
                }
            }
        }

        if (!canEdit) {
            setStudentDirectory([]);
            setStudentDirectoryError('');
            setLoadingStudentDirectory(false);
            return undefined;
        }

        fetchStudentDirectory();

        return () => {
            cancelled = true;
        };
    }, [canEdit, group?.id]);

    async function handleAddExistingStudent(event) {
        event.preventDefault();

        if (!existingLogin.trim()) {
            return;
        }

        setAddingStudent(true);
        setError('');
        setSuccessMsg('');

        try {
            const student = await addStudentToGroup(id, existingLogin.trim());
            setExistingLogin('');
            setSuccessMsg(`${student.name} добавлен(а) в группу.`);
            await fetchGroup();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setAddingStudent(false);
        }
    }

    async function handleRemoveStudent(studentId, studentName) {
        const confirmed = window.confirm(`Удалить ${studentName} из группы?`);

        if (!confirmed) {
            return;
        }

        try {
            setError('');
            await removeStudentFromGroup(id, studentId);
            setSuccessMsg(`${studentName} удален(а) из группы.`);
            await fetchGroup();
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    async function handleDeleteGroup() {
        if (!group) {
            return;
        }

        const confirmed = window.confirm(`Удалить группу "${group.name}"? Это действие нельзя отменить.`);

        if (!confirmed) {
            return;
        }

        try {
            await deleteGroup(id);
            navigate('/groups');
        } catch (requestError) {
            setError(requestError.message);
        }
    }

    const students = group?.students || [];
    const contests = group?.contests || [];
    const problems = group?.problems || [];
    const studentCount = students.length;
    const studentLabel = studentCount === 1 ? 'ученик' : studentCount < 5 ? 'ученика' : 'учеников';
    const createContestLink = group
        ? `/contests/new?fromGroupId=${group.id}`
        : '/contests/new';
    const trimmedExistingLogin = existingLogin.trim();
    const hasExistingLogin = Boolean(trimmedExistingLogin);
    const studentSuggestions = useMemo(() => {
        const query = trimmedExistingLogin.toLowerCase();
        const studentsInGroup = new Set(students.map((student) => Number(student.id)));

        return studentDirectory
            .filter((student) => !studentsInGroup.has(Number(student.id)))
            .filter((student) => {
                if (!query) {
                    return false;
                }

                const studentLogin = getStudentLogin(student).toLowerCase();
                const studentName = (student.name || '').toLowerCase();

                return studentLogin.includes(query) || studentName.includes(query);
            })
            .map((student) => {
                const studentLogin = getStudentLogin(student);
                const studentName = student.name || studentLogin;
                const studentLoginLower = studentLogin.toLowerCase();
                const studentNameLower = studentName.toLowerCase();
                let score = 0;

                if (studentLoginLower === query) {
                    score += 6;
                } else if (studentLoginLower.startsWith(query)) {
                    score += 4;
                }

                if (studentNameLower === query) {
                    score += 5;
                } else if (studentNameLower.startsWith(query)) {
                    score += 3;
                }

                return {
                    ...student,
                    studentLogin,
                    studentName,
                    score,
                };
            })
            .sort((left, right) => {
                if (right.score !== left.score) {
                    return right.score - left.score;
                }

                return left.studentName.localeCompare(right.studentName, 'ru', {
                    sensitivity: 'base',
                });
            })
            .slice(0, 6);
    }, [studentDirectory, students, trimmedExistingLogin]);
    const leaderboard = useMemo(() => {
        let previousSolved = null;
        let currentRank = 0;

        return [...students]
            .sort((left, right) => {
                if ((right.solved ?? 0) !== (left.solved ?? 0)) {
                    return (right.solved ?? 0) - (left.solved ?? 0);
                }

                if ((left.totalSubmissions ?? 0) !== (right.totalSubmissions ?? 0)) {
                    return (left.totalSubmissions ?? 0) - (right.totalSubmissions ?? 0);
                }

                return (left.name || getStudentLogin(left)).localeCompare(
                    right.name || getStudentLogin(right),
                    'ru',
                    { sensitivity: 'base' },
                );
            })
            .map((student, index) => {
                const solved = student.solved ?? 0;

                if (previousSolved !== solved) {
                    currentRank = index + 1;
                    previousSolved = solved;
                }

                return {
                    ...student,
                    rank: currentRank,
                };
            });
    }, [students]);

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка группы...</p>
            </div>
        );
    }

    if (!group) {
        return (
            <div className="error-state">
                <h2>Группа не найдена</h2>
                <p>{error || 'Возможно, она была удалена или у вас нет доступа.'}</p>
                <Link to="/groups" className="btn btn-primary">Назад к группам</Link>
            </div>
        );
    }

    return (
        <div className="group-detail-page">
            <div className="page-header">
                <Link to="/groups" className="back-link">Назад к группам</Link>

                <div className="group-detail-header">
                    <div>
                        <h1>Группа {group.name}</h1>
                        <p className="page-subtitle">
                            {studentCount} {studentLabel} • создана {new Date(group.createdAt).toLocaleDateString('ru-RU')}
                        </p>
                    </div>

                    {canEdit && (
                        <div className="contest-action-row">
                            <button className="btn btn-danger btn-sm" onClick={handleDeleteGroup}>
                                Удалить группу
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {canEdit && (
                <div className="group-management-grid">
                    <div className="glass-card group-add-section">
                        <h3>Добавить ученика в группу</h3>
                        <p className="add-student-hint">
                            Аккаунты учеников создаются и редактируются отдельно во вкладке "Ученики". Здесь можно только добавить уже существующий аккаунт по логину.
                        </p>



                        <form onSubmit={handleAddExistingStudent} className="add-student-form students-search-panel">
                            <label className="students-search-label" htmlFor="group-student-login">
                                Поиск ученика по логину
                            </label>

                            <div className="add-student-controls">
                                <div className="students-search-input-wrap add-student-input-wrap">
                                    <input
                                        id="group-student-login"
                                        type="text"
                                        value={existingLogin}
                                        onChange={(event) => setExistingLogin(event.target.value)}
                                        placeholder="Введите логин ученика"
                                        className="students-search-input add-student-input"
                                    />
                                    {hasExistingLogin && (
                                        <button
                                            type="button"
                                            className="students-search-clear"
                                            onClick={() => setExistingLogin('')}
                                        >
                                            Очистить
                                        </button>
                                    )}
                                </div>

                                <button
                                    type="submit"
                                    className="btn btn-secondary add-student-submit"
                                    disabled={addingStudent || !trimmedExistingLogin}
                                >
                                    {addingStudent ? 'Добавление...' : 'Добавить'}
                                </button>
                            </div>

                            {studentDirectoryError ? (
                                <p className="add-student-search-note">{studentDirectoryError}</p>
                            ) : loadingStudentDirectory ? (
                                <p className="add-student-search-note">Загружаем учеников для подсказок...</p>
                            ) : hasExistingLogin ? (
                                studentSuggestions.length > 0 ? (
                                    <div className="add-student-suggestions">
                                        <div className="add-student-suggestions-head">
                                            <span>Подходящие ученики</span>
                                            <span>{studentSuggestions.length}</span>
                                        </div>

                                        <div className="add-student-suggestion-list">
                                            {studentSuggestions.map((student) => (
                                                <button
                                                    key={student.id}
                                                    type="button"
                                                    className="add-student-suggestion"
                                                    onClick={() => setExistingLogin(student.studentLogin)}
                                                >
                                                    <span className="add-student-suggestion-main">
                                                        <span className="add-student-suggestion-avatar">
                                                            {student.studentName.charAt(0).toUpperCase()}
                                                        </span>
                                                        <span className="add-student-suggestion-text">
                                                            <span className="add-student-suggestion-name">
                                                                {student.studentName}
                                                            </span>
                                                            <span className="add-student-suggestion-login">
                                                                {student.studentLogin}
                                                            </span>
                                                        </span>
                                                    </span>
                                                    <span className="add-student-suggestion-action">Выбрать</span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <p className="add-student-search-note">
                                        Никого не нашли. Попробуйте ввести имя или логин по-другому.
                                    </p>
                                )
                            ) : (
                                <p className="add-student-search-note">
                                    Начните вводить имя или логин, и поиск предложит несколько учеников.
                                </p>
                            )}
                        </form>
                    </div>
                </div>
            )}

            {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}
            {successMsg && <div className="alert alert-success" style={{ marginBottom: '1rem' }}>{successMsg}</div>}

            <div className="glass-card group-students-section" style={{ marginBottom: '1.5rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0 }}>Контесты группы ({contests.length})</h3>

                    {canEdit && (
                        <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => setShowAssignContestModal(true)}
                        >
                            Назначить контест
                        </button>
                    )}
                </div>

                {contests.length === 0 ? (
                    <p className="text-muted" style={{ marginTop: '1rem', marginBottom: 0 }}>
                        У этой группы пока нет контестов.
                    </p>
                ) : (
                    <div style={{ display: 'grid', gap: '1rem', marginTop: '1rem' }}>
                        {contests.map((contest) => (
                            <Link
                                key={contest.id}
                                to={`/contests/${contest.id}`}
                                className="glass-card"
                                style={{ textDecoration: 'none', color: 'inherit', padding: '1rem 1.1rem' }}
                            >
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                                    <strong>{contest.title}</strong>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                                        <span className={`contest-status-chip contest-status-chip-${getContestDisplayStatus(contest)}`}>
                                            {formatContestStatusLabel(contest)}
                                        </span>
                                        <span className="text-muted">Задач: {contest.problemIds?.length || 0}</span>
                                    </div>
                                </div>
                                <div className="text-muted" style={{ marginTop: '0.5rem', fontSize: '0.9rem' }}>
                                    {formatContestScheduleLabel(contest)}
                                </div>
                            </Link>
                        ))}
                    </div>
                )}
            </div>

            {students.length === 0 ? (
                <div className="empty-state glass-card">
                    <div className="empty-icon">ST</div>
                    <h3>В группе пока нет учеников</h3>
                    <p>
                        {isTeacher
                            ? 'Создайте аккаунт во вкладке "Ученики" и затем добавьте его сюда по логину.'
                            : 'Добавьте существующего ученика в эту группу по логину.'}
                    </p>
                </div>
            ) : (
                <>
                    <div className="glass-card group-students-section">
                        <h3>Ученики ({students.length})</h3>
                        <div className="group-students-list">
                            {students.map((student) => (
                                <div key={student.id} className="group-student-item">
                                    <div className="group-student-info">
                                        <div className="group-student-avatar">
                                            {student.name.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <div className="group-student-name">{student.name}</div>
                                            <div className="group-student-email">
                                                Логин: {getStudentLogin(student)}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="group-student-stats">
                                        <span className="group-student-stat">Решено: {student.solved}</span>
                                        <span className="group-student-stat">Попыток: {student.totalSubmissions}</span>
                                    </div>

                                    {canEdit && (
                                        <button
                                            className="btn-icon btn-remove"
                                            onClick={() => handleRemoveStudent(student.id, student.name)}
                                            title="Удалить из группы"
                                        >
                                            x
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="glass-card group-progress-section">
                        <h3>Лидерборд по решенным задачам</h3>

                        {problems.length === 0 ? (
                            <p className="text-muted" style={{ marginBottom: 0 }}>
                                У группы пока нет задач, поэтому лидерборд еще пустой.
                            </p>
                        ) : (
                            <div className="leaderboard-list">
                                {leaderboard.map((student) => (
                                    <div key={student.id} className="leaderboard-item">
                                        <div className="leaderboard-rank">
                                            <span className="leaderboard-rank-value">#{student.rank}</span>
                                        </div>

                                        <div className="leaderboard-student">
                                            <div className="leaderboard-student-name">
                                                {student.name || getStudentLogin(student)}
                                            </div>
                                            <div className="leaderboard-student-login">
                                                {getStudentLogin(student)}
                                            </div>
                                        </div>

                                        <div className="leaderboard-score">
                                            <span className="leaderboard-score-value">
                                                {student.solved ?? 0}/{problems.length}
                                            </span>
                                            <span className="leaderboard-score-label">решено задач</span>
                                        </div>

                                        <div className="leaderboard-meta">
                                            <span className="leaderboard-meta-label">
                                                Попыток: {student.totalSubmissions ?? 0}
                                            </span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            {canEdit && (
                <ContestAssignModal
                    isOpen={showAssignContestModal}
                    onClose={() => setShowAssignContestModal(false)}
                    groupId={group.id}
                    existingContestIds={contests.map((contest) => contest.id)}
                    onAssigned={async () => {
                        setSuccessMsg('Контест добавлен в группу как копия.');
                        await fetchGroup();
                    }}
                />
            )}
        </div>
    );
}
