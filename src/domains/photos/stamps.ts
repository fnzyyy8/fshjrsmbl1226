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
    // "Panjang Pipa SK" / "Panjang Pipa SR" and its value in metres.
    pipeLabel?: string,
    pipeLength?: string,
    // Tekanan uji (bar) and holding time (minutes) of the first step.
    pressure?: string,
    holdingTime?: string,
    // When the pneumatic "start" photo was taken; null when unknown.
    startAt?: Date | null,
}

export type StampLine = { label: string, value: string, bold?: boolean, gapBefore?: boolean }

// Lines of the black box, and the line under them (date and/or time).
export type StampContent = { lines: StampLine[], footer: string }

const pad = (n: number) => String(n).padStart(2, '0')

export function stampDate(time: Date): string {
    return `${pad(time.getDate())}/${pad(time.getMonth() + 1)}/${time.getFullYear()}`
}

export function stampClock(time: Date): string {
    return `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`
}

const text = (value?: string | null) => (value && value.trim() ? value.trim() : '-')
const withUnit = (value: string | undefined, unit: string) => (value && value.trim() ? `${value.trim()} ${unit}` : '-')

function pneumatic(label: string, info: StampInfo, time: Date, finish: boolean): StampContent {
    const lines: StampLine[] = [
        {label: 'Dokumentasi', value: label, bold: true},
        {label: 'Nama Proyek', value: text(info.projectName)},
        {label: 'Nama Pelanggan', value: text(info.customerName)},
        {label: 'ID Reff', value: text(info.reff)},
        {label: 'Petugas', value: text(info.officer)},
        {label: 'Alamat', value: text(info.address)},
        {label: info.pipeLabel ?? 'Panjang Pipa', value: withUnit(info.pipeLength, 'm')},
        {label: 'Tekanan Uji', value: withUnit(info.pressure, 'bar')},
        {label: 'Holding Time', value: withUnit(info.holdingTime, 'menit')},
        // Start photo: the time it is taken. Finish photo: the saved start time, then its own time.
        {label: 'Start', value: finish ? (info.startAt ? stampClock(info.startAt) : '-') : stampClock(time)},
    ]
    if (finish) lines.push({label: 'Finish', value: stampClock(time)})

    return {lines, footer: stampDate(time)}
}

export const STAMP_TEMPLATES: Record<StampTemplate, (label: string, info: StampInfo, time: Date) => StampContent> = {
    default: (label, info, time) => ({
        lines: [
            {label: 'Dokumentasi', value: label, bold: true},
            {label: 'Petugas', value: info.officer},
            {label: 'Nama Pelanggan', value: text(info.customerName), gapBefore: true},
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
