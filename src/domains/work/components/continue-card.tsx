import {router} from 'expo-router';
import {useEffect, useState} from 'react';

import {VStack} from '@/components/ui/vstack';
import {Text} from '@/components/ui/text';
import type {CustomerListItem} from '@/domains/customers/types';
import {readDraftCustomer} from '@/domains/drafts/customers';
import type {FormDraft} from '@/domains/drafts/types';
import {WorkButton, WorkCard} from '@/domains/work/components/parts';
import {STEP_LABELS} from '@/domains/work/components/step-row';
import {moduleName} from '@/domains/work/use-module-record';

/** "11:41" today, "27/12 11:41" on another day. */
function savedAt(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    const time = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    return d.toDateString() === new Date().toDateString() ? time : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${time}`;
}

/** The form left open last, one tap away, also after the app was closed. */
export function ContinueCard({draft}: { draft: FormDraft }) {
    const {userId, reff, module, lastStep} = draft;
    const [customer, setCustomer] = useState<{ reff: string, name: string | null } | null>(null);
    useEffect(() => {
        let cancelled = false;
        void readDraftCustomer(userId, reff).then((c) => {
            if (!cancelled) setCustomer({reff, name: c?.nama_pelanggan ?? null});
        });
        return () => {
            cancelled = true;
        };
    }, [userId, reff]);

    const name = customer?.reff === reff ? customer.name : null;
    return (
        <WorkCard title="Lanjutkan pekerjaan">
            <VStack>
                <Text className="font-semibold text-slate-900">{name ? `${name} · ${reff}` : reff}</Text>
                <Text size="sm" className="text-slate-600">
                    {moduleName(module)} · {STEP_LABELS[lastStep]} · tersimpan di HP {savedAt(draft.savedAt)}
                </Text>
            </VStack>
            <WorkButton label={`Lanjutkan ${moduleName(module)}`} iconRight="arrow-right"
                        onPress={() => router.push({pathname: '/work/[reff]', params: {reff, tab: module, step: lastStep}})}/>
        </WorkCard>
    );
}

/** SK and SR are sent, Gas In was left for another day. */
export function GasInCard({customer}: { customer: CustomerListItem }) {
    return (
        <WorkCard title="Menunggu Gas In">
            <VStack>
                <Text className="font-semibold text-slate-900">{customer.nama_pelanggan} · {customer.reff_id_pelanggan}</Text>
                <Text size="sm" className="text-slate-600">SK dan SR sudah terkirim</Text>
            </VStack>
            <WorkButton secondary label="Isi Gas In" iconRight="arrow-right"
                        onPress={() => router.push({
                            pathname: '/work/[reff]', params: {reff: customer.reff_id_pelanggan, tab: 'gas-in'},
                        })}/>
        </WorkCard>
    );
}
