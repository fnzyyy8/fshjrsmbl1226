import {router} from 'expo-router';
import {type ReactNode, useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {baSignaturesLeft} from '@/domains/ba-signatures/completion';
import {OfficerSignatureCard} from '@/domains/ba-signatures/components/officer-signature-card';
import {baKeys} from '@/domains/ba-signatures/queries';
import {planRun} from '@/domains/ba-signatures/run';
import type {BaStatus, BaStatusList} from '@/domains/ba-signatures/types';
import {customerKeys} from '@/domains/customers/queries';
import {draftStore} from '@/domains/drafts';
import {missingOf} from '@/domains/drafts/completeness';
import {draftSync} from '@/domains/drafts/sync-runner';
import {type DraftStep, draftKey, hasUnsent} from '@/domains/drafts/types';
import {moduleLabel, moduleSubmitRequest} from '@/domains/modules/api';
import type {InputModule} from '@/domains/modules/config';
import {Notice, Pill, WorkButton, WorkCard, WorkFooter} from '@/domains/work/components/parts';
import {STEP_LABELS} from '@/domains/work/components/step-row';
import {isSentStatus} from '@/domains/work/status';
import type {WorkDocuments} from '@/domains/work/use-documents';
import {serverModule, type WorkModule} from '@/domains/work/use-module-record';
import {confirmDialog, notify} from '@/lib/dialog';
import {type QueueItem, sendOnline} from '@/lib/offline-queue';
import {ensureOnline} from '@/lib/offline-sync';
import {queryClient} from '@/lib/query-client';
import type {User} from '@/services/api';
import {useAuth} from '@/stores/auth';

/** "SK, SR, dan Gas In" */
function listOf(names: string[]): string {
    if (names.length < 3) return names.join(' dan ');
    return `${names.slice(0, -1).join(', ')}, dan ${names[names.length - 1]}`;
}

function Row({title, note, children}: { title: string, note?: string | null, children?: ReactNode }) {
    return (
        <View className="min-h-12 flex-row items-center gap-3 border-b border-slate-100 py-2">
            <View className="flex-1">
                <Text className="font-semibold text-slate-900">{title}</Text>
                {!!note && <Text size="sm" className="text-slate-600">{note}</Text>}
            </View>
            {children}
        </View>
    );
}

type OpenForm = (module: InputModule, step?: DraftStep, key?: string) => void;

/** What a form still needs before its documents can be signed, one row per step. */
function MissingRows({work, onOpen}: { work: WorkModule, onOpen: OpenForm }) {
    const open = (step?: DraftStep, key?: string) => (
        <Pressable onPress={() => onOpen(work.module, step, key)} accessibilityRole="button"
                   accessibilityLabel={`Isi ${work.name}${step ? ` ${STEP_LABELS[step]}` : ''}`}
                   className="min-h-12 min-w-16 items-center justify-center rounded-xl border border-slate-300 px-4">
            <Text bold className="text-sky-800">{work.draft?.problem ? 'Buka' : 'Isi'}</Text>
        </Pressable>
    );
    if (work.draft?.problem) {
        return <Row title={`${work.name} perlu diperiksa`} note={work.draft.problem.message}>{open()}</Row>;
    }
    if (!work.draft && !work.detail) return <Row title={work.name} note={work.record.reason ?? 'Belum diisi'}>{open('data')}</Row>;

    const missing = missingOf(work.module, work.view);
    return (['data', 'material', 'photos'] as const).map((step) => {
        const fields = missing.filter((m) => m.step === step);
        if (fields.length === 0) return null;
        return (
            <Row key={step} title={`${work.name} · ${STEP_LABELS[step]}`} note={fields.map((m) => m.label).join(', ')}>
                {open(step, step === 'photos' ? undefined : fields[0].key)}
            </Row>
        );
    });
}

/**
 * TTD tab: the customer signs every ready document in one run, the officer after that, and what is
 * not finished follows another day. Everything shown as sent comes from the server.
 */
export function SignTab({user, reff, works, documents, queue, online, onOpen}: {
    user: User, reff: string, works: WorkModule[], documents: WorkDocuments,
    /** The account's outbox. */
    queue: QueueItem[],
    online: boolean | null, onOpen: OpenForm,
}) {
    const [busy, setBusy] = useState<'start' | 'send' | null>(null);
    const {statuses, queued} = documents;
    const {ready, later, done, total} = documents.groups;
    const offline = online === false;

    if (total === 0) {
        if (documents.loading) return <View className="p-8"><ActivityIndicator color={Brand.navy}/></View>;
        return (
            <View className="p-4">
                <Notice tone="amber" text={documents.error ?? (statuses.length > 0 || !offline
                    ? 'Akun ini tidak punya dokumen untuk ditandatangani.'
                    : 'Daftar dokumen belum ada di HP. Buka halaman ini sekali saat online, atau simpan pelanggan di Data Offline.')}/>
            </View>
        );
    }

    const nameOf = (doc: BaStatus) => works.find((w) => serverModule(w.module) === doc.module)?.name ?? doc.module.toUpperCase();
    const sent = works.filter((w) => isSentStatus(w.serverStatus));
    const allSent = works.length > 0 && sent.length === works.length;
    const unfinished = works.filter((w) => later.some((s) => s.module === serverModule(w.module)));
    const officer = baSignaturesLeft(statuses).officer;
    const signaturesOnPhone = [...queued.values()];

    // Everything is signed, but the server did not hand the data in by itself.
    const signedNotSent = works.filter((w) => {
        const own = statuses.filter((s) => s.module === serverModule(w.module));
        const left = baSignaturesLeft(own);
        return w.detail && own.length > 0 && left.customer.length === 0 && left.officer.length === 0
            && !isSentStatus(w.serverStatus) && w.serverStatus !== 'rejected';
    });
    const incomplete = signedNotSent.filter((w) => missingOf(w.module, w.view).some((m) => m.step === 'photos'));
    const sendable = signedNotSent.filter((w) => !incomplete.includes(w)
        && Object.values(w.detail?.photos ?? {}).some((p) => p.status === 'draft'));

    /** The newest data goes to the server first, so the customer reads what will be kept. */
    async function start() {
        setBusy('start');
        try {
            let reachable = !offline;
            const modules = works.filter((w) => ready.some((s) => s.module === serverModule(w.module)));
            for (const w of modules) {
                if (!reachable) break;
                const [outcome] = await draftSync.run({key: draftKey(w.ref)});
                if (outcome === 'offline') reachable = false;
            }
            let fresh: BaStatusList | undefined;
            if (reachable) {
                const answer = await documents.refetch();
                fresh = answer.isError ? undefined : answer.data;
            }
            const unsent = new Set<string>(modules.filter((w) => {
                const draft = draftStore.getState().drafts[draftKey(w.ref)];
                return !!draft && (hasUnsent(draft) || !!draft.problem);
            }).map((w) => serverModule(w.module)));
            const plan = planRun({ready, fresh: fresh?.signatures ?? null, unsent});

            const reasons = plan.held.map((h) => `${h.label}: ${h.reason}`).join('\n');
            if (plan.run.length === 0) {
                if (reasons) await notify('Belum bisa ditandatangani', reasons);
                return;
            }
            if (reasons && !(await confirmDialog('Sebagian belum bisa ditandatangani', reasons,
                `Lanjut ${plan.run.length} dokumen`))) return;
            const run = plan.run.map((s) => s.ba_type);
            router.push({pathname: '/signatures/[reff]/[baType]', params: {reff, baType: run[0], run: run.join(',')}});
        } finally {
            setBusy(null);
        }
    }

    async function sendData(w: WorkModule) {
        const token = useAuth.getState().token;
        if (!token || !w.detail || !(await ensureOnline('Kirim Data'))) return;
        setBusy('send');
        try {
            await sendOnline(token, user.id, moduleSubmitRequest(w.module, w.detail.id, moduleLabel(w.module, reff), ''));
            await Promise.all([
                queryClient.invalidateQueries({queryKey: ['modules']}),
                queryClient.invalidateQueries({queryKey: customerKeys.all}),
                queryClient.invalidateQueries({queryKey: baKeys.customer(reff)}),
            ]);
            void draftSync.prune();
        } catch (e) {
            await notify('Gagal mengirim', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setBusy(null);
        }
    }

    const toList = () => {
        if (router.canDismiss()) router.dismissAll();
        router.navigate('/customers');
    };
    const startLabel = done.length > 0 ? `Lanjutkan ${ready[0]?.short_label}`
        : later.length > 0 ? `Tanda Tangani ${ready.length} Dokumen` : 'Mulai Tanda Tangan';
    const fillIn = unfinished[0];

    return (
        <>
            <ScrollView contentContainerStyle={{padding: 16}}>
                <VStack space="lg">
                    {sent.length > 0 && (
                        <Notice tone="green" title={`${listOf(sent.map((w) => w.name))} selesai`}
                                text="Sudah terkirim ke tracer."/>
                    )}
                    {signaturesOnPhone.length > 0 && (
                        <Notice tone="blue" title={`${signaturesOnPhone.length} tanda tangan tersimpan di HP`}
                                text={offline ? 'Menunggu sinyal, lalu terkirim sendiri.' : 'Sedang dikirim ke server.'}/>
                    )}
                    {ready.length > 0 && (
                        <WorkCard title="Siap ditandatangani">
                            <Text size="sm" className="text-slate-600">
                                Periksa foto dulu. Setelah pelanggan tanda tangan, data dan foto terkunci.
                            </Text>
                            <View>
                                {ready.map((s, i) => (
                                    <Row key={s.ba_type} title={`${i + 1}. ${s.short_label}`} note={`Dari form ${nameOf(s)}`}>
                                        <Pill label="Belum TTD" tone="amber"/>
                                    </Row>
                                ))}
                            </View>
                        </WorkCard>
                    )}
                    {ready.length > 0 ? (
                        <Text size="sm" className="text-center text-slate-600">
                            Tanda tangan petugas: terbuka setelah pelanggan selesai.
                        </Text>
                    ) : officer.length > 0 && !offline ? <OfficerSignatureCard reff={reff} waiting={officer}/>
                        : officer.length + signaturesOnPhone.length > 0 && (
                            <WorkCard title="Tanda Tangan Petugas">
                                <Text size="sm" className="text-slate-600">
                                    {offline ? 'Butuh sinyal. Bisa dilanjutkan nanti tanpa pelanggan.'
                                        : 'Terbuka setelah tanda tangan pelanggan terkirim.'}
                                </Text>
                            </WorkCard>
                        )}
                    {unfinished.length > 0 && (
                        <WorkCard title={ready.length + done.length > 0 ? 'Menyusul' : 'Lengkapi dulu'}>
                            <Text size="sm" className="text-slate-600">
                                {ready.length + done.length > 0
                                    ? `${listOf(later.map((s) => s.short_label))} bisa dilanjutkan lain waktu.`
                                    : 'Draft aman di HP. Tanda tangan terbuka setelah ini diisi.'}
                            </Text>
                            <View>{unfinished.map((w) => <MissingRows key={w.module} work={w} onOpen={onOpen}/>)}</View>
                            {later.filter((s) => s.blocked_reason).filter((s) => {
                                // The form is complete: only the server knows what is still wrong.
                                const w = unfinished.find((u) => serverModule(u.module) === s.module);
                                return w && (w.draft || w.detail) && !w.draft?.problem && missingOf(w.module, w.view).length === 0;
                            }).map((s) => (
                                <Text key={s.ba_type} size="sm" className="text-slate-600">
                                    {s.short_label}: {offline ? 'Butuh sinyal' : s.blocked_reason}
                                </Text>
                            ))}
                        </WorkCard>
                    )}
                    {done.length > 0 && (
                        <WorkCard title="Tanda tangan pelanggan">
                            <View>
                                {done.map((s) => {
                                    const item = queued.get(s.ba_type);
                                    const note = item ? (item.lastError ?? item.fields.signer_name)
                                        : `${s.signer_name ?? '-'} · ${s.signed_at_formatted ?? ''}`;
                                    return (
                                        <Row key={s.ba_type} title={s.short_label} note={note}>
                                            {!item ? <Pill label="Sudah TTD" tone="green"/>
                                                : item.status === 'failed' ? <Pill label="Gagal terkirim" tone="red"/>
                                                    : <Pill label="Tersimpan" tone="blue"/>}
                                        </Row>
                                    );
                                })}
                            </View>
                            {queue.some((i) => i.status === 'failed' && signaturesOnPhone.includes(i)) && (
                                <WorkButton secondary label="Lihat yang gagal" onPress={() => router.push('/sync-failed')}/>
                            )}
                        </WorkCard>
                    )}
                    {incomplete.map((w) => (
                        <Notice key={w.module} tone="red" title={`Foto ${w.name} belum lengkap`}
                                text="Data belum bisa dikirim. Minta Super Admin membatalkan tanda tangan, lalu lengkapi fotonya."/>
                    ))}
                </VStack>
            </ScrollView>
            <WorkFooter>
                {ready.length > 0 ? (
                    <WorkButton label={startLabel} icon="signature" busy={busy === 'start'} onPress={() => void start()}/>
                ) : sendable.length > 0 ? sendable.map((w) => (
                    <WorkButton key={w.module} label={`Kirim Data ${w.name}`} icon="paper-plane" busy={busy === 'send'}
                                onPress={() => void sendData(w)}/>
                )) : allSent ? <WorkButton label="Pelanggan berikutnya" iconRight="arrow-right" onPress={toList}/>
                    : done.length > 0 && <WorkButton label="Kembali ke daftar" secondary={officer.length > 0 && !offline} onPress={toList}/>}
                {fillIn && (
                    <WorkButton secondary={ready.length + done.length > 0} onPress={() => onOpen(fillIn.module)}
                                label={ready.length + done.length > 0 ? `Isi ${fillIn.name} sekarang` : 'Isi yang kurang'}/>
                )}
            </WorkFooter>
        </>
    );
}
