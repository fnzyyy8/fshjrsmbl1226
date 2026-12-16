import {deleteCachedBaPdfs} from '@/domains/ba-signatures/api';
import type {CustomerLookup} from '@/domains/customers/types';
import type {User} from '@/services/api';
import {secureStorage} from '@/storage/secure-storage';

/**
 * Customers saved on the phone for searching without signal (Data Offline page).
 *
 * - Kept in the encrypted device store (expo-secure-store): they hold names, phones and addresses.
 * - Not removed at logout: only when they expire, 3 days after saving.
 * - Each account sees only what it saved, and only for projects it still belongs to
 *   (the server's project scope; the super admin sees every project).
 *
 * Layout: one index key with the metadata of every entry (all accounts, so expired
 * entries of an account that never signs in again are still removed), plus one key
 * per entry with the customer data. One key per entry keeps each value small.
 */

export const OFFLINE_LIMIT_PER_ACCOUNT = 5;
const TTL_MS = 3 * 24 * 60 * 60 * 1000;
const INDEX_KEY = 'jars.offline-customers.index';

type IndexEntry = {
    key: string;
    user_id: number;
    reff: string;
    project_id: number | null;
    expires_at: string;
};

export type OfflineCustomer = {
    customer: CustomerLookup;
    saved_by: number;
    saved_by_name: string;
    saved_at: string;
    expires_at: string;
};

/** Writes run one after another, so two quick saves cannot overwrite each other's index. */
let queue: Promise<unknown> = Promise.resolve();

function serial<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
}

function entryKey(userId: number, reff: string): string {
    // Secure store keys allow only letters, digits, ".", "-" and "_".
    return `jars.offline-customers.${userId}.${reff.replace(/[^A-Za-z0-9._-]/g, '_')}`;
}

function isSuperAdmin(user: User): boolean {
    return user.role === 'super_admin' || user.active_roles.includes('super_admin');
}

function canSeeProject(user: User, projectId: number | null): boolean {
    if (isSuperAdmin(user)) return true;
    return projectId !== null && user.projects.some((p) => p.id === projectId);
}

async function readIndex(): Promise<IndexEntry[]> {
    try {
        const raw = await secureStorage.get(INDEX_KEY);
        return raw ? (JSON.parse(raw) as IndexEntry[]) : [];
    } catch {
        return [];
    }
}

async function writeIndex(index: IndexEntry[]): Promise<void> {
    await secureStorage.set(INDEX_KEY, JSON.stringify(index));
}

/** Removes expired entries of every account; returns the ones still valid. */
async function purgeExpired(): Promise<IndexEntry[]> {
    const index = await readIndex();
    const now = Date.now();
    const live = index.filter((e) => Date.parse(e.expires_at) > now);
    if (live.length !== index.length) {
        const dead = index.filter((e) => !live.includes(e));
        await Promise.all(dead.map((e) => secureStorage.remove(e.key).catch(() => undefined)));
        // Their BA PDFs hold the same personal data: remove them too (unless another entry still uses them).
        for (const e of dead) {
            if (!live.some((l) => l.reff === e.reff)) {
                try {
                    deleteCachedBaPdfs(e.reff);
                } catch {
                    // A missing folder is fine.
                }
            }
        }
        await writeIndex(live);
    }
    return live;
}

/** Entries this account may see: its own, of a project it still belongs to. */
function visibleTo(user: User, index: IndexEntry[]): IndexEntry[] {
    return index.filter((e) => e.user_id === user.id && canSeeProject(user, e.project_id));
}

export function listOfflineCustomers(user: User): Promise<OfflineCustomer[]> {
    return serial(async () => {
        const entries = visibleTo(user, await purgeExpired());
        const items = await Promise.all(
            entries.map(async (e) => {
                const raw = await secureStorage.get(e.key);
                return raw ? (JSON.parse(raw) as OfflineCustomer) : null;
            }),
        );
        return items
            .filter((i): i is OfflineCustomer => i !== null)
            .sort((a, b) => b.saved_at.localeCompare(a.saved_at));
    });
}

/** Saves (or refreshes, restarting the 3 days) a customer found on the server. */
export function saveOfflineCustomer(user: User, customer: CustomerLookup): Promise<OfflineCustomer> {
    return serial(async () => {
        const index = await purgeExpired();
        const reff = customer.reff_id_pelanggan;
        const key = entryKey(user.id, reff);
        const existing = index.find((e) => e.key === key);

        if (!canSeeProject(user, customer.project_id)) {
            throw new Error('Pelanggan ini bukan dari proyek akun Anda');
        }
        const mine = index.filter((e) => e.user_id === user.id);
        if (!existing && mine.length >= OFFLINE_LIMIT_PER_ACCOUNT) {
            throw new Error(`Maksimal ${OFFLINE_LIMIT_PER_ACCOUNT} data offline. Hapus salah satu dulu.`);
        }

        const now = new Date();
        const item: OfflineCustomer = {
            // Never store the "came from the phone" flag itself.
            customer: {...customer, offline_saved_at: undefined},
            saved_by: user.id,
            saved_by_name: user.full_name || user.name,
            saved_at: now.toISOString(),
            expires_at: new Date(now.getTime() + TTL_MS).toISOString(),
        };
        await secureStorage.set(key, JSON.stringify(item));
        await writeIndex([
            ...index.filter((e) => e.key !== key),
            {key, user_id: user.id, reff, project_id: customer.project_id, expires_at: item.expires_at},
        ]);
        return item;
    });
}

export function removeOfflineCustomer(user: User, reff: string): Promise<void> {
    return serial(async () => {
        const key = entryKey(user.id, reff);
        await secureStorage.remove(key);
        await writeIndex((await readIndex()).filter((e) => e.key !== key));
    });
}

/** Used by the customer search when there is no connection. */
export async function findOfflineCustomer(user: User, reff: string): Promise<OfflineCustomer | null> {
    const items = await listOfflineCustomers(user);
    return items.find((i) => i.customer.reff_id_pelanggan === reff) ?? null;
}

/** "2 hari lagi" / "5 jam lagi" / "kurang dari 1 jam". */
export function timeLeft(expiresAt: string): string {
    const ms = Date.parse(expiresAt) - Date.now();
    const hours = Math.floor(ms / 3_600_000);
    if (hours >= 24) return `${Math.floor(hours / 24)} hari lagi`;
    if (hours >= 1) return `${hours} jam lagi`;
    return 'kurang dari 1 jam';
}

/** "10/12 14:30", the moment a customer was saved on the phone. */
export function formatSavedAt(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
