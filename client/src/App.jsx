import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import LoginPage from './pages/LoginPage';
import ProblemsPage from './pages/ProblemsPage';
import ProblemSolvePage from './pages/ProblemSolvePage';
import SubmissionsPage from './pages/SubmissionsPage';
import CreateProblemPage from './pages/CreateProblemPage';
import ProfilePage from './pages/ProfilePage';
import GroupsPage from './pages/GroupsPage';
import GroupDetailPage from './pages/GroupDetailPage';
import StudentsPage from './pages/StudentsPage';
import ContestsPage from './pages/ContestsPage';
import ContestCreatePage from './pages/ContestCreatePage';
import ContestDetailPage from './pages/ContestDetailPage';
import NotFoundPage from './pages/NotFoundPage';

function PageLoader() {
    return (
        <div className="page-loader">
            <div className="spinner"></div>
        </div>
    );
}

function getHomePathForRole(role) {
    return role === 'student' ? '/contests' : '/problems';
}

function GuestRoute({ children }) {
    const { isAuthenticated, loading, user } = useAuth();

    if (loading) {
        return <PageLoader />;
    }

    return isAuthenticated ? <Navigate to={getHomePathForRole(user?.role)} replace /> : children;
}

function IndexRoute() {
    const { isAuthenticated, loading, user } = useAuth();

    if (loading) {
        return <PageLoader />;
    }

    return <Navigate to={isAuthenticated ? getHomePathForRole(user?.role) : '/login'} replace />;
}

function AppRoutes() {
    return (
        <Routes>
            <Route
                path="/login"
                element={
                    <GuestRoute>
                        <LoginPage />
                    </GuestRoute>
                }
            />
            <Route path="/register" element={<Navigate to="/login" replace />} />

            <Route
                element={
                    <ProtectedRoute>
                        <Layout />
                    </ProtectedRoute>
                }
            >
                <Route
                    path="/problems"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <ProblemsPage />
                        </ProtectedRoute>
                    }
                />
                <Route path="/problems/:id" element={<ProblemSolvePage />} />
                <Route
                    path="/submissions"
                    element={<SubmissionsPage />}
                />
                <Route
                    path="/progress"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <Navigate to="/groups" replace />
                        </ProtectedRoute>
                    }
                />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/contests" element={<ContestsPage />} />
                <Route path="/contests/:id" element={<ContestDetailPage />} />
                <Route
                    path="/contests/new"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <ContestCreatePage />
                        </ProtectedRoute>
                    }
                />

                <Route
                    path="/create-problem"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <CreateProblemPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/groups"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <GroupsPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/groups/:id"
                    element={
                        <ProtectedRoute requiredRole={['teacher', 'admin']}>
                            <GroupDetailPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/students"
                    element={
                        <ProtectedRoute requiredRole="teacher">
                            <StudentsPage />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/create-student"
                    element={
                        <ProtectedRoute requiredRole="teacher">
                            <Navigate to="/students" replace />
                        </ProtectedRoute>
                    }
                />
                <Route
                    path="/students/create"
                    element={
                        <ProtectedRoute requiredRole="teacher">
                            <Navigate to="/students" replace />
                        </ProtectedRoute>
                    }
                />
            </Route>

            <Route path="/" element={<IndexRoute />} />
            <Route path="*" element={<NotFoundPage />} />
        </Routes>
    );
}

export default function App() {
    return (
        <BrowserRouter>
            <ThemeProvider>
                <AuthProvider>
                    <AppRoutes />
                </AuthProvider>
            </ThemeProvider>
        </BrowserRouter>
    );
}
