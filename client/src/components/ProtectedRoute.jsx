import { Navigate } from 'react-router-dom';

import { useAuth } from '../context/AuthContext';

function getHomePathForRole(role) {
    return role === 'student' ? '/contests' : '/problems';
}

export default function ProtectedRoute({ children, requiredRole }) {
    const { isAuthenticated, user, loading } = useAuth();

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
            </div>
        );
    }

    if (!isAuthenticated) {
        return <Navigate to="/login" replace />;
    }

    const allowedRoles = Array.isArray(requiredRole)
        ? requiredRole
        : requiredRole
            ? [requiredRole]
            : [];

    if (allowedRoles.length > 0 && !allowedRoles.includes(user?.role)) {
        return <Navigate to={getHomePathForRole(user?.role)} replace />;
    }

    return children;
}
