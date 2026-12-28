import {useEffect} from 'react';
import {useForm} from 'react-hook-form';
import {View} from 'react-native';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {VStack} from '@/components/ui/vstack';
import {CustomerLocationCard} from '@/domains/customers/components/customer-location-card';
import type {CustomerLookup} from '@/domains/customers/types';
import {dataLocked, type LockState} from '@/domains/drafts/dependents';
import type {DraftStep} from '@/domains/drafts/types';
import type {MaterialModule} from '@/domains/material/items';
import type {FormValues} from '@/domains/modules/fields';
import {DataStep} from '@/domains/work/components/data-step';
import {MaterialStep} from '@/domains/work/components/material-step';
import {Notice, WorkButton, WorkFooter} from '@/domains/work/components/parts';
import {PhotosStep} from '@/domains/work/components/photos-step';
import {STEP_LABELS} from '@/domains/work/components/step-row';
import {useAutosave} from '@/domains/work/use-autosave';
import type {WorkModule} from '@/domains/work/use-module-record';

export const LOCKED_TEXT = 'Sudah ditandatangani pelanggan. Data dan foto terkunci. '
    + 'Hanya Super Admin yang bisa membatalkan tanda tangan.';

/** The form of one module, on the chosen step. Everything typed is saved by itself (useAutosave). */
export function ModuleForm({work, customer, lock, steps, step, onStep, focusKey, actions}: {
    work: WorkModule, customer: CustomerLookup | undefined, lock: LockState,
    steps: DraftStep[], step: DraftStep, onStep: (step: DraftStep) => void,
    /** Field to show the message of and put the cursor in ("Isi" on the list of missing fields). */
    focusKey: string | null,
    /** Where to go after the last step. */
    actions: { label: string, onPress: () => void, secondary?: boolean }[],
}) {
    const {module, view, record} = work;
    const form = useForm<FormValues>({defaultValues: view.values, mode: 'onTouched'});
    const {flush} = useAutosave(form, work.ref, work.seed, view.values);
    const save = () => void flush();

    const readOnly = record.state === 'read-only';
    const signed = dataLocked(lock);
    const next = steps[steps.indexOf(step) + 1];

    // The fields of the old step are gone without a blur.
    useEffect(() => {
        void flush();
    }, [step, flush]);

    useEffect(() => {
        if (!focusKey) return;
        // After the step is drawn: the field must exist before it can take the cursor.
        const timer = setTimeout(() => {
            void form.trigger(focusKey);
            form.setFocus(focusKey);
        }, 300);
        return () => clearTimeout(timer);
    }, [focusKey, form]);

    return (
        <>
            <KeyboardAwareScrollView key={step} style={{flex: 1}} bottomOffset={24} contentContainerStyle={{padding: 16}}
                                     keyboardShouldPersistTaps="handled">
                <VStack space="lg">
                    {signed ? <Notice tone="amber" text={LOCKED_TEXT}/>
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
                {next ? <WorkButton label={`Lanjut ke ${STEP_LABELS[next]}`} iconRight="arrow-right" onPress={() => onStep(next)}/>
                    : actions.map((a) => (
                        <WorkButton key={a.label} label={a.label} onPress={a.onPress} secondary={a.secondary}
                                    iconRight={a.secondary ? undefined : 'arrow-right'}/>
                    ))}
            </WorkFooter>
        </>
    );
}
