import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import ContestBuilderForm from '../components/ContestBuilderForm';

export default function ContestCreatePage() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();

    const fromGroupId = searchParams.get('fromGroupId') || '';
    const backHref = fromGroupId ? `/groups/${fromGroupId}` : '/contests';

    return (
        <div className="contest-create-page">
            <div className="page-header">
                <Link to={backHref} className="back-link">Назад</Link>
                <h1>🏗️ Сборка контеста</h1>
                <p className="page-subtitle">
                    Полноценная страница вместо оверлея: здесь удобнее импортировать большой пакет,
                    просматривать задачи и спокойно собирать контест по реальному сценарию.
                </p>
            </div>

            <div className="contest-create-page-layout">
                <ContestBuilderForm
                    showExampleHint
                    examplePath="backend/problems_example"
                    onCreated={(createdContest) => {
                        navigate(`/contests/${createdContest.id}`);
                    }}
                />
            </div>
        </div>
    );
}
