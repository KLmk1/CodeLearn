import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
    const [loginValue, setLoginValue] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const { login } = useAuth();
    const navigate = useNavigate();

    async function handleSubmit(event) {
        event.preventDefault();
        setError('');
        setLoading(true);

        try {
            const authenticatedUser = await login(loginValue, password);
            navigate(authenticatedUser?.role === 'student' ? '/contests' : '/problems');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="auth-page">
            <div className="auth-container">
                <div className="auth-header">
                    <div className="auth-logo">Code</div>
                    <h1>CodeLearn</h1>
                    <p>Регистрация отключена. Используйте логин и пароль, которые выдал учитель.</p>
                </div>

                <form className="auth-form" onSubmit={handleSubmit}>
                    <h2>Вход</h2>

                    {error && <div className="alert alert-error">{error}</div>}

                    <div className="form-group">
                        <label htmlFor="login">Логин или email</label>
                        <input
                            id="login"
                            type="text"
                            placeholder="teacher@test.com или ivan-7a"
                            value={loginValue}
                            onChange={(event) => setLoginValue(event.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Пароль</label>
                        <input
                            id="password"
                            type="password"
                            placeholder="Введите пароль"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            required
                        />
                    </div>

                    <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                        {loading ? <span className="spinner-sm"></span> : 'Войти'}
                    </button>

                    <div className="demo-credentials">
                        <p>Чтобы получить аккаунт, обратитесь к учителю, чтобы получить данные от аккаунта.</p>
                    </div>
                </form>
            </div>
        </div>
    );
}
