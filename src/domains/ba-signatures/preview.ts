import {Directory, File, Paths} from 'expo-file-system';
import {PDFDocument, type PDFFont, rgb, StandardFonts} from 'pdf-lib';

import {readBaData} from '@/domains/ba-signatures/api';
import {formatBaValue} from '@/domains/ba-signatures/format';
import {findBaTemplate} from '@/domains/ba-templates/storage';
import type {QueueItem} from '@/lib/offline-queue';

/*
 * The offline BA preview: the template's base PDF (from the server, placeholders blanked) with the
 * customer's values written where the placeholders were. Only for reading before signing without
 * signal; the official BA is made by the server from the Word template once the data is sent.
 */

export const PREVIEW_LABEL = 'PRATINJAU — dokumen resmi dibuat saat online';

/** Smallest text size a long value is shrunk to before it is cut. */
const MIN_SIZE = 6;

/** A value longer than this many lines is shrunk first. */
const MAX_LINES = 3;

/** Module paths of the outbox and the table their fields belong to. */
const MODULE_TABLES: Record<string, string> = {sk: 'sk_data', sr: 'sr_data', 'gas-in': 'gas_in_data'};

/**
 * SK / SR / Gas In data of the customer still waiting in the outbox (POST /sk, PUT /sk/{id}, ...),
 * as placeholder keys ("sk_data.tanggal_instalasi"). A later item wins.
 */
export function pendingModuleValues(items: QueueItem[], reff: string): Record<string, string> {
    const values: Record<string, string> = {};
    const sorted = [...items].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    for (const item of sorted) {
        const match = /^\/(sk|sr|gas-in)(?:\/[^/]+)?$/.exec(item.path);
        if (!match || item.method === 'DELETE' || item.fields.reff_id_pelanggan !== reff) continue;
        const table = MODULE_TABLES[match[1]];
        for (const [column, value] of Object.entries(item.fields)) {
            values[`${table}.${column}`] = value;
        }
    }
    return values;
}

/** Helvetica only knows Latin-1: anything else would make pdf-lib throw. */
function printable(text: string): string {
    return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

/** Word-wrapped lines of `text` that fit `width` at `size`; a word longer than a line is cut. */
function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const next = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(next, size) <= width || !line) {
            line = next;
        } else {
            lines.push(line);
            line = word;
        }
        while (font.widthOfTextAtSize(line, size) > width && line.length > 1) {
            let cut = line.length - 1;
            while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > width) cut--;
            lines.push(line.slice(0, cut));
            line = line.slice(cut);
        }
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
}

/**
 * Makes the preview PDF of a customer's BA in the cache and returns its URI, or null when the
 * template, its positions or the customer's values are not on the phone.
 */
export async function buildBaPreview(args: {
    userId: number,
    reff: string,
    baType: string,
    /** pendingModuleValues(): newer than the saved values. */
    pending: Record<string, string>,
}): Promise<string | null> {
    const data = await readBaData(args.reff);
    const templateId = data?.templates[args.baType];
    if (!data || !templateId) return null;
    const template = await findBaTemplate(args.userId, templateId);
    if (!template) return null;

    const doc = await PDFDocument.load(await template.pdf.bytes());
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const pages = doc.getPages();
    const values = {...data.values, ...args.pending};

    for (const field of template.fields) {
        const [key, format = null] = field.placeholder.split('|');
        // The signatures (customer, officer, CGP) and the CGP's name are not shown: the
        // customer reads the BA before anyone signs, and the CGP signs only at its approval.
        if (key === 'ttd.pelanggan' || key === 'ttd.petugas' || key === 'ttd.cgp' || key === 'ttd.nama_cgp') continue;
        const page = pages[field.page];
        if (!page) continue;

        const text = printable(formatBaValue(values[key] ?? '', format) || '-');
        const width = Math.max(field.width, 10);
        let size = field.font_size;
        let lines = wrap(text, font, size, width);
        while (lines.length > MAX_LINES && size > MIN_SIZE) {
            size = Math.max(MIN_SIZE, size - 0.5);
            lines = wrap(text, font, size, width);
        }
        lines.slice(0, MAX_LINES).forEach((line, i) => {
            page.drawText(line, {x: field.x, y: field.y - i * size * 1.15, size, font, color: rgb(0, 0, 0)});
        });
    }

    for (const page of pages) {
        const size = 7;
        const labelWidth = font.widthOfTextAtSize(PREVIEW_LABEL, size);
        page.drawText(PREVIEW_LABEL, {
            x: (page.getWidth() - labelWidth) / 2,
            y: 12,
            size,
            font,
            color: rgb(0.45, 0.45, 0.45),
        });
    }

    // A new name each time, so a page showing an older preview renders the new one; older ones go.
    const prefix = `ba-preview-${args.reff.replace(/[^A-Za-z0-9_-]/g, '_')}-${args.baType}-`;
    for (const entry of new Directory(Paths.cache).list()) {
        if (entry instanceof File && entry.name.startsWith(prefix)) entry.delete();
    }
    const target = new File(Paths.cache, `${prefix}${Date.now()}.pdf`);
    await target.write(await doc.save());
    return target.uri;
}
