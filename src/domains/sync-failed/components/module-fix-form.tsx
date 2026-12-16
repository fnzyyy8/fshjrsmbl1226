import {useEffect} from "react";
import {useForm} from "react-hook-form";
import {KeyboardAwareScrollView} from "react-native-keyboard-controller";

import {FormDateField} from "@/components/form-date-field";
import {FormSelectField} from "@/components/form-select-field";
import {FormTextField} from "@/components/form-text-field";
import {Button, ButtonText} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {MaterialField} from "@/domains/material/components/material-field";
import {MATERIAL_MODULES, type MaterialModule} from "@/domains/material/items";
import {type ExtraField, extraFieldRules, INPUT_MODULES, type InputModule} from "@/domains/modules/config";
import {useFieldOptions} from "@/domains/modules/options";
import type {QueueItem} from "@/lib/offline-queue";
import {useScreenPadding} from "@/lib/use-screen-padding";

type Props = {
    module: InputModule;
    item: QueueItem;
    /** New field values for the queued request. */
    onSave: (fields: Record<string, string>) => Promise<void>;
};

/**
 * A queued SK / SR / Gas In that the server refused: the same fields as the create flow
 * (date, extras, notes, materials) in one page, with the server's messages under them.
 * The customer cannot change here; a wrong customer is deleted and made again.
 */
export function ModuleFixForm({module, item, onSave}: Props) {
    const screenPadding = useScreenPadding();
    const input = INPUT_MODULES[module];
    const material = MATERIAL_MODULES[module as MaterialModule];
    const fieldOptions = useFieldOptions(module);
    const form = useForm<Record<string, string>>({defaultValues: item.fields});

    useEffect(() => {
        for (const [field, messages] of Object.entries(item.fieldErrors ?? {})) {
            form.setError(field, {type: 'server', message: messages[0]}, {shouldFocus: false});
        }
    }, [item.fieldErrors, form]);

    // Messages for fields this page has no input for (e.g. the customer): shown on top.
    const shown = new Set<string>([
        input.dateField, 'notes',
        ...(input.extraFields as ExtraField[]).map((f) => f.key),
        ...(material?.groups.flatMap((g) => g.items.map((i) => i.key)) ?? []),
    ]);
    const other = Object.entries(item.fieldErrors ?? {}).filter(([field]) => !shown.has(field)).flatMap(([, m]) => m);

    const save = form.handleSubmit((values) => onSave({...item.fields, ...values}));

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <VStack space="xl">
                <VStack space="xs" className="rounded-xl border border-slate-200 bg-white p-4">
                    <Text size="sm" className="text-slate-500">Reff ID Pelanggan</Text>
                    <Text bold className="text-slate-900">{item.fields.reff_id_pelanggan ?? '-'}</Text>
                    {other.map((m) => <Text key={m} size="sm" className="text-red-600">• {m}</Text>)}
                </VStack>

                <FormDateField control={form.control} name={input.dateField} label={`${input.dateLabel} *`}
                               maximumDate={new Date()} rules={{required: `${input.dateLabel} wajib diisi`}}/>
                {(input.extraFields as ExtraField[]).map((field) => {
                    if (!field.picker) {
                        return <FormTextField key={field.key} control={form.control} name={field.key}
                                              label={field.required ? `${field.label} *` : field.label} placeholder={field.placeholder}
                                              maxLength={field.maxLength ?? 50} rules={extraFieldRules(field)}/>
                    }
                    const choices = fieldOptions.options[field.key] ?? []
                    return (
                        <FormSelectField key={field.key} control={form.control} name={field.key} label={field.label}
                                         placeholder={field.placeholder} isDisabled={choices.length === 0}
                                         options={[{label: '(Tidak diisi)', value: ''}, ...choices.map((o) => ({label: o, value: o}))]}/>
                    )
                })}
                <FormTextField control={form.control} name="notes" label="Keterangan" placeholder="(Opsional)" multiline/>

                {material?.groups.map((group) => (
                    <VStack key={group.title} space="xs">
                        <Text bold className="text-slate-700">{group.title}</Text>
                        <Card className="p-0">
                            {group.items.map((m) => <MaterialField key={m.key} control={form.control} item={m}/>)}
                        </Card>
                    </VStack>
                ))}

                <Button className="bg-blue-600" isDisabled={form.formState.isSubmitting} onPress={() => save()}>
                    <ButtonText>Simpan & Kirim Ulang</ButtonText>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    );
}
