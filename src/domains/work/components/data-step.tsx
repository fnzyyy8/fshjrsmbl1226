import type {Control} from 'react-hook-form';

import {FormDateField} from '@/components/form-date-field';
import {FormSelectField} from '@/components/form-select-field';
import {FormTextField} from '@/components/form-text-field';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {IsometricSourceField} from '@/domains/modules/components/isometric-source-field';
import {type ExtraField, extraFieldKeyboard, extraFieldRules, INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import type {FormValues} from '@/domains/modules/fields';
import {useFieldOptions} from '@/domains/modules/options';

/** First step of SK / SR / Gas In: date, isometric source, the module's own fields and notes. */
export function DataStep({module, control, onLeave}: {
    module: InputModule, control: Control<FormValues>,
    /** The worker left a field or picked a value: save now. */
    onLeave: () => void,
}) {
    const config = INPUT_MODULES[module];
    // Picker choices (SR jenis tapping) from the server, kept on the phone for offline use.
    const {options, loaded} = useFieldOptions(module);
    const fields = config.extraFields as ExtraField[];

    return (
        <VStack space="lg">
            <FormDateField control={control} name="tanggal" label={`${config.dateLabel} *`} placeholder="30/12/26"
                           // Field work already done: no date after today.
                           maximumDate={new Date()} onPicked={onLeave}
                           rules={{required: `${config.dateLabel} wajib diisi`}}/>
            {config.isometric && <IsometricSourceField control={control} onPicked={onLeave}/>}
            {fields.filter((f) => f.picker).map((field) => {
                const choices = options[field.key] ?? [];
                const none = loaded && choices.length === 0;
                return (
                    <VStack key={field.key} space="xs">
                        <FormSelectField control={control} name={field.key} label={field.label} onPicked={onLeave}
                                         placeholder={none ? 'Belum ada pilihan' : field.placeholder}
                                         isDisabled={choices.length === 0}
                                         // First choice empties it again: the field is optional.
                                         options={[
                                             {label: '(Tidak diisi)', value: ''},
                                             ...choices.map((o) => ({label: o, value: o})),
                                         ]}/>
                        {none && (
                            <Text size="xs" className="text-slate-500">Buka sekali saat online untuk memuat pilihan.</Text>
                        )}
                    </VStack>
                );
            })}
            {fields.filter((f) => !f.picker).map((field) => (
                <FormTextField key={field.key} control={control} name={field.key} onLeave={onLeave}
                               label={field.required ? `${field.label} *` : field.label}
                               placeholder={field.placeholder} maxLength={field.maxLength ?? 50}
                               keyboardType={extraFieldKeyboard(field)} rules={extraFieldRules(field)}/>
            ))}
            <FormTextField control={control} name="notes" label="Keterangan" placeholder="(Opsional)" multiline onLeave={onLeave}/>
        </VStack>
    );
}
