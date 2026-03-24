import { useEffect, useMemo, useRef, useState } from 'react';

import {
    createStudent,
    deleteStudent,
    getGroups,
    getStudents,
    importStudents,
    updateStudent,
} from '../api';
import {
    downloadStudentsExcelTemplate,
    parseStudentsExcelFile,
} from '../utils/studentImport';

const EMPTY_FORM = {
    firstName: '',
    lastName: '',
    login: '',
    password: '',
};

function getStudentLogin(student) {
    return student?.login || student?.email || '';
}

function getStudentNameParts(student) {
    const firstName = String(student?.firstName || '').trim();
    const lastName = String(student?.lastName || '').trim();

    if (firstName || lastName) {
        return { firstName, lastName };
    }

    const fallbackName = String(student?.name || '').trim();

    if (!fallbackName) {
        return { firstName: '', lastName: '' };
    }

    const [derivedFirstName, ...rest] = fallbackName.split(/\s+/);

    return {
        firstName: derivedFirstName || '',
        lastName: rest.join(' ').trim(),
    };
}

function getStudentFullName(student) {
    const { firstName, lastName } = getStudentNameParts(student);
    const fullName = [firstName, lastName].filter(Boolean).join(' ').trim();
    return fullName || student?.name || getStudentLogin(student);
}

