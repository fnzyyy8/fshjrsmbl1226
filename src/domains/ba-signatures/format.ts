/**
 * A placeholder value as printed on a BA, the same way the server does it
 * (aergas BaPlaceholders::format): dates as dd/mm/yyyy unless a format is given.
 * Formats: hari (Senin), tanggal (Lima Belas), bulan (Desember), tahun (Dua Ribu ...).
 * Used by the offline BA preview; keep in step with the server.
 */

const DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

const UNITS = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];

const DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** A month and year column (gas_in_data.awal_kalibrasi, "2026-12"). */
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

export function formatBaValue(value: string, format: string | null): string {
    if (value === '') return '';
    const monthYear = MONTH.exec(value);
    // "Desember 2026" without a format; with one, the first day of that month (like the server).
    if (monthYear && !format) return `${MONTHS[Number(monthYear[2]) - 1]} ${monthYear[1]}`;
    const match = DATE.exec(monthYear ? `${value}-01` : value);
    // Like the server: a value is a date when it looks like one (or a format asks for a date).
    if (!match) return format ? '' : value;

    const [, y, m, d] = match;
    const year = Number(y);
    const month = Number(m);
    const day = Number(d);
    switch (format) {
        case 'hari':
            // UTC: the weekday of the calendar date, whatever the phone's time zone.
            return DAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
        case 'tanggal':
            return indonesianWords(day);
        case 'bulan':
            return MONTHS[month - 1];
        case 'tahun':
            return indonesianWords(year);
        default:
            return `${d}/${m}/${y}`;
    }
}

/** 1 to 9999 in Indonesian words, capitalised: 2026 → "Dua Ribu Dua Puluh Enam". */
export function indonesianWords(n: number): string {
    const words = (): string => {
        if (n < 12) return UNITS[n];
        if (n < 20) return `${UNITS[n - 10]} Belas`;
        if (n < 100) return `${UNITS[Math.floor(n / 10)]} Puluh ${indonesianWords(n % 10)}`;
        if (n < 200) return `Seratus ${indonesianWords(n - 100)}`;
        if (n < 1000) return `${UNITS[Math.floor(n / 100)]} Ratus ${indonesianWords(n % 100)}`;
        if (n < 2000) return `Seribu ${indonesianWords(n - 1000)}`;
        return `${UNITS[Math.floor(n / 1000)]} Ribu ${indonesianWords(n % 1000)}`;
    };
    return words().trim();
}
