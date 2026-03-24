function parseContestDate(value) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function toDateTimeLocalValue(value) {
    const date = parseContestDate(value);

    if (!date) {
        return '';
    }

    const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
}

export function toApiDateTime(value) {
    const date = parseContestDate(value);
    return date ? date.toISOString() : null;
}

export function isContestWindowValid(startsAt, endsAt) {
    const startDate = parseContestDate(startsAt);
    const endDate = parseContestDate(endsAt);

    if (!startDate || !endDate) {
        return true;
    }

    return endDate >= startDate;
}

export function formatContestWindow(startsAt, endsAt) {
    if (!startsAt && !endsAt) {
        return 'Без ограничения по времени';
    }

    function formatDate(value, fallback) {
        const date = parseContestDate(value);
        return date ? date.toLocaleString('ru-RU') : fallback;
    }

    return `${formatDate(startsAt, 'сразу')} - ${formatDate(endsAt, 'без дедлайна')}`;
}
