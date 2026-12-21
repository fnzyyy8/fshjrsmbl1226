// Photo stamps: the text printed on a camera photo. A photo slot names its template
// (domains/photos/slots.ts, `stamp`); a new kind of stamp is one more entry in STAMP_TEMPLATES.
// Every stamp carries the PGN logo (left) and the PGAS logo (right): components/camera/photo-stamp.tsx.

export type StampTemplate = 'default' | 'pneumatic_start' | 'pneumatic_finish'

// What the photos page knows about the record; a missing value prints "-".
export type StampInfo = {
    officer: string,
    customerName?: string,
    reff?: string,
    projectName?: string | null,
    // "Jl. Mawar 1, RT. 01 RW. 02"
    address?: string,
    // "Pipa SK" / "Pipa SR" and its value in metres.
    pipeLabel?: string,
    pipeLength?: string,
    // Tekanan uji (bar) and holding time (minutes) of the first step.
    pressure?: string,
    holdingTime?: string,
    // When the pneumatic "start" photo was taken; null when unknown.
    startAt?: Date | null,
}

export type StampRow = { label: string, value: string }

// A framed group of rows with a small title (Uji Pneumatic, Waktu); boxes sit side by side.
export type StampBox = { title: string, rows: StampRow[], accent?: boolean }

// header: Dokumentasi (bold) and Petugas, above a divider; rows: the main details;
// boxes: framed groups under them; footer: one line at the bottom (date and/or time).
// Every row prints "label : value" with the colons of a block in one column.
export type StampContent = { header: StampRow[], rows: StampRow[], boxes?: StampBox[], footer?: string }

const pad = (n: number) => String(n).padStart(2, '0')

export function stampDate(time: Date): string {
    return `${pad(time.getDate())}/${pad(time.getMonth() + 1)}/${time.getFullYear()}`
}

export function stampClock(time: Date): string {
    return `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`
}

const text = (value?: string | null) => (value && value.trim() ? value.trim() : '-')
const withUnit = (value: string | undefined, unit: string) => (value && value.trim() ? `${value.trim()} ${unit}` : '-')

function header(label: string, info: StampInfo): StampRow[] {
    return [{label: 'Dokumentasi', value: label}, {label: 'Petugas', value: text(info.officer)}]
}

function pneumatic(label: string, info: StampInfo, time: Date, finish: boolean): StampContent {
    // Start photo: the time it is taken. Finish photo: the saved start time, then its own time.
    const times: StampRow[] = [{label: 'Start', value: finish ? (info.startAt ? stampClock(info.startAt) : '-') : stampClock(time)}]
    if (finish) times.push({label: 'Finish', value: stampClock(time)})
    times.push({label: 'Tanggal', value: stampDate(time)})

    return {
        header: header(label, info),
        rows: [
            {label: 'Nama Proyek', value: text(info.projectName)},
            {label: 'Nama Pelanggan', value: text(info.customerName)},
            {label: 'ID Reff', value: text(info.reff)},
            {label: 'Alamat', value: text(info.address)},
        ],
        boxes: [
            {
                title: 'Uji Pneumatic',
                rows: [
                    {label: info.pipeLabel ?? 'Pipa', value: withUnit(info.pipeLength, 'm')},
                    {label: 'Tekanan', value: withUnit(info.pressure, 'bar')},
                    {label: 'Holding', value: withUnit(info.holdingTime, 'menit')},
                ],
            },
            {title: 'Waktu', rows: times, accent: true},
        ],
    }
}

export const STAMP_TEMPLATES: Record<StampTemplate, (label: string, info: StampInfo, time: Date) => StampContent> = {
    default: (label, info, time) => ({
        header: header(label, info),
        rows: [
            {label: 'Nama Pelanggan', value: text(info.customerName)},
            {label: 'ID Reff', value: text(info.reff)},
        ],
        footer: `${stampDate(time)} - ${stampClock(time)}`,
    }),
    pneumatic_start: (label, info, time) => pneumatic(label, info, time, false),
    pneumatic_finish: (label, info, time) => pneumatic(label, info, time, true),
}

// "Y-m-d H:i:s" in the phone's time, as the server stores pneumatic_start_at.
export function toServerTime(time: Date): string {
    return `${time.getFullYear()}-${pad(time.getMonth() + 1)}-${pad(time.getDate())} ${stampClock(time)}`
}

export function fromServerTime(value?: string | null): Date | null {
    if (!value) return null
    const time = new Date(value.replace(' ', 'T'))
    return Number.isNaN(time.getTime()) ? null : time
}
