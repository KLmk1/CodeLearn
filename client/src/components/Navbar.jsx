import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';

function getHomePath(role) {
    return role === 'student' ? '/contests' : '/problems';
}

export default function Navbar() {
    const { user, isAdmin, isTeacher, isStudent, logout } = useAuth();
    const location = useLocation();
    const navigate = useNavigate();
    const [menuOpen, setMenuOpen] = useState(false);
    const homePath = getHomePath(user?.role);

    function closeMenu() {
        setMenuOpen(false);
    }

    function handleLogout() {
        closeMenu();
        logout();
        navigate('/login');
    }

    function isActive(path) {
        return location.pathname === path || location.pathname.startsWith(`${path}/`);
    }

    return (
        <nav className="navbar">
            <div className="navbar-inner">
                <Link to={homePath} className="navbar-logo" onClick={closeMenu}>
                    <span className="logo-icon">86</span>
                    <span className="logo-text">CodeLearn</span>
                </Link>

                <button
                    type="button"
                    className="navbar-toggle"
                    onClick={() => setMenuOpen((previous) => !previous)}
                >
                    <span></span>
                    <span></span>
                    <span></span>
                </button>

                <div className={`navbar-menu ${menuOpen ? 'open' : ''}`}>
                    <div className="navbar-links">
                        {isStudent ? (
                            <>
                                <Link
                                    to="/contests"
                                    className={`nav-link ${isActive('/contests') ? 'active' : ''}`}
                                    onClick={closeMenu}
                                >
                                    {'\u041c\u043e\u0438 \u0437\u0430\u0434\u0430\u043d\u0438\u044f'}
                                </Link>
                                <Link
                                    to="/submissions"
                                    className={`nav-link ${isActive('/submissions') ? 'active' : ''}`}
                                    onClick={closeMenu}
                                >
                                    {'\u041f\u043e\u0441\u043b\u0435\u0434\u043d\u0438\u0435 \u0440\u0435\u0448\u0435\u043d\u0438\u044f'}
                                </Link>
                            </>
                        ) : (
                            <>
                                <Link
                                    to="/problems"
                                    className={`nav-link ${isActive('/problems') ? 'active' : ''}`}
                                    onClick={closeMenu}
                                >
                                    {'\u0417\u0430\u0434\u0430\u0447\u0438'}
                                </Link>

                                <Link
                                    to="/submissions"
                                    className={`nav-link ${isActive('/submissions') ? 'active' : ''}`}
                                    onClick={closeMenu}
                                >
                                    {'История отправок'}
                                </Link>

                                <Link
                                    to="/contests"
                                    className={`nav-link ${isActive('/contests') ? 'active' : ''}`}
                                    onClick={closeMenu}
                                >
                                    {'\u041a\u043e\u043d\u0442\u0435\u0441\u0442\u044b'}
                                </Link>

                                {(isAdmin || isTeacher) && (
                                    <>
                                        <Link
                                            to="/create-problem"
                                            className={`nav-link ${isActive('/create-problem') ? 'active' : ''}`}
                                            onClick={closeMenu}
                                        >
                                            {'\u041d\u043e\u0432\u0430\u044f \u0437\u0430\u0434\u0430\u0447\u0430'}
                                        </Link>

                                        <Link
                                            to="/groups"
                                            className={`nav-link ${isActive('/groups') ? 'active' : ''}`}
                                            onClick={closeMenu}
                                        >
                                            {'\u0413\u0440\u0443\u043f\u043f\u044b'}
                                        </Link>

                                        {isTeacher && (
                                            <Link
                                                to="/students"
                                                className={`nav-link ${isActive('/students') ? 'active' : ''}`}
                                                onClick={closeMenu}
                                            >
                                                {'\u0423\u0447\u0435\u043d\u0438\u043a\u0438'}
                                            </Link>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>

                    <div className="navbar-user">
                        <Link
                            to="/profile"
                            className={`nav-profile ${isActive('/profile') ? 'active' : ''}`}
                            onClick={closeMenu}
                        >
                            {user?.avatar ? (
                                <img src={user.avatar} alt="" className="avatar avatar-img" />
                            ) : (
                                <div className="avatar">
                                    {user?.name?.charAt(0)?.toUpperCase() || '?'}
                                </div>
                            )}
                            <span className="user-name">
                                {user?.name || '\u041f\u0440\u043e\u0444\u0438\u043b\u044c'}
                            </span>
                        </Link>
                    </div>
                </div>
            </div>
        </nav>
    );
}
