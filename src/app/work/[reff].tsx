import {Stack, useLocalSearchParams} from 'expo-router';
import {useEffect, useState} from 'react';
import {ActivityIndicator, AppState, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import {draftStore, useDraftStore} from '@/domains/drafts';
import {missingOf} from '@/domains/drafts/completeness';
import {saveDraftCustomer} from '@/domains/drafts/customers';
import {draftSync} from '@/domains/drafts/sync-runner';
import {type DraftStep, draftKey} from '@/domains/drafts/types';
import {INPUT_MODULES, type InputModule, inputModuleOf} from '@/domains/modules/config';
import {ModuleForm} from '@/domains/work/components/module-form';
import {Notice} from '@/domains/work/components/parts';
import {SaveStatus} from '@/domains/work/components/save-status';
import {SignTab} from '@/domains/work/components/sign-tab';
import {StepRow} from '@/domains/work/components/step-row';
import {type WorkTab, WorkTabs} from '@/domains/work/components/work-tabs';
import {nextModule} from '@/domains/work/record';
import {saveLine, signTabText, type TabStatus, tabStatus} from '@/domains/work/status';
import {lockOf, useDocuments} from '@/domains/work/use-documents';
import {moduleName, useCustomerLookup, useModuleRecord, type WorkModule} from '@/domains/work/use-module-record';
import {useQueueItems} from '@/lib/offline-queue';
import {useIsOnline} from '@/lib/offline-sync';
import type {User} from '@/services/api';
import {useAuth} from '@/stores/auth';

const ORDER: InputModule[] = ['sk', 'sr', 'gas-in'];
const SIGN = 'ttd';
const TONES: Record<TabStatus, WorkTab['tone']> = {
    'Belum diisi': 'grey', 'Draft': 'amber', 'Lengkap': 'green', 'Tunggu sinyal': 'amber', 'Ditolak': 'red', 'Terkirim': 'green',
};
const stepsOf = (module: InputModule): DraftStep[] =>
    INPUT_MODULES[module].hasMaterial ? ['data', 'material', 'photos'] : ['data', 'photos'];

type Params = { reff: string, tab?: string, step?: string };

/**
 * Route: /work/{reff}?tab=sk|sr|gas-in|ttd&step=data|material|photos. All the work for one customer:
 * SK, SR, Gas In and the signatures, without leaving the page. Every change is saved on the phone at
 * once and sent by itself when the form is complete (domains/drafts).
 */
export default function WorkScreen() {
    const {reff = '', tab, step} = useLocalSearchParams<Params>();
    const user = useAuth((s) => s.user);
    // A form opened before the drafts are read would hide what was typed earlier.
    const ready = useDraftStore((s) => !!user && s.userId === user.id);

    if (!user || !ready) return <Loading/>;
    return <CustomerWork key={reff} user={user} reff={reff} startTab={tab} startStep={step}/>;
}

function Loading() {
    return <View className="flex-1 items-center justify-center"><ActivityIndicator color={Brand.navy}/></View>;
}

function CustomerWork({user, reff, startTab, startStep}: { user: User, reff: string, startTab?: string, startStep?: string }) {
    const modules = ORDER.filter((m) => user.modules?.some((own) => inputModuleOf(own.key) === m));
    const [tab, setTab] = useState(startTab === SIGN || modules.includes(startTab as InputModule) ? startTab as string : modules[0] ?? SIGN);
    const [steps, setSteps] = useState<Partial<Record<string, DraftStep>>>(
        () => ['data', 'material', 'photos'].includes(startStep ?? '') ? {[tab]: startStep as DraftStep} : {});
    // Goes up when a draft is thrown away, so its form starts again without the old input.
    const [cleared, setCleared] = useState(0);
    // A new object each time: the same field can be asked for twice.
    const [focus, setFocus] = useState<{ key: string } | null>(null);

    const online = useIsOnline();
    const queue = useQueueItems().filter((i) => i.userId === user.id);
    const customer = useCustomerLookup(reff).data;
    // A fixed number of hooks: the forms this account does not have stay switched off.
    const works: Record<InputModule, WorkModule> = {
        'sk': useModuleRecord(user, reff, 'sk', modules.includes('sk')),
        'sr': useModuleRecord(user, reff, 'sr', modules.includes('sr')),
        'gas-in': useModuleRecord(user, reff, 'gas-in', modules.includes('gas-in')),
    };
    const mine = modules.map((m) => works[m]);
    const documents = useDocuments(user.id, reff, mine, online !== false);
    const {ready, done, total} = documents.groups;

    // With a draft on the phone the customer must be known without signal too.
    const hasDraft = mine.some((w) => w.draft);
    useEffect(() => {
        if (hasDraft && customer && !customer.offline_saved_at) void saveDraftCustomer(user.id, customer).catch(() => undefined);
    }, [hasDraft, customer, user.id]);

    // A reviewer or Super Admin may have changed or unlocked a sent form meanwhile.
    const saved = mine.filter((w) => w.draft?.recordId !== undefined).map((w) => draftKey(w.ref)).join('|');
    useEffect(() => {
        if (!saved || online === false) return;
        const refresh = () => saved.split('|').forEach((key) => void draftSync.run({key, refresh: true}));
        refresh();
        const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
        return () => sub.remove();
    }, [saved, online]);

    const work = tab === SIGN ? undefined : works[tab as InputModule];
    const active = work && stepsOf(work.module).find((s) => s === (steps[tab] ?? work.view.lastStep)) || 'data';
    // Reopened later, the form continues at this step.
    const openDraft = work?.draft && work.ref;
    useEffect(() => {
        if (openDraft) void draftStore.getState().setStep(openDraft, active);
    }, [openDraft, active]);
    const saveState = useDraftStore((s) => work ? s.saveState[draftKey(work.ref)] : undefined);

    function open(nextTab: string, step?: DraftStep, key: string | null = null) {
        // The form that closes has saved its input; send it now when it is complete.
        if (work?.draft && nextTab !== tab) void draftSync.run({key: draftKey(work.ref)});
        setTab(nextTab);
        setFocus(key ? {key} : null);
        if (step) setSteps((all) => ({...all, [nextTab]: step}));
    }

    const tabs: WorkTab[] = mine.map((w) => {
        const hasContent = !!w.draft || !!w.detail;
        const note = tabStatus({draft: hasContent ? w.view : undefined, serverStatus: w.serverStatus, online});
        return {key: w.module, label: w.name, note, tone: TONES[note]};
    });
    tabs.push({
        key: SIGN, label: 'TTD', note: signTabText({ready: ready.length, done: done.length, total}),
        tone: total > 0 && done.length === total ? 'green' : ready.length > 0 ? 'amber' : 'grey',
    });

    const following = work && nextModule(modules, work.module);
    const actions = following ? [
        {label: `Lanjut isi ${moduleName(following)}`, onPress: () => open(following)},
        // Gas In may follow on another day.
        ...(following === 'gas-in'
            ? [{label: 'Gas In menyusul, tanda tangan dulu', onPress: () => open(SIGN), secondary: true}] : []),
    ] : [{label: 'Lanjut ke Tanda Tangan', onPress: () => open(SIGN)}];

    const missing = new Set(work ? missingOf(work.module, work.view).map((m) => m.step) : []);
    const canOpen = work && (work.record.state === 'new' || work.record.state === 'open' || work.record.state === 'read-only');
    const waiting = work ? queue.filter((i) => i.dependsOn === draftKey(work.ref)).length : 0;

    return (
        <View className="flex-1">
            <Stack.Screen options={{
                title: customer?.nama_pelanggan ?? reff,
                headerRight: () => customer
                    ? <Text bold className="pr-4 text-white">{reff}</Text> : null,
            }}/>
            <WorkTabs tabs={tabs} active={tab} onChange={open}/>
            {work && (
                <SaveStatus text={saveLine({draft: work.draft, saveState, online, signaturesWaiting: waiting})}
                            failed={saveState === 'failed'}
                            onRetry={() => void draftStore.getState().retrySave(draftKey(work.ref))}/>
            )}
            {!work ? (
                <SignTab user={user} reff={reff} works={mine} documents={documents} queue={queue} online={online}
                         onOpen={open}/>
            ) : canOpen ? (
                <>
                    <StepRow steps={stepsOf(work.module)} active={active} onChange={(s) => open(tab, s)}
                             done={new Set(stepsOf(work.module).filter((s) => !missing.has(s)))}/>
                    <ModuleForm key={`${work.module}-${cleared}`} work={work} customer={customer}
                                lock={lockOf(work, documents, queue)} items={queue} onDeleted={() => setCleared((n) => n + 1)}
                                steps={stepsOf(work.module)} step={active} onStep={(s, key) => open(tab, s, key)}
                                focus={focus} actions={actions}/>
                </>
            ) : work.record.state === 'loading' ? <Loading/> : (
                <View className="p-4"><Notice tone="amber" text={work.record.reason}/></View>
            )}
        </View>
    );
}