function formatDate(value) {
    if (!value) {
        return 'Не указана';
    }

    return new Date(value).toLocaleDateString('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });
}

function formatImportErrorDetails(error) {
    if (error?.login) {
        return `Логин: ${error.login}`;
    }

    return 'Логин не указан';
}

function formatImportedGroups(groups) {
    if (!Array.isArray(groups) || groups.length === 0) {
        return '';
    }

    if (groups.length === 1) {
        return ` и добавлено в группу «${groups[0].name}»`;
    }

    return ` и добавлено в ${groups.length} группы`;
}

export default function StudentsPage() {
    const fileInputRef = useRef(null);

    const [students, setStudents] = useState([]);
    const [availableGroups, setAvailableGroups] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadingGroups, setLoadingGroups] = useState(false);
    const [search, setSearch] = useState('');
    const [pageError, setPageError] = useState('');
    const [groupsError, setGroupsError] = useState('');
    const [importError, setImportError] = useState('');
    const [formError, setFormError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [modalMode, setModalMode] = useState(null);
    const [selectedStudent, setSelectedStudent] = useState(null);
    const [selectedImportGroupIds, setSelectedImportGroupIds] = useState([]);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [importing, setImporting] = useState(false);
    const [downloadingTemplate, setDownloadingTemplate] = useState(false);
    const [importReport, setImportReport] = useState(null);

    useEffect(() => {
        fetchStudents();
        fetchGroups();
    }, []);

    useEffect(() => {
        if (!successMsg) {
            return undefined;
        }

        const timeoutId = window.setTimeout(() => setSuccessMsg(''), 3000);
        return () => window.clearTimeout(timeoutId);
    }, [successMsg]);

    useEffect(() => {
        setSelectedImportGroupIds((previous) => previous.filter((groupId) => (
            availableGroups.some((group) => Number(group.id) === groupId)
        )));
    }, [availableGroups]);

    const filteredStudents = useMemo(() => {
        const query = search.trim().toLowerCase();

        if (!query) {
            return students;
        }

        return students.filter((student) => {
            const groups = (student.groups || []).map((group) => group.name.toLowerCase()).join(' ');
            return [
                getStudentFullName(student),
                student.firstName || '',
                student.lastName || '',
                getStudentLogin(student),
                groups,
            ].some((value) => value.toLowerCase().includes(query));
        });
    }, [search, students]);

    const selectedImportGroups = useMemo(
        () => availableGroups.filter((group) => selectedImportGroupIds.includes(Number(group.id))),
        [availableGroups, selectedImportGroupIds],
    );

    const trimmedSearch = search.trim();
    const hasSearch = Boolean(trimmedSearch);
    const isImportModal = modalMode === 'import';
    const isModalBusy = saving || importing;

    async function fetchStudents() {
        setLoading(true);

        try {
            const data = await getStudents();
            setStudents(data);
            setPageError('');
        } catch (requestError) {
            console.error('Failed to load students:', requestError);
            setPageError(requestError.message);
        } finally {
            setLoading(false);
        }
    }

    async function fetchGroups() {
        setLoadingGroups(true);

        try {
            const data = await getGroups();
            setAvailableGroups(Array.isArray(data) ? data : []);
            setGroupsError('');
        } catch (requestError) {
            console.error('Failed to load groups for import:', requestError);
            setAvailableGroups([]);
            setGroupsError(requestError.message);
        } finally {
            setLoadingGroups(false);
        }
    }

    function openCreateModal() {
        setSelectedStudent(null);
        setForm(EMPTY_FORM);
        setFormError('');
        setImportError('');
        setModalMode('create');
    }

    function openEditModal(student) {
        const { firstName, lastName } = getStudentNameParts(student);
        setSelectedStudent(student);
        setForm({
            firstName,
            lastName,
            login: getStudentLogin(student),
            password: '',
        });
        setFormError('');
        setImportError('');
        setModalMode('edit');
    }

    function openImportModal() {
        setSelectedStudent(null);
        setForm(EMPTY_FORM);
        setFormError('');
        setImportError('');
        setModalMode('import');
    }

    function closeModal(force = false) {
        if (isModalBusy && !force) {
            return;
        }

        setModalMode(null);
        setSelectedStudent(null);
        setForm(EMPTY_FORM);
        setFormError('');
        setImportError('');
    }

    function showSuccess(message) {
        setSuccessMsg(message);
    }

    function openImportDialog() {
        setImportError('');
        fileInputRef.current?.click();
    }

    async function handleDownloadTemplate() {
        setDownloadingTemplate(true);
        setImportError('');

        try {
            await downloadStudentsExcelTemplate();
        } catch (requestError) {
            console.error('Failed to download student import template:', requestError);
            setImportError(requestError.message || 'Не удалось скачать пример Excel.');
        } finally {
            setDownloadingTemplate(false);
        }
    }

    function toggleImportGroup(groupId) {
        setSelectedImportGroupIds((previous) => (
            previous.includes(groupId)
                ? previous.filter((value) => value !== groupId)
                : [...previous, groupId]
        ));
    }

    function clearSelectedImportGroups() {
        setSelectedImportGroupIds([]);
    }

    async function handleImportFileChange(event) {
        const [file] = Array.from(event.target.files || []);
        event.target.value = '';

        if (!file) {
            return;
        }

        setImporting(true);
        setPageError('');
        setImportError('');
        setImportReport(null);

        try {
            const { students: importedRows } = await parseStudentsExcelFile(file);
            const report = await importStudents(importedRows, {
                groupIds: selectedImportGroups.map((group) => group.id),
            });
            const importedGroups = Array.isArray(report.groups) ? report.groups : selectedImportGroups;

            setImportReport({
                ...report,
                fileName: file.name,
                groups: importedGroups,
            });

            if (report.createdCount > 0) {
                await fetchStudents();
            }

            if (report.createdCount === 0) {
                setPageError('Не удалось импортировать ни одного ученика. Проверьте отчет ниже.');
                setSuccessMsg('');
                closeModal(true);
                return;
            }

            if ((report.errors || []).length > 0) {
                showSuccess(`Импорт завершён частично: создано ${report.createdCount} из ${report.totalRows}${formatImportedGroups(importedGroups)}.`);
                closeModal(true);
                return;
            }

            showSuccess(`Импорт завершён: создано ${report.createdCount} учеников${formatImportedGroups(importedGroups)}.`);
            closeModal(true);
        } catch (requestError) {
            console.error('Failed to import students:', requestError);
            setImportError(requestError.message);
        } finally {
            setImporting(false);
        }
    }

    async function handleSubmit(event) {
        event.preventDefault();

        const normalizedLogin = form.login.trim();
        const normalizedFirstName = form.firstName.trim();
        const normalizedLastName = form.lastName.trim();

        if (!normalizedLogin) {
            setFormError('Введите логин ученика.');
            return;
        }

        if (!normalizedFirstName) {
            setFormError('Введите имя ученика.');
            return;
        }

        if (!normalizedLastName) {
            setFormError('Введите фамилию ученика.');
            return;
        }

        if (modalMode === 'create' && form.password.trim().length < 6) {
            setFormError('Пароль должен быть не короче 6 символов.');
            return;
        }

        if (modalMode === 'edit' && form.password.trim() && form.password.trim().length < 6) {
            setFormError('Новый пароль должен быть не короче 6 символов.');
            return;
        }

        setSaving(true);
        setFormError('');

        try {
            if (modalMode === 'create') {
                await createStudent({
                    firstName: normalizedFirstName,
                    lastName: normalizedLastName,
                    login: normalizedLogin,
                    password: form.password,
                });
                showSuccess('Аккаунт ученика создан.');
            } else if (selectedStudent) {
                await updateStudent(selectedStudent.id, {
                    firstName: normalizedFirstName,
                    lastName: normalizedLastName,
                    login: normalizedLogin,
                    password: form.password,
                });
                showSuccess('Данные ученика обновлены.');
            }

            closeModal(true);
            await fetchStudents();
        } catch (requestError) {
            setFormError(requestError.message);
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(student) {
        const confirmed = window.confirm(
            `Удалить аккаунт ${getStudentFullName(student)}? Это также уберет ученика из групп и удалит его отправки.`,
        );

        if (!confirmed) {
            return;
        }

        setDeletingId(student.id);
        setPageError('');

        try {
            await deleteStudent(student.id);
            showSuccess('Аккаунт ученика удален.');
            await fetchStudents();
        } catch (requestError) {
            setPageError(requestError.message);
        } finally {
            setDeletingId(null);
        }
    }

    function renderImportPanel() {
        return (
            <div className="students-import-panel students-import-panel-modal">
                <div className="students-import-panel-header">
                    <span className="students-search-label">Импорт Excel</span>
                    <span className="students-toolbar-pill">.xlsx / .xls</span>
                </div>

                <p className="students-import-copy">
                    Загрузите файл с колонками <code>имя</code>, <code>фамилия</code>,
                    <code> логин</code>, <code>пароль</code>. Первая строка должна
                    содержать заголовки, пустые строки будут пропущены автоматически.
                </p>

                <div className="students-import-groups">
                    <div className="students-import-groups-head">
                        <span className="students-import-groups-title">
                            Куда добавить новых учеников после импорта
                        </span>
                        {selectedImportGroupIds.length > 0 && (
                            <button
                                type="button"
                                className="students-import-groups-clear"
                                onClick={clearSelectedImportGroups}
                            >
                                Очистить выбор
                            </button>
                        )}
                    </div>

                    {loadingGroups ? (
                        <p className="students-import-group-empty">
                            Загружаем список групп...
                        </p>
                    ) : groupsError ? (
                        <p className="students-import-group-empty">
                            Не удалось загрузить группы: {groupsError}
                        </p>
                    ) : availableGroups.length === 0 ? (
                        <p className="students-import-group-empty">
                            У вас пока нет групп. Импорт пройдет без автоматического распределения.
                        </p>
                    ) : (
                        <div className="students-import-group-list">
                            {availableGroups.map((group) => {
                                const isSelected = selectedImportGroupIds.includes(Number(group.id));

                                return (
                                    <label
                                        key={group.id}
                                        className={`students-import-group-option ${isSelected ? 'is-selected' : ''}`}
                                    >
                                        <input
                                            type="checkbox"
                                            checked={isSelected}
                                            onChange={() => toggleImportGroup(Number(group.id))}
                                        />
                                        <span className="students-import-group-name">{group.name}</span>
                                        <span className="students-import-group-meta">
                                            {group.studentCount} уч.
                                        </span>
                                    </label>
                                );
                            })}
                        </div>
                    )}
                </div>

                {importError && <div className="alert alert-error">{importError}</div>}

                <div className="students-import-actions">
                    <div className="students-import-actions-row">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={openImportDialog}
                            disabled={importing}
                        >
                            {importing ? 'Обрабатываем файл...' : 'Выбрать Excel-файл'}
                        </button>
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={handleDownloadTemplate}
                            disabled={downloadingTemplate}
                        >
                            {downloadingTemplate ? 'Готовим пример...' : 'Скачать пример Excel'}
                        </button>
                    </div>
                    <span className="students-import-note">
                        Все выбранные группы получат каждого нового ученика из файла.
                    </span>
                </div>
            </div>
        );
    }

    if (loading) {
        return (
            <div className="page-loader">
                <div className="spinner"></div>
                <p>Загрузка учеников...</p>
            </div>
        );
    }

    return (
        <div className="students-page">
            <div className="page-header">
                <div className="students-header">
                    <div>
                        <h1>Ученики</h1>
                        <p className="page-subtitle">
                            Отдельное управление аккаунтами учеников: создание, редактирование,
                            удаление, импорт из Excel и распределение по группам.
                        </p>
                    </div>

                    <div className="students-header-actions">
                        <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={openImportModal}
                            disabled={importing}
                        >
                            {importing ? 'Импортируем Excel...' : 'Импорт из Excel'}
                        </button>
                        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                            Создать ученика
                        </button>
                    </div>
                </div>
            </div>

            <div className="glass-card students-summary-card">
                <strong>Всего учеников: {students.length}</strong>
                <p className="text-muted" style={{ margin: '0.35rem 0 0' }}>
                    Группы теперь только добавляют уже существующих учеников, а не создают аккаунты.
                    Поэтому импорт можно сразу связать с нужными группами на этой странице.
                </p>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls"
                onChange={handleImportFileChange}
                hidden
            />

            {pageError && <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{pageError}</div>}
            {successMsg && <div className="alert alert-success" style={{ marginBottom: '1rem' }}>{successMsg}</div>}

            {importReport && (
                <div className="glass-card students-import-report">
                    <div className="students-import-report-header">
                        <div>
                            <h3>Последний импорт</h3>
                            <p className="students-import-report-caption">
                                {importReport.fileName
                                    ? `Файл: ${importReport.fileName}`
                                    : 'Результат последней загрузки Excel'}
                            </p>
                        </div>
                        <div className="students-import-report-stats">
                            <span className="students-toolbar-pill students-toolbar-pill-accent">
                                Создано: {importReport.createdCount}
                            </span>
                            <span className="students-toolbar-pill">
                                Ошибок: {(importReport.errors || []).length}
                            </span>
                        </div>
                    </div>

                    {Array.isArray(importReport.groups) && importReport.groups.length > 0 && (
                        <div className="students-import-report-groups">
                            <span className="students-import-report-groups-label">Добавлено в группы:</span>
                            <div className="student-group-list">
                                {importReport.groups.map((group) => (
                                    <span key={group.id} className="student-group-chip">
                                        {group.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {(importReport.errors || []).length === 0 ? (
                        <p className="students-import-report-success">
                            Все строки из Excel обработаны без ошибок.
                        </p>
                    ) : (
                        <div className="students-import-errors">
                            {importReport.errors.map((error) => (
                                <article
                                    key={`${error.rowNumber}-${error.login || 'empty'}-${error.message}`}
                                    className="students-import-error-item"
                                >
                                    <div className="students-import-error-head">
                                        <strong>Строка {error.rowNumber}</strong>
                                        <span>{formatImportErrorDetails(error)}</span>
                                    </div>
                                    <p>{error.message}</p>
                                </article>
                            ))}
                        </div>
                    )}
                </div>
            )}

            <section className="students-list-section">
                <div className="students-list-header">
                    <div>
                        <h2>Список людей</h2>
                        <p className="students-list-description">
                            Поиск вынесен отдельно к списку людей и ищет по имени, логину и названиям групп.
                        </p>
                    </div>
                    <div className="students-toolbar-meta">
                        <span className="students-toolbar-pill">
                            {hasSearch
                                ? `Найдено: ${filteredStudents.length}`
                                : `Показано: ${students.length}`}
                        </span>
                        {hasSearch && (
                            <span className="students-toolbar-pill students-toolbar-pill-accent">
                                {`Запрос: ${trimmedSearch}`}
                            </span>
                        )}
                    </div>
                </div>

                <div className="students-search-panel students-search-panel-inline glass-card">
                    <label className="students-search-label" htmlFor="students-search-list">
                        Поиск учеников
                    </label>
                    <div className="students-search-input-wrap">
                        <input
                            id="students-search-list"
                            className="students-search-input"
                            type="search"
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            placeholder="Найти по имени, логину или группе"
                        />
                        {hasSearch && (
                            <button
                                type="button"
                                className="students-search-clear"
                                onClick={() => setSearch('')}
                            >
                                Очистить
                            </button>
                        )}
                    </div>
                    <p className="students-search-hint">
                        Поиск ищет по имени ученика, его логину и названиям групп.
                    </p>
                </div>
            </section>

            {filteredStudents.length === 0 ? (
                <div className="empty-state glass-card">
                    <div className="empty-icon">ST</div>
                    <h3>{students.length === 0 ? 'У вас пока нет учеников' : 'Поиск ничего не нашел'}</h3>
                    <p>
                        {students.length === 0
                            ? 'Создайте первый аккаунт ученика здесь или загрузите список из Excel и сразу распределите его по группам.'
                            : 'Попробуйте изменить запрос или очистить строку поиска.'}
                    </p>
                    {students.length === 0 && (
                        <button type="button" className="btn btn-primary" onClick={openCreateModal}>
                            Создать ученика
                        </button>
                    )}
                </div>
            ) : (
                <div className="students-grid">
                    {filteredStudents.map((student) => {
                        const studentLogin = getStudentLogin(student);
                        const studentName = getStudentFullName(student) || 'Без имени';
                        const studentInitial = (studentName || studentLogin || 'Без имени')
                            .charAt(0)
                            .toUpperCase();

                        return (
                            <article key={student.id} className="glass-card student-account-card">
                                <div className="student-account-header">
                                    <div className="group-student-info">
                                        <div className="group-student-avatar">{studentInitial}</div>
                                        <div className="student-account-identity">
                                            <h3 className="student-account-name">{studentName}</h3>
                                            <div className="student-account-login-row">
                                                <span className="student-account-login-label">Логин</span>
                                                <span className="student-account-login">
                                                    {studentLogin || 'Не указан'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="student-actions">
                                        <button
                                            type="button"
                                            className="btn btn-secondary btn-sm"
                                            onClick={() => openEditModal(student)}
                                        >
                                            Редактировать
                                        </button>
                                        <button
                                            type="button"
                                            className="btn btn-danger btn-sm"
                                            onClick={() => handleDelete(student)}
                                            disabled={deletingId === student.id}
                                        >
                                            {deletingId === student.id ? 'Удаление...' : 'Удалить'}
                                        </button>
                                    </div>
                                </div>

                                <div className="student-meta-grid">
                                    <div className="student-meta-block">
                                        <span className="student-meta-label">Создан</span>
                                        <span>{formatDate(student.createdAt)}</span>
                                    </div>

                                    <div className="student-meta-block">
                                        <span className="student-meta-label">Группы</span>
                                        <div className="student-group-list">
                                            {(student.groups || []).length > 0 ? (
                                                student.groups.map((group) => (
                                                    <span key={group.id} className="student-group-chip">
                                                        {group.name}
                                                    </span>
                                                ))
                                            ) : (
                                                <span className="text-muted">Пока не добавлен ни в одну группу</span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            {modalMode && (
                <div className="modal-overlay" onClick={closeModal}>
                    <div
                        className={`modal glass-card ${isImportModal ? 'students-import-modal' : ''}`}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="modal-header">
                            <h2>
                                {modalMode === 'create'
                                    ? 'Создать ученика'
                                    : modalMode === 'edit'
                                        ? 'Редактировать ученика'
                                        : 'Импорт из Excel'}
                            </h2>
                            <button
                                type="button"
                                className="modal-close"
                                onClick={closeModal}
                                disabled={isModalBusy}
                            >
                                x
                            </button>
                        </div>

                        {isImportModal ? (
                            renderImportPanel()
                        ) : (
                            <form onSubmit={handleSubmit}>
                                <div className="student-form-grid">
                                    <div className="form-group">
                                        <label htmlFor="student-first-name">Имя</label>
                                        <input
                                            id="student-first-name"
                                            type="text"
                                            value={form.firstName}
                                            onChange={(event) => setForm((previous) => ({
                                                ...previous,
                                                firstName: event.target.value,
                                            }))}
                                            placeholder="Например: Иван"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="student-last-name">Фамилия</label>
                                        <input
                                            id="student-last-name"
                                            type="text"
                                            value={form.lastName}
                                            onChange={(event) => setForm((previous) => ({
                                                ...previous,
                                                lastName: event.target.value,
                                            }))}
                                            placeholder="Например: Петров"
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="student-login">Логин</label>
                                        <input
                                            id="student-login"
                                            type="text"
                                            value={form.login}
                                            onChange={(event) => setForm((previous) => ({
                                                ...previous,
                                                login: event.target.value,
                                            }))}
                                            placeholder="Например: ivan-7a"
                                            required
                                        />
                                    </div>

                                    <div className="form-group">
                                        <label htmlFor="student-password">
                                            {modalMode === 'create' ? 'Пароль' : 'Новый пароль'}
                                        </label>
                                        <input
                                            id="student-password"
                                            type="text"
                                            value={form.password}
                                            onChange={(event) => setForm((previous) => ({
                                                ...previous,
                                                password: event.target.value,
                                            }))}
                                            placeholder={
                                                modalMode === 'create'
                                                    ? 'Минимум 6 символов'
                                                    : 'Оставьте пустым, чтобы не менять'
                                            }
                                        />
                                        {modalMode === 'edit' && (
                                            <p className="student-password-hint">
                                                Пустой пароль оставит текущий пароль без изменений.
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {formError && <div className="alert alert-error">{formError}</div>}

                                <div className="modal-actions">
                                    <button type="button" className="btn btn-secondary" onClick={closeModal}>
                                        Отмена
                                    </button>
                                    <button type="submit" className="btn btn-primary" disabled={saving}>
                                        {saving
                                            ? (modalMode === 'create' ? 'Создание...' : 'Сохранение...')
                                            : (modalMode === 'create' ? 'Создать' : 'Сохранить')}
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
