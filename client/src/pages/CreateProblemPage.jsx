import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createProblem, TOPICS } from '../api';


export default function CreateProblemPage() {
    const navigate = useNavigate();


    const [title, setTitle] = useState('');
    const [statement, setStatement] = useState('');
    const [timeLimit, setTimeLimit] = useState(1000);
    const [memoryLimit, setMemoryLimit] = useState(256);
    const [difficulty, setDifficulty] = useState('easy');
    const [topic, setTopic] = useState('other');
    const [customTopic, setCustomTopic] = useState('');
    const [tests, setTests] = useState([{ input: '', output: '', isSample: true }]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');



    const addTest = () => setTests([...tests, { input: '', output: '', isSample: false }]);
    const removeTest = (index) => tests.length > 1 && setTests(tests.filter((_, i) => i !== index));
    const updateTest = (index, field, value) => {
        const updated = [...tests];
        updated[index] = { ...updated[index], [field]: value };
        setTests(updated);
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (!title.trim()) { setError('Введите название задачи'); return; }
        if (!statement.trim()) { setError('Введите условие задачи'); return; }
        if (topic === 'other' && !customTopic.trim()) { setError('Введите название своей темы'); return; }
        if (tests.some(t => !t.input.trim() || !t.output.trim())) { setError('Заполните все тесты (вход и выход)'); return; }


        const finalTopic = topic === 'other' ? customTopic.trim() : topic;
        setLoading(true);
        try {
            await createProblem({
                title, statement,
                timeLimit: Number(timeLimit),
                memoryLimit: Number(memoryLimit),
                difficulty,
                topic: finalTopic,
                tests,

            });
            navigate('/problems');
        } catch (err) { setError(err.message); } finally { setLoading(false); }
    };

    return (
        <div className="create-problem-page">
            <div className="page-header">
                <h1>✏️ Новая задача в пуле</h1>
                <p className="page-subtitle">Создайте задачу один раз, чтобы потом использовать ее отдельно или включать в контесты</p>
            </div>

            <div className="glass-card creation-context-card">
                <h3>Когда использовать эту страницу</h3>
                <div className="creation-context-grid">
                    <div className="creation-context-item">
                        <strong>Авторская одиночная задача</strong>
                        <span>Удобно завести ее здесь и потом переиспользовать в нескольких контестах.</span>
                    </div>
                    <div className="creation-context-item">
                        <strong>База задач группы</strong>
                        <span>После создания задача попадет в общий пул и останется доступной для дальнейшей сборки контестов.</span>
                    </div>
                    <div className="creation-context-item">
                        <strong>Пакет из папки</strong>
                        <span>Если задач сразу много, удобнее импортировать их прямо на экране создания контеста.</span>
                    </div>
                </div>
            </div>

            <form className="create-form glass-card" onSubmit={handleSubmit}>
                {error && <div className="alert alert-error">{error}</div>}

                <div className="form-group">
                    <label htmlFor="title">Название задачи</label>
                    <input
                        id="title"
                        type="text"
                        placeholder="Например: Сумма двух чисел"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                    />
                </div>

                <div className="form-group">
                    <label htmlFor="statement">Условие задачи</label>
                    <textarea
                        id="statement"
                        placeholder="Опишите условие задачи. Можно использовать ### для заголовков."
                        value={statement}
                        onChange={(e) => setStatement(e.target.value)}
                        rows={8}
                        required
                    />
                </div>

                <div className="form-row">
                    <div className="form-group">
                        <label htmlFor="timeLimit">Лимит времени (мс)</label>
                        <input
                            id="timeLimit"
                            type="number"
                            min={100}
                            max={10000}
                            value={timeLimit}
                            onChange={(e) => setTimeLimit(e.target.value)}
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="memoryLimit">Лимит памяти (МБ)</label>
                        <input
                            id="memoryLimit"
                            type="number"
                            min={16}
                            max={1024}
                            value={memoryLimit}
                            onChange={(e) => setMemoryLimit(e.target.value)}
                        />
                    </div>
                    <div className="form-group">
                        <label htmlFor="difficulty">Сложность</label>
                        <select
                            id="difficulty"
                            value={difficulty}
                            onChange={(e) => setDifficulty(e.target.value)}
                        >
                            <option value="easy">Лёгкая</option>
                            <option value="medium">Средняя</option>
                            <option value="hard">Сложная</option>
                        </select>
                    </div>
                    <div className="form-group">
                        <label htmlFor="topic">Тема</label>
                        <select
                            id="topic"
                            value={topic}
                            onChange={(e) => setTopic(e.target.value)}
                            style={{ marginBottom: topic === 'other' ? '0.5rem' : '0' }}
                        >
                            {Object.entries(TOPICS || {}).map(([key, { text, emoji }]) => (
                                <option key={key} value={key}>{emoji} {text}</option>
                            ))}
                        </select>
                        {topic === 'other' && (
                            <input
                                type="text"
                                placeholder="Введите свою тему..."
                                value={customTopic}
                                onChange={(e) => setCustomTopic(e.target.value)}
                                autoFocus
                            />
                        )}
                    </div>
                </div>



                <div className="tests-section">
                    <div className="tests-header">
                        <h3>Тесты</h3>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={addTest}>
                            + Добавить тест
                        </button>
                    </div>

                    {tests.map((test, index) => (
                        <div key={index} className="test-card">
                            <div className="test-card-header">
                                <span className="test-number">Тест #{index + 1}</span>
                                <div className="test-actions">
                                    <label className="checkbox-label">
                                        <input
                                            type="checkbox"
                                            checked={test.isSample}
                                            onChange={(e) => updateTest(index, 'isSample', e.target.checked)}
                                        />
                                        Пример (виден ученикам)
                                    </label>
                                    {tests.length > 1 && (
                                        <button
                                            type="button"
                                            className="btn-remove"
                                            onClick={() => removeTest(index)}
                                        >
                                            🗑
                                        </button>
                                    )}
                                </div>
                            </div>
                            <div className="test-card-body">
                                <div className="form-group">
                                    <label>Входные данные</label>
                                    <textarea
                                        placeholder="Входные данные теста"
                                        value={test.input}
                                        onChange={(e) => updateTest(index, 'input', e.target.value)}
                                        rows={3}
                                    />
                                </div>
                                <div className="form-group">
                                    <label>Ожидаемый вывод</label>
                                    <textarea
                                        placeholder="Ожидаемый вывод"
                                        value={test.output}
                                        onChange={(e) => updateTest(index, 'output', e.target.value)}
                                        rows={3}
                                    />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>

                <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                    {loading ? <span className="spinner-sm"></span> : '📝 Сохранить задачу в пул'}
                </button>
            </form>
        </div>
    );
}

