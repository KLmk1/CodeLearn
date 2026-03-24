import { Link } from 'react-router-dom';

export default function NotFoundPage() {
    return (
        <div className="notfound-page">
            <div className="notfound-content">
                <div className="notfound-code">404</div>
                <h1>Страница не найдена</h1>
                <p>Кажется, вы забрели не туда. Такой страницы не существует.</p>
                <Link to="/problems" className="btn btn-primary">
                    ← Вернуться к задачам
                </Link>
            </div>
        </div>
    );
}
