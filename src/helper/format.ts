type DateFormat = 'date'

const dateFormatters: Record<DateFormat, Intl.DateTimeFormatOptions> = {
    date: {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC'
    }
}

export function format(
    value: string | number | null | undefined,
    type: DateFormat = 'date'
): string {

    if (value === null || value === undefined || value === '') {
        return '-'
    }

    const normalizedValue = typeof value === 'string' ? value.replace(/(\.\d{3})\d+Z$/, '$1Z') : value;

    const date = new Date(normalizedValue)
    if (isNaN(date.getTime())) return String(value)

    return new Intl.DateTimeFormat('id-ID', dateFormatters[type]).format(date)
}