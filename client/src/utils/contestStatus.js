function parseContestDate(value) {
    if (!value) {
        return null;
    }

    const date = value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

export function getContestAvailabilityStatus(contest, now = new Date()) {
    const startsAt = parseContestDate(contest?.startsAt);
    const endsAt = parseContestDate(contest?.endsAt);

    if (startsAt && now < startsAt) {
        return 'scheduled';
    }

    if (endsAt && now > endsAt) {
        return 'finished';
    }

    return 'active';
}

export function getContestDisplayStatus(contest, { isStudent = false, now = new Date() } = {}) {
    const availabilityStatus = contest?.availabilityStatus
        || getContestAvailabilityStatus(contest, now);

    if (!isStudent && contest?.groupId == null) {
        return 'template';
    }

    if (isStudent && contest?.isSolved && availabilityStatus !== 'scheduled') {
        return 'solved';
    }

    return availabilityStatus;
}

export function formatContestStatusLabel(contest, { isStudent = false, now = new Date() } = {}) {
    const displayStatus = getContestDisplayStatus(contest, { isStudent, now });

    switch (displayStatus) {
        case 'scheduled': {
            const startsAt = parseContestDate(contest?.startsAt);

            if (!startsAt) {
                return 'Откроется позже';
            }

            return `Откроется в ${startsAt.toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
            })}`;
        }
        case 'solved':
            return 'Решён';
        case 'finished':
            return 'Завершён';
        case 'template':
            return 'Шаблон';
        default:
            return 'Активен';
    }
}
