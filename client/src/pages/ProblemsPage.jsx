import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getProblems, getMySubmissions } from '../api';
import { TOPICS } from '../api/mockData';

export default function ProblemsPage() {
    const [problems, setProblems] = useState([]);
    const [solvedIds, setSolvedIds] = useState(new Set());
    const [search, setSearch] = useState('');
    const [filterDifficulty, setFilterDifficulty] = useState('all');
    const [filterTopic, setFilterTopic] = useState('all');
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        async function fetchData() {
            try {
                const [probs, subs] = await Promise.all([getProblems(), getMySubmissions()]);
                setProblems(probs);
                const solved = new Set(
                    subs.filter(s => s.status === 'OK').map(s => s.problemId)
                );
                setSolvedIds(solved);
            } catch (err) {
                console.error('Failed to load problems:', err);
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, []);

    const filtered = problems.filter(p => {
        const matchesSearch = p.title.toLowerCase().includes(search.toLowerCase());
        const matchesDifficulty = filterDifficulty === 'all' || p.difficulty === filterDifficulty;
        const matchesTopic = filterTopic === 'all' || p.topic === filterTopic;
        return matchesSearch && matchesDifficulty && matchesTopic;
    });

    const difficultyLabel = {
        easy: { text: 'Легкая', className: 'badge-easy' },
        medium: { text: 'Средняя', className: 'badge-medium' },
        hard: { text: 'Сложная', className: 'badge-hard' },
    };

    const uniqueCustomTopics = Array.from(
        new Set(problems.map(p => p.topic).filter(t => t && !TOPICS[t] && t !== 'other'))
    ).sort();

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка задач...</p>
            </div>
        );
    }

    return (
        <div className="problems-page">
            <div className="page-header">
                <h1>📋 Список задач</h1>
                <p className="page-subtitle">Выбери задачу и начни решать</p>
            </div>

            <div className="filters-bar">
                <div className="search-box">
                    <span className="search-icon">🔍</span>
                    <input
                        type="text"
                        placeholder="Поиск по названию..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>
                <div className="filter-buttons">
                    {['all', 'easy', 'medium', 'hard'].map(d => (
                        <button
                            key={d}
                            className={`filter-btn ${filterDifficulty === d ? 'active' : ''}`}
                            onClick={() => setFilterDifficulty(d)}
                        >
                            {d === 'all' ? 'Все' : difficultyLabel[d].text}
                        </button>
                    ))}
                </div>
            </div>

            <div className="filters-bar topic-filters">
                <div className="filter-buttons">
                    <button
                        className={`filter-btn ${filterTopic === 'all' ? 'active' : ''}`}
                        onClick={() => setFilterTopic('all')}
                    >
                        🏷️ Все темы
                    </button>
                    {Object.entries(TOPICS).map(([key, { text, emoji }]) => (
                        <button
                            key={key}
                            className={`filter-btn ${filterTopic === key ? 'active' : ''}`}
                            onClick={() => setFilterTopic(key)}
                        >
                            {emoji} {text}
                        </button>
                    ))}
                    {uniqueCustomTopics.map(topic => (
                        <button
                            key={topic}
                            className={`filter-btn ${filterTopic === topic ? 'active' : ''}`}
                            onClick={() => setFilterTopic(topic)}
                        >
                            🏷️ {topic}
                        </button>
                    ))}
                </div>
            </div>

            {filtered.length === 0 ? (
                <div className="empty-state">
                    <div className="empty-icon">📭</div>
                    <h3>Задач не найдено</h3>
                    <p>Попробуйте изменить фильтры поиска</p>
                </div>
            ) : (
                <div className="problems-grid">
                    {filtered.map((problem, index) => (
                        <Link
                            to={`/problems/${problem.id}`}
                            key={problem.id}
                            className="problem-card"
                            style={{ animationDelay: `${index * 0.05}s` }}
                        >
                            <div className="problem-card-header">
                                <span className="problem-id">#{problem.id}</span>
                                {solvedIds.has(problem.id) && (
                                    <span className="solved-badge">✅ Решена</span>
                                )}
                            </div>
                            <h3 className="problem-title">{problem.title}</h3>
                            <div className="problem-card-footer">
                                <div className="problem-badges">
                                    <span className={`badge ${difficultyLabel[problem.difficulty]?.className || ''}`}>
                                        {difficultyLabel[problem.difficulty]?.text || problem.difficulty}
                                    </span>
                                    {problem.topic && (
                                        <span className={`badge badge-topic badge-topic-${TOPICS[problem.topic] ? problem.topic : 'custom'}`}>
                                            {TOPICS[problem.topic]?.emoji || '🏷️'} {TOPICS[problem.topic]?.text || problem.topic}
                                        </span>
                                    )}
                                </div>
                                <div className="problem-limits">
                                    <span>⏱ {problem.timeLimit}мс</span>
                                    <span>💾 {problem.memoryLimit}МБ</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}
