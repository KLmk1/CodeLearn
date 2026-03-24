import { useEffect, useMemo, useState } from 'react';

import { cloneContestToGroup, getContests } from '../api';
import { isContestWindowValid } from '../utils/contestTime';
import { formatContestStatusLabel, getContestDisplayStatus } from '../utils/contestStatus';

const INITIAL_WINDOW_FORM = {
    startsAt: '',
    endsAt: '',
};

export default function ContestAssignModal({
    isOpen,
    onClose,
    groupId,
    existingContestIds = [],
    onAssigned,
}) {
    const [contests, setContests] = useState([]);
    const [loading, setLoading] = useState(false);
    const [submittingId, setSubmittingId] = useState(null);
    const [search, setSearch] = useState('');
    const [windowForm, setWindowForm] = useState(INITIAL_WINDOW_FORM);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!isOpen) {
            setWindowForm(INITIAL_WINDOW_FORM);
            setSearch('');
            setError('');
            return undefined;
        }

        let isCancelled = false;

        async function loadContests() {
            setLoading(true);
            setError('');

            try {
                const loadedContests = await getContests();

                if (!isCancelled) {
                    setContests(loadedContests);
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

        loadContests();

        return () => {
            isCancelled = true;
        };
    }, [isOpen]);

    const availableContests = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();

        return contests
            .filter((contest) => contest.groupId !== Number(groupId))
            .filter((contest) => !existingContestIds.includes(contest.id))
            .filter((contest) => {
                if (!normalizedSearch) {
                    return true;
                }

                return String(contest.title || '').toLowerCase().includes(normalizedSearch)
                    || String(contest.groupName || '').toLowerCase().includes(normalizedSearch)
                    || String(contest.id).includes(normalizedSearch);
            });
    }, [contests, existingContestIds, groupId, search]);

    if (!isOpen) {
        return null;
    }

    async function handleAssign(contest) {
        if (!isContestWindowValid(windowForm.startsAt, windowForm.endsAt)) {
            setError('Дата завершения не может быть раньше даты открытия.');
            return;
        }

        try {
            setSubmittingId(contest.id);
            setError('');
            await cloneContestToGroup(contest.id, {
                groupId: Number(groupId),
                startsAt: windowForm.startsAt || undefined,
                endsAt: windowForm.endsAt || undefined,
            });
            await onAssigned?.(contest);
            onClose?.();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setSubmittingId(null);
        }
    }

    return (
        <div className="modal-overlay" onClick={submittingId ? undefined : onClose}>
            <div className="modal glass-card contest-assign-modal" onClick={(event) => event.stopPropagation()}>
                <div className="modal-header">
                    <h2>Добавить существующий контест</h2>
                    <button className="modal-close" onClick={onClose} disabled={Boolean(submittingId)}>×</button>
                </div>

                <p className="contest-assign-lead">
                    Контест будет добавлен в эту группу как отдельная копия. Если внутри есть задачи,
                    привязанные к другой группе, они тоже будут корректно скопированы.
                </p>

                <div className="contest-assign-window">
                    <div className="contest-create-section-header">
                        <div>
                            <h3>Окно доступа для группы</h3>
                            <p>Поля можно оставить пустыми. Тогда контест откроется сразу и останется доступным без дедлайна.</p>
                        </div>
                    </div>

                    <div className="contest-input-grid">
                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="contest-assign-starts-at">Открыть с</label>
                            <input
                                id="contest-assign-starts-at"
                                type="datetime-local"
                                value={windowForm.startsAt}
                                onChange={(event) => setWindowForm((previousForm) => ({
                                    ...previousForm,
                                    startsAt: event.target.value,
                                }))}
                            />
                        </div>

                        <div className="form-group" style={{ marginBottom: 0 }}>
                            <label htmlFor="contest-assign-ends-at">Закрыть в</label>
                            <input
                                id="contest-assign-ends-at"
                                type="datetime-local"
                                value={windowForm.endsAt}
                                min={windowForm.startsAt || undefined}
                                onChange={(event) => setWindowForm((previousForm) => ({
                                    ...previousForm,
                                    endsAt: event.target.value,
                                }))}
                            />
                        </div>
                    </div>
                </div>

                <div className="form-group">
                    <label htmlFor="contest-assign-search">Поиск по контестам</label>
                    <input
                        id="contest-assign-search"
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Название, id или группа-источник"
                    />
                </div>

                {error && <div className="alert alert-error">{error}</div>}

                {loading ? (
                    <div className="page-loader" style={{ minHeight: '160px' }}>
                        <div className="spinner"></div>
                        <p>Загрузка доступных контестов...</p>
                    </div>
                ) : availableContests.length === 0 ? (
                    <div className="contest-assign-empty">
                        Нет подходящих контестов для добавления.
                    </div>
                ) : (
                    <div className="contest-assign-list">
                        {availableContests.map((contest) => {
                            const displayStatus = getContestDisplayStatus(contest);

                            return (
                                <div key={contest.id} className="contest-assign-item">
                                    <div className="contest-assign-item-main">
                                        <div className="contest-assign-item-head">
                                            <strong>#{contest.id} {contest.title}</strong>
                                            <span className={`contest-status-chip contest-status-chip-${displayStatus}`}>
                                                {formatContestStatusLabel(contest)}
                                            </span>
                                        </div>

                                        <span className="text-muted">
                                            {contest.groupName ? `Источник: ${contest.groupName}` : 'Шаблон без группы'} • Задач: {contest.problemIds?.length || 0}
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        className="btn btn-secondary btn-sm"
                                        disabled={submittingId === contest.id}
                                        onClick={() => handleAssign(contest)}
                                    >
                                        {submittingId === contest.id ? 'Добавляем...' : 'Добавить'}
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
