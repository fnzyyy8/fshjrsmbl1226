import {useEffect} from 'react';

import {draftStore} from '@/domains/drafts';
import {removeOldPickedFiles} from '@/domains/drafts/expo-files';
import {notify} from '@/lib/dialog';
import {useAuth} from '@/stores/auth';

/** Reads the signed-in account's drafts from the phone. Mount once, in the root layout. */
export function useLoadDrafts(): void {
    const userId = useAuth((s) => s.user?.id);

    useEffect(removeOldPickedFiles, []);

    useEffect(() => {
        if (userId === undefined || draftStore.getState().userId === userId) return;
        draftStore.getState().load(userId).then(() => {
            const count = draftStore.getState().broken.length;
            if (count > 0) {
                void notify('Draft tidak terbaca',
                    `${count} draft di HP ini rusak dan tidak bisa dibuka. Isi ulang form pelanggannya, atau hubungi admin.`);
            }
        }).catch(() => notify('Draft tidak terbaca', 'Penyimpanan HP tidak bisa dibuka. Tutup aplikasi lalu buka lagi.'));
    }, [userId]);
}
