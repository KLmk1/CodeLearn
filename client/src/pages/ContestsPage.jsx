import { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';

import { getContests } from '../api';
import { useAuth } from '../context/AuthContext';
import {
    formatContestStatusLabel,
    getContestAvailabilityStatus,
    getContestDisplayStatus,
} from '../utils/contestStatus';

const STUDENT_SECTIONS = [
    {
        key: 'scheduled',
        title: 'Откроются',
        description: 'Контесты, которые станут доступны по расписанию.',
        emptyText: 'Пока нет контестов, которые откроются позже.',
    },
    {
        key: 'active',
        title: 'Активные',
        description: 'Контесты, которые можно решать прямо сейчас.',
        emptyText: 'Сейчас нет активных контестов.',
    },
    {
        key: 'solved',
        title: 'Решённые',
        description: 'Контесты, где все задачи уже закрыты успешными решениями.',
        emptyText: 'Решённых контестов пока нет.',
    },
    {
        key: 'finished',
        title: 'Завершённые',
        description: 'Контесты, чьё окно доступа уже закончилось.',
        emptyText: 'Завершённых контестов пока нет.',
    },
];

function formatContestDate(value) {
    if (!value) {
        return '';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '';
    }

    return date.toLocaleString('ru-RU', {
        day: '2-digit',
        month: 'long',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function getContestTimelineLabel(contest, isStudent) {
    const availabilityStatus = contest.availabilityStatus || getContestAvailabilityStatus(contest);

    if (!isStudent && contest.groupId == null) {
        return contest.createdAt
            ? `Создан: ${formatContestDate(contest.createdAt)}`
            : 'Шаблон без ограничения по времени';
    }

    if (availabilityStatus === 'scheduled') {
        return contest.startsAt ? `Старт: ${formatContestDate(contest.startsAt)}` : 'Откроется позже';
    }

    if (availabilityStatus === 'finished') {
        return contest.endsAt ? `Закрыт: ${formatContestDate(contest.endsAt)}` : 'Окно доступа завершено';
    }

    if (contest.endsAt) {
        return `До: ${formatContestDate(contest.endsAt)}`;
    }

    if (contest.startsAt) {
        return `Открыт с ${formatContestDate(contest.startsAt)}`;
    }

    return isStudent ? 'Без дедлайна' : 'Без временного окна';
}

function splitContestsByStatus(contests, isStudent) {
    if (!isStudent) {
        return {};
    }

    const buckets = {
        scheduled: [],
        active: [],
        solved: [],
        finished: [],
    };

    contests.forEach((contest) => {
        const displayStatus = contest.displayStatus || getContestDisplayStatus(contest, { isStudent: true });
        const bucketKey = Object.hasOwn(buckets, displayStatus) ? displayStatus : 'active';
        buckets[bucketKey].push(contest);
    });

    return buckets;
}

function ContestCard({ contest, isStudent }) {
    const displayStatus = contest.displayStatus || getContestDisplayStatus(contest, { isStudent });

    return (
        <Link
            to={`/contests/${contest.id}`}
            className="contest-card glass-card"
        >
            <div className="contest-card-header">
                <div>
                    <p className="contest-card-eyebrow">
                        {isStudent ? 'Задание' : contest.groupId == null ? 'Шаблон' : 'Контест'}
                    </p>
                    <h3>{contest.title}</h3>
                </div>
                <span className={`contest-status-chip contest-status-chip-${displayStatus}`}>
                    {formatContestStatusLabel(contest, { isStudent })}
                </span>
            </div>

            <div className="contest-card-body">
                {contest.groupName && (
                    <p className="contest-card-group">
                        Группа: <strong>{contest.groupName}</strong>
                    </p>
                )}

                <div className="contest-card-meta">
                    <span>Задач: {contest.problemIds?.length || 0}</span>
                    <span>{getContestTimelineLabel(contest, isStudent)}</span>
                </div>
            </div>

            <div className="contest-card-footer">
                <span>{isStudent ? 'Открыть задание' : 'Открыть контест'}</span>
            </div>
        </Link>
    );
}

export default function ContestsPage() {
    const { isTeacher, isAdmin, isStudent } = useAuth();
    const canManageContests = isTeacher || isAdmin;
    const [searchParams] = useSearchParams();

    const createParam = searchParams.get('create');

    const [contests, setContests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    useEffect(() => {
        fetchContests();
    }, []);

    async function fetchContests() {
        try {
            setLoading(true);
            setError(null);
            setContests(await getContests());
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }

    if (canManageContests && createParam === '1') {
        return (
            <Navigate
                to="/contests/new"
                replace
            />
        );
    }

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>{isStudent ? 'Загрузка заданий...' : 'Загрузка контестов...'}</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="error-state">
                <h2>Ошибка</h2>
                <p>{error}</p>
            </div>
        );
    }

    const pageTitle = isStudent ? 'Мои задания' : 'Контесты';
    const pageSubtitle = isStudent
        ? 'Здесь собраны контесты, которые назначил учитель. Отдельно видны те, что откроются позже, активные, решённые и уже завершённые.'
        : 'Сначала соберите шаблон контеста из пула задач или импорта из папки, а потом назначайте его нужной группе.';
    const contestsByStatus = splitContestsByStatus(contests, isStudent);

    return (
        <div className="contests-page">
            <div className="page-header contests-page-header">
                <div>
                    <h1>{pageTitle}</h1>
                    <p className="page-subtitle">{pageSubtitle}</p>
                </div>
                {canManageContests && (
                    <Link className="btn btn-primary" to="/contests/new">
                        Собрать контест
                    </Link>
                )}
            </div>

            {isStudent ? (
                <div className="student-contest-sections">
                    {STUDENT_SECTIONS.map((section) => {
                        const sectionContests = contestsByStatus[section.key] || [];

                        return (
                            <section key={section.key} className="contest-section">
                                <div className="contest-section-header">
                                    <div>
                                        <h2>{section.title}</h2>
                                        <p>{section.description}</p>
                                    </div>
                                    <span className="contest-section-count">{sectionContests.length}</span>
                                </div>

                                {sectionContests.length === 0 ? (
                                    <div className="glass-card contest-section-empty">
                                        {section.emptyText}
                                    </div>
                                ) : (
                                    <div className="contests-grid">
                                        {sectionContests.map((contest) => (
                                            <ContestCard key={contest.id} contest={contest} isStudent />
                                        ))}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            ) : contests.length === 0 ? (
                <div className="empty-state glass-card contests-empty-state">
                    <div className="empty-icon text-muted">□</div>
                    <h3>Контестов пока нет</h3>
                    <p className="text-muted">
                        Когда преподаватель создаст контест, он появится здесь.
                    </p>
                </div>
            ) : (
                <div className="contests-grid">
                    {contests.map((contest) => (
                        <ContestCard key={contest.id} contest={contest} isStudent={false} />
                    ))}
                </div>
            )}
        </div>
    );
}
