import type {CustomerLookup} from '@/domains/customers/types';
import {safeName} from '@/domains/drafts/storage';
import {secureStorage} from '@/storage/secure-storage';

/*
 * Short customer data of the drafts on this phone, so a form can be opened without signal. Name,
 * phone and address: only in the encrypted store, never in the draft files. Removed together with
 * the customer's last draft.
 */

const keyOf = (userId: number, reff: string) => `jars.draft-customer.${userId}.${safeName(reff)}`;

export async function saveDraftCustomer(userId: number, customer: CustomerLookup): Promise<void> {
    // Read back only without signal: the flag says the data came from the phone, and from when.
    const saved: CustomerLookup = {
        ...customer, offline_saved_at: customer.offline_saved_at ?? new Date().toISOString(),
    };
    await secureStorage.set(keyOf(userId, customer.reff_id_pelanggan), JSON.stringify(saved));
}

export async function readDraftCustomer(userId: number, reff: string): Promise<CustomerLookup | null> {
    try {
        const raw = await secureStorage.get(keyOf(userId, reff));
        return raw ? JSON.parse(raw) as CustomerLookup : null;
    } catch {
        return null;
    }
}

export async function removeDraftCustomer(userId: number, reff: string): Promise<void> {
    await secureStorage.remove(keyOf(userId, reff));
}
