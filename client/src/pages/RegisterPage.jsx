import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { GOOGLE_CLIENT_ID } from '../api/config';

const hasGoogleClientId = GOOGLE_CLIENT_ID && GOOGLE_CLIENT_ID !== 'YOUR_GOOGLE_CLIENT_ID_HERE';

// Conditionally import useGoogleLogin to avoid crash when GoogleOAuthProvider is absent
let useGoogleLogin = () => () => { };
if (hasGoogleClientId) {
    try {
        const mod = await import('@react-oauth/google');
        useGoogleLogin = mod.useGoogleLogin;
    } catch {
        // Google OAuth not available
    }
}

export default function RegisterPage() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('student');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [googleLoading, setGoogleLoading] = useState(false);
    const [showRoleSelect, setShowRoleSelect] = useState(false);
    const [googleCredential, setGoogleCredential] = useState(null);
    const [selectedRole, setSelectedRole] = useState('student');
    const { register, loginWithGoogle } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        if (password.length < 6) {
            setError('Пароль должен быть не менее 6 символов');
            return;
        }
        setLoading(true);
        try {
            await register(email, password, name, role);
            navigate('/problems');
        } catch (err) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleGoogleSuccess = async (tokenResponse) => {
        setError('');
        const credential = tokenResponse.access_token || tokenResponse.credential || 'mock_google_token';
        // Show role selection first for registration
        setGoogleCredential(credential);
        setShowRoleSelect(true);
    };

    const handleGoogleError = () => {
        setError('Ошибка регистрации через Google. Попробуйте снова.');
    };

    const handleMockGoogle = () => {
        setGoogleCredential('mock_google_token');
        setShowRoleSelect(true);
    };

    const handleRoleConfirm = async () => {
        setError('');
        setGoogleLoading(true);
        try {
            await loginWithGoogle(googleCredential, selectedRole);
            navigate('/problems');
        } catch (err) {
            setError(err.message);
        } finally {
            setGoogleLoading(false);
            setShowRoleSelect(false);
        }
    };

    const googleLogin = useGoogleLogin({
        onSuccess: handleGoogleSuccess,
        onError: handleGoogleError,
    });

    return (
        <div className="auth-page">
            <div className="auth-container">
                <div className="auth-header">
                    <div className="auth-logo">⟨/⟩</div>
                    <h1>CodeLearn</h1>
                    <p>Платформа для изучения программирования</p>
                </div>

                <form className="auth-form" onSubmit={handleSubmit}>
                    <h2>Регистрация</h2>

                    {error && <div className="alert alert-error">{error}</div>}

                    {/* Google Sign-In Button */}
                    <button
                        type="button"
                        className="google-btn"
                        onClick={hasGoogleClientId ? () => googleLogin() : handleMockGoogle}
                        disabled={googleLoading}
                    >
                        {googleLoading ? (
                            <span className="spinner-sm"></span>
                        ) : (
                            <>
                                <svg className="google-icon" viewBox="0 0 24 24" width="20" height="20">
                                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4" />
                                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                </svg>
                                Зарегистрироваться через Google
                            </>
                        )}
                    </button>

                    <div className="auth-divider">
                        <span>или</span>
                    </div>

                    <div className="form-group">
                        <label htmlFor="name">Имя</label>
                        <input
                            id="name"
                            type="text"
                            placeholder="Ваше имя"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="email">Email</label>
                        <input
                            id="email"
                            type="email"
                            placeholder="your@email.com"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                        />
                    </div>

                    <div className="form-group">
                        <label htmlFor="password">Пароль</label>
                        <input
                            id="password"
                            type="password"
                            placeholder="Минимум 6 символов"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            required
                            minLength={6}
                        />
                    </div>

                    <div className="form-group">
                        <label>Роль</label>
                        <div className="role-toggle">
                            <button
                                type="button"
                                className={`role-btn ${role === 'student' ? 'active' : ''}`}
                                onClick={() => setRole('student')}
                            >
                                🎓 Ученик
                            </button>
                            <button
                                type="button"
                                className={`role-btn ${role === 'teacher' ? 'active' : ''}`}
                                onClick={() => setRole('teacher')}
                            >
                                👨‍🏫 Учитель
                            </button>
                        </div>
                    </div>

                    <button type="submit" className="btn btn-primary btn-full" disabled={loading}>
                        {loading ? <span className="spinner-sm"></span> : 'Зарегистрироваться'}
                    </button>

                    <p className="auth-switch">
                        Уже есть аккаунт?{' '}
                        <Link to="/login">Войти</Link>
                    </p>
                </form>
            </div>

            {/* Role Selection Modal */}
            {showRoleSelect && (
                <div className="modal-overlay" onClick={() => setShowRoleSelect(false)}>
                    <div className="modal-content role-modal" onClick={e => e.stopPropagation()}>
                        <h3>Добро пожаловать!</h3>
                        <p>Выберите вашу роль для регистрации:</p>
                        <div className="role-toggle">
                            <button
                                type="button"
                                className={`role-btn ${selectedRole === 'student' ? 'active' : ''}`}
                                onClick={() => setSelectedRole('student')}
                            >
                                🎓 Ученик
                            </button>
                            <button
                                type="button"
                                className={`role-btn ${selectedRole === 'teacher' ? 'active' : ''}`}
                                onClick={() => setSelectedRole('teacher')}
                            >
                                👨‍🏫 Учитель
                            </button>
                        </div>
                        <button
                            className="btn btn-primary btn-full"
                            onClick={handleRoleConfirm}
                            disabled={googleLoading}
                            style={{ marginTop: '1rem' }}
                        >
                            {googleLoading ? <span className="spinner-sm"></span> : 'Продолжить'}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
