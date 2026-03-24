import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';

export default function Layout() {
    return (
        <div className="app-layout">
            <Navbar />
            <main className="main-content">
                <Outlet />
            </main>
            <footer className="app-footer">
                <p>© 2026 CodeLearn — Платформа для изучения программирования</p>
            </footer>
        </div>
    );
}
