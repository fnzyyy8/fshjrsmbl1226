import {useEffect, useState} from 'react';
import {useForm} from 'react-hook-form';
import {View} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {VStack} from '@/components/ui/vstack';
import {CustomerLocationCard} from '@/domains/customers/components/customer-location-card';
import type {CustomerLookup} from '@/domains/customers/types';
import {isRejectedPhoto} from '@/domains/drafts/completeness';
import {dataLocked, type LockState} from '@/domains/drafts/dependents';
import {draftSync} from '@/domains/drafts/sync-runner';
import {type DraftStep, draftKey} from '@/domains/drafts/types';
import type {MaterialModule} from '@/domains/material/items';
import type {FormValues} from '@/domains/modules/fields';
import {photoSlotsFor} from '@/domains/modules/isometric';
import {DataStep} from '@/domains/work/components/data-step';
import {MaterialStep} from '@/domains/work/components/material-step';
import {Notice, WorkButton, WorkFooter} from '@/domains/work/components/parts';
import {PhotosStep} from '@/domains/work/components/photos-step';
import {ProblemCard} from '@/domains/work/components/problem-card';
import {STEP_LABELS} from '@/domains/work/components/step-row';
import {repairState} from '@/domains/work/record';
import {useAutosave} from '@/domains/work/use-autosave';
import type {WorkModule} from '@/domains/work/use-module-record';
import {notify} from '@/lib/dialog';
import type {QueueItem} from '@/lib/offline-queue';
import {ensureOnline} from '@/lib/offline-sync';

export const LOCKED_TEXT = 'Sudah ditandatangani pelanggan. Data dan foto terkunci. '
    + 'Hanya Super Admin yang bisa membatalkan tanda tangan.';

/** The form of one module, on the chosen step. Everything typed is saved by itself (useAutosave). */
export function ModuleForm({work, customer, lock, items, steps, step, onStep, focus, actions, onDeleted}: {
    work: WorkModule, customer: CustomerLookup | undefined, lock: LockState,
    /** The account's outbox. */
    items: QueueItem[],
    steps: DraftStep[], step: DraftStep, onStep: (step: DraftStep, focusKey?: string) => void,
    /** Field to show the message of and put the cursor in ("Isi" on the list of missing fields). */
    focus: { key: string } | null,
    /** Where to go after the last step. */
    actions: { label: string, onPress: () => void, secondary?: boolean }[],
    /** The draft was thrown away: the form starts again. */
    onDeleted: () => void,
}) {
    const {module, view, record} = work;
    const form = useForm<FormValues>({defaultValues: view.values, mode: 'onTouched'});
    const {flush} = useAutosave(form, work.ref, work.seed, view.values);
    const save = () => void flush();

    const readOnly = record.state === 'read-only';
    const signed = dataLocked(lock);
    const repair = readOnly ? 'none' : repairState(view, lock);
    const rejected = photoSlotsFor(module, view.values.isometric_source)
        .filter((s) => isRejectedPhoto(view.base?.photos[s.key]?.status)).map((s) => s.label);
    const [sending, setSending] = useState(false);
    const next = steps[steps.indexOf(step) + 1];

    // What the server refused, under its own field.
    const refused = work.draft?.problem?.fields;
    useEffect(() => {
        for (const [key, messages] of Object.entries(refused ?? {})) form.setError(key, {type: 'server', message: messages[0]});
    }, [refused, form]);

    // The fields of the old step are gone without a blur.
    useEffect(() => {
        void flush();
    }, [step, flush]);

    useEffect(() => {
        if (!focus) return;
        // After the step is drawn: the field must exist before it can take the cursor.
        const timer = setTimeout(() => {
            // Checking again would wipe the server's message: by the app's own rules the value is fine.
            if (form.getFieldState(focus.key).error?.type !== 'server') void form.trigger(focus.key);
            form.setFocus(focus.key);
        }, 300);
        return () => clearTimeout(timer);
    }, [focus, form]);

    async function sendRepair() {
        if (!(await ensureOnline('Kirim perbaikan'))) return;
        setSending(true);
        try {
            await flush();
            const [outcome] = await draftSync.run({key: draftKey(work.ref), submit: true});
            if (outcome === 'sent') {
                await draftSync.prune();
                await notify('Terkirim', `Perbaikan ${work.name} terkirim ke tracer.`);
            } else if (outcome !== 'problem') {
                await notify('Belum terkirim', 'Server tidak bisa dihubungi. Perbaikan tersimpan di HP dan dikirim otomatis saat tersambung lagi.');
            }
        } finally {
            setSending(false);
        }
    }

    return (
        <>
            <KeyboardAwareScrollView key={step} style={{flex: 1}} bottomOffset={24} contentContainerStyle={{padding: 16}}
                                     keyboardShouldPersistTaps="handled">
                <VStack space="lg">
                    {work.draft && (
                        <ProblemCard draft={work.draft} items={items} onFix={onStep} onDeleted={onDeleted}/>
                    )}
                    {repair === 'ba-rejected' ? (
                        <Notice tone="red" text={'Berita Acara ditolak. Minta Super Admin membatalkan tanda tangan, lalu '
                            + 'perbaiki data dan minta pelanggan tanda tangan lagi.'}/>
                    ) : rejected.length > 0 ? (
                        <Notice tone="red" title={`Foto ditolak: ${rejected.join(', ')}`}
                                text={signed ? 'Sudah ditandatangani pelanggan. Hanya foto yang ditolak yang bisa diganti.'
                                    : 'Ganti fotonya, lalu kirim perbaikan.'}>
                            {step !== 'photos' && <WorkButton secondary label="Lihat foto" onPress={() => onStep('photos')}/>}
                        </Notice>
                    ) : signed ? <Notice tone="amber" text={LOCKED_TEXT}/>
                        : readOnly && <Notice tone="amber" text={record.reason}/>}
                    {step === 'photos' ? (
                        <PhotosStep work={work} customer={customer} lock={lock} readOnly={readOnly} flush={flush}
                                    onStartTime={(value) => {
                                        form.setValue('pneumatic_start_at', value);
                                        save();
                                    }}/>
                    ) : (
                        <View pointerEvents={readOnly || signed ? 'none' : 'auto'} style={{opacity: readOnly || signed ? 0.6 : 1}}>
                            {step === 'data' ? <DataStep module={module} control={form.control} onLeave={save}/>
                                : <MaterialStep module={module as MaterialModule} form={form} onLeave={save}
                                                // The saved SK's appliances and counts, else those of the project.
                                                conversionItems={module === 'sk'
                                                    ? work.detail?.conversion_items ?? customer?.conversion_items : undefined}/>}
                        </View>
                    )}
                    {step === 'data' && <CustomerLocationCard reff={work.ref.reff}/>}
                </VStack>
            </KeyboardAwareScrollView>
            <WorkFooter>
                {!next && (repair === 'waiting' || repair === 'ready') && (
                    <WorkButton label="Kirim perbaikan" icon="paper-plane" busy={sending} disabled={repair !== 'ready'}
                                onPress={() => void sendRepair()}/>
                )}
                {next ? <WorkButton label={`Lanjut ke ${STEP_LABELS[next]}`} iconRight="arrow-right" onPress={() => onStep(next)}/>
                    : actions.map((a) => (
                        <WorkButton key={a.label} label={a.label} onPress={a.onPress} secondary={a.secondary || repair !== 'none'}
                                    iconRight={a.secondary || repair !== 'none' ? undefined : 'arrow-right'}/>
                    ))}
            </WorkFooter>
        </>
    );
}
