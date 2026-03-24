import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { createGroup, getGroups } from '../api/groupsApi';
import { useAuth } from '../context/AuthContext';

export default function GroupsPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const { isTeacher } = useAuth();

    const [groups, setGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [newGroupName, setNewGroupName] = useState('');
    const [creating, setCreating] = useState(false);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState(location.state?.successMessage || '');

    useEffect(() => {
        fetchGroups();
    }, []);

    useEffect(() => {
        if (!location.state?.successMessage) {
            return;
        }

        setSuccessMsg(location.state.successMessage);
        navigate(location.pathname, { replace: true, state: null });
    }, [location.pathname, location.state, navigate]);

    useEffect(() => {
        if (!successMsg) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => setSuccessMsg(''), 3000);
        return () => window.clearTimeout(timeoutId);
    }, [successMsg]);

    async function fetchGroups() {
        try {
            const data = await getGroups();
            setGroups(data);
            setError('');
        } catch (requestError) {
            console.error('Failed to load groups:', requestError);
            setError(requestError.message);
        } finally {
            setLoading(false);
        }
    }

    async function handleCreateGroup(event) {
        event.preventDefault();

        if (!newGroupName.trim()) {
            return;
        }

        setCreating(true);
        setError('');

        try {
            await createGroup(newGroupName.trim());
            setNewGroupName('');
            setShowModal(false);
            await fetchGroups();
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setCreating(false);
        }
    }

    function formatDate(value) {
        return new Date(value).toLocaleDateString('ru-RU', {
            day: 'numeric',
            month: 'long',
            year: 'numeric',
        });
    }

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка групп...</p>
            </div>
        );
    }

    return (
        <div className="groups-page">
            <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                    <h1>Группы</h1>
                    <p className="page-subtitle">
                        Здесь управляются только сами группы, их состав и назначенные контесты.
                    </p>
                </div>

                <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {isTeacher && (
                        <Link to="/students" className="btn btn-secondary">
                            Управление учениками
                        </Link>
                    )}
                    <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                        Создать группу
                    </button>
                </div>
            </div>

            {error && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div>}
            {successMsg && <div className="alert alert-success" style={{ marginBottom: '1rem' }}>{successMsg}</div>}

            {groups.length === 0 ? (
                <div className="empty-state glass-card">
                    <div className="empty-icon"></div>
                    <h3>У вас пока нет групп</h3>
                    <p>
                        Сначала создайте группу, а аккаунты учеников создавайте во вкладке "Ученики".
                    </p>
                    <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
                        {isTeacher && (
                            <Link to="/students" className="btn btn-secondary">
                                Перейти к ученикам
                            </Link>
                        )}
                        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
                            Создать группу
                        </button>
                    </div>
                </div>
            ) : (
                <div className="groups-grid">
                    {groups.map((group) => (
                        <Link to={`/groups/${group.id}`} key={group.id} className="group-card glass-card">
                            <div className="group-card-icon"></div>
                            <h3 className="group-card-name">{group.name}</h3>
                            <div className="group-card-meta">
                                <span className="group-card-count">
                                    {group.studentCount} {group.studentCount === 1 ? 'ученик' : group.studentCount < 5 ? 'ученика' : 'учеников'}
                                </span>
                                <span className="group-card-date">{formatDate(group.createdAt)}</span>
                            </div>
                        </Link>
                    ))}
                </div>
            )}

            {showModal && (
                <div className="modal-overlay" onClick={() => setShowModal(false)}>
                    <div className="modal glass-card" onClick={(event) => event.stopPropagation()}>
                        <div className="modal-header">
                            <h2>Создать группу</h2>
                            <button className="modal-close" onClick={() => setShowModal(false)}>x</button>
                        </div>
                        <form onSubmit={handleCreateGroup}>
                            <div className="form-group">
                                <label>Название группы</label>
                                <input
                                    type="text"
                                    value={newGroupName}
                                    onChange={(event) => setNewGroupName(event.target.value)}
                                    placeholder="Например: Группа 11-А"
                                    autoFocus
                                />
                            </div>
                            {error && <div className="alert alert-error">{error}</div>}
                            <div className="modal-actions">
                                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                                    Отмена
                                </button>
                                <button type="submit" className="btn btn-primary" disabled={creating || !newGroupName.trim()}>
                                    {creating ? 'Создание...' : 'Создать'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
