import {router, Stack, useLocalSearchParams} from "expo-router";

import {Text} from "@/components/ui/text";
import {CustomerForm, emptyCustomerForm} from "@/domains/customers/components/customer-form";
import {createCustomerRequest, updateCustomerRequest} from "@/domains/customers/api";
import type {CustomerFormValues} from "@/domains/customers/types";
import {fixTargetOf} from "@/domains/sync-failed/fix";
import {ModuleFixForm} from "@/domains/sync-failed/components/module-fix-form";
import {notify} from "@/lib/dialog";
import {draftSync, isHeld} from "@/domains/drafts/sync-runner";
import {offlineQueue, useQueueItems} from "@/lib/offline-queue";
import {useAuth} from "@/stores/auth";

/** Fix one failed queue item: its form, filled with what was saved, then back in line and sent. */
export default function SyncFailedFixScreen() {
    const {id} = useLocalSearchParams<{ id: string }>();
    const item = useQueueItems().find((i) => i.id === id);
    const target = item ? fixTargetOf(item) : null;

    async function resend(fields: Record<string, string>) {
        if (!item) return;
        await offlineQueue.update(item.id, fields);
        const user = useAuth.getState().user;
        // Back to the list first: it shows the new result (sent, or failed again with the reason).
        if (router.canGoBack()) router.back();
        if (!user) return;
        // A signature goes only after its form was compared with the server.
        await draftSync.run();
        const result = await offlineQueue.flush(() => useAuth.getState().token, user.id, isHeld);
        if (result.stoppedBy === 'offline') {
            await notify('Tersimpan di HP', 'Belum ada sinyal. Data dikirim otomatis saat online.');
        }
    }

    if (!item || !target) {
        return (
            <>
                <Stack.Screen options={{title: 'Perbaiki Data'}}/>
                <Text className="m-6 text-center text-slate-600">Data tidak ditemukan atau sudah terkirim.</Text>
            </>
        );
    }

    if (target.kind === 'customer') {
        const reff = item.fields.reff_id_pelanggan ?? '';
        return (
            <>
                <Stack.Screen options={{title: 'Perbaiki Calon Pelanggan'}}/>
                <CustomerForm
                    defaultValues={{...emptyCustomerForm, ...item.fields} as CustomerFormValues}
                    toRequest={(values) => target.isEdit
                        ? updateCustomerRequest(reff, values, item.fields.expected_updated_at)
                        : createCustomerRequest(values)}
                    successMessage=""
                    lockReffId={target.isEdit}
                    serverErrors={item.fieldErrors}
                    onSave={(request) => resend(request.fields)}
                />
            </>
        );
    }

    return (
        <>
            <Stack.Screen options={{title: 'Perbaiki Data'}}/>
            <ModuleFixForm module={target.module} item={item} onSave={resend}/>
        </>
    );
}
