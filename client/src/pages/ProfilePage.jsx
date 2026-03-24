import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import { getStats } from '../api';

export default function ProfilePage() {
    const { user, isTeacher, logout, updateUser } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const navigate = useNavigate();
    const [stats, setStats] = useState(null);
    const fileInputRef = useRef(null);
    const [isEditingName, setIsEditingName] = useState(false);
    const [editName, setEditName] = useState('');
    const nameInputRef = useRef(null);

    useEffect(() => {
        async function fetchStats() {
            try {
                const data = await getStats();
                setStats(data);
            } catch (err) {
                console.error('Failed to load stats:', err);
            }
        }
        fetchStats();
    }, []);

    const handleLogout = () => {
        logout();
        navigate('/login');
    };



    const startEditingName = () => {
        setEditName(user?.name || '');
        setIsEditingName(true);
        setTimeout(() => nameInputRef.current?.focus(), 50);
    };

    const saveName = () => {
        const trimmed = editName.trim();
        if (trimmed && trimmed !== user?.name) {
            updateUser({ name: trimmed });
        }
        setIsEditingName(false);
    };

    const cancelEditingName = () => {
        setIsEditingName(false);
    };

    const handleNameKeyDown = (e) => {
        if (e.key === 'Enter') saveName();
        if (e.key === 'Escape') cancelEditingName();
    };

    const formatDate = (str) => {
        if (!str) return '—';
        return new Date(str).toLocaleDateString('ru-RU', {
            day: 'numeric', month: 'long', year: 'numeric',
        });
    };

    return (
        <div className="profile-page">
            <div className="page-header">
                <h1>👤 Профиль</h1>
            </div>

            <div className="profile-layout">
                <div className="profile-card glass-card">
                    <div className="avatar-display-wrapper" style={{ margin: '0 auto 1.5rem', display: 'flex', justifyContent: 'center' }}>
                        {user?.avatar ? (
                            <img
                                src={user.avatar}
                                alt="Аватар"
                                className="profile-avatar-big profile-avatar-img"
                            />
                        ) : (
                            <div className="profile-avatar-big">
                                {user?.name?.charAt(0)?.toUpperCase() || '?'}
                            </div>
                        )}
                    </div>

                    {isEditingName ? (
                        <div className="name-edit-row">
                            <input
                                ref={nameInputRef}
                                type="text"
                                className="name-edit-input"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                                onKeyDown={handleNameKeyDown}
                                maxLength={50}
                                placeholder="Ваше имя"
                            />
                            <button className="name-edit-btn save" onClick={saveName} title="Сохранить">✓</button>
                            <button className="name-edit-btn cancel" onClick={cancelEditingName} title="Отмена">✕</button>
                        </div>
                    ) : (
                        <div className="name-display-column" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
                            <h2 className="profile-name" style={{ margin: 0, textAlign: 'center' }}>{user?.name || 'Пользователь'}</h2>
                            <button className="btn btn-secondary btn-sm" onClick={startEditingName} style={{ padding: '0.4rem 1rem', fontSize: '0.85rem' }}>
                                Изменить имя
                            </button>
                        </div>
                    )}

                    <p className="profile-email">{user?.email}</p>
                    <span className={`role-badge ${isTeacher ? 'role-teacher' : 'role-student'}`}>
                        {isTeacher ? '👨‍🏫 Учитель' : '🎓 Ученик'}
                    </span>
                    <p className="profile-date">
                        Зарегистрирован: {formatDate(user?.createdAt)}
                    </p>

                    <div style={{ margin: '1.5rem 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 500 }}>
                            Внешний вид
                        </span>
                        <button
                            className="btn btn-secondary btn-sm"
                            onClick={toggleTheme}
                            style={{ display: 'flex', gap: '8px', alignItems: 'center' }}
                        >
                            {theme === 'dark' ? '☀️ Светлая тема' : '🌙 Темная тема'}
                        </button>
                    </div>

                    <button className="btn btn-danger btn-full" onClick={handleLogout}>
                        🚪 Выйти из аккаунта
                    </button>
                </div>

                <div className="profile-stats glass-card">
                    <h3>📊 Статистика</h3>
                    {stats ? (
                        <div className="profile-stats-grid">
                            {isTeacher ? (
                                <>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.totalProblems}</div>
                                        <div className="profile-stat-label">Задач создано</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.totalSubmissions}</div>
                                        <div className="profile-stat-label">Решений получено</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.totalStudents}</div>
                                        <div className="profile-stat-label">Учеников</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.successRate}%</div>
                                        <div className="profile-stat-label">Успешных решений</div>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.solvedProblems}</div>
                                        <div className="profile-stat-label">Задач решено</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.totalProblems}</div>
                                        <div className="profile-stat-label">Всего задач</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.totalSubmissions}</div>
                                        <div className="profile-stat-label">Попыток</div>
                                    </div>
                                    <div className="profile-stat">
                                        <div className="profile-stat-value">{stats.successRate}%</div>
                                        <div className="profile-stat-label">Успешных</div>
                                    </div>
                                </>
                            )}
                        </div>
                    ) : (
                        <p>Загрузка статистики...</p>
                    )}
                </div>
            </div>
        </div>
    );
}
