import {VStack} from "@/components/ui/vstack";
import {KeyboardAwareScrollView} from "react-native-keyboard-controller";
import {FormTextField} from "@/components/form-text-field";
import {FormDateField, toDateString} from "@/components/form-date-field";
import {FormSelectField} from "@/components/form-select-field";
import {useForm} from "react-hook-form";
import {useState} from "react";
import {Button, ButtonText} from "@/components/ui/button";
import {Text} from "@/components/ui/text";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router, Stack, useLocalSearchParams} from "expo-router";
import {CustomerLocationCard} from "@/domains/customers/components/customer-location-card";
import {CustomerLookupCard} from "@/domains/customers/components/customer-lookup-card";
import {normalizeReffId} from "@/domains/customers/api";
import type {CustomerLookup} from "@/domains/customers/types";
import {type ExtraField, extraFieldKeyboard, extraFieldRules, INPUT_MODULES, type InputModule, type ModuleFormValues} from "@/domains/modules/config";
import {useFieldOptions} from "@/domains/modules/options";
import {IsometricSourceField} from "@/domains/modules/components/isometric-source-field";
import {useScreenPadding} from "@/lib/use-screen-padding";


/** First step of SK / SR / Gas In: find the customer, pick the date, then material (if any) and photos. */
export default function CreateModuleScreen() {
    const screenPadding = useScreenPadding();
    // reff: opened from a customer's action sheet ("Buat SK"): fill in and search that customer.
    const {module: moduleKey, reff: reffParam} = useLocalSearchParams<{ module: string, reff?: string }>()
    const config = INPUT_MODULES[moduleKey as InputModule]

    // The date starts at today: most entries are made on the day of the work.
    const form = useForm<ModuleFormValues>({
        defaultValues: {reff_id_pelanggan: reffParam ?? '', tanggal: toDateString(new Date())},
    })
    const [customer, setCustomer] = useState<CustomerLookup | null>(null)
    // Picker choices (SR jenis tapping) from the server, kept on the phone for offline use.
    const fieldOptions = useFieldOptions(config ? moduleKey as InputModule : undefined)

    const next = form.handleSubmit((values) => {
        // The customer shown must be the one for the Reff ID typed now (it may have been edited after "Cari").
        if (!customer || customer.reff_id_pelanggan !== normalizeReffId(values.reff_id_pelanggan ?? '')) {
            form.setError('reff_id_pelanggan', {message: 'Cari pelanggan dulu dengan tombol Cari'})
            return
        }
        const params = {
            module: moduleKey,
            reff: customer.reff_id_pelanggan,
            name: customer.nama_pelanggan ?? '',
            tanggal: values.tanggal ?? '',
            notes: values.notes ?? '',
            isometric_source: values.isometric_source ?? '',
            // Merk / nomor seri MGRT (SR) etc. go on under their backend column names.
            ...values.extra,
        }
        // Material (SK, SR), then Dokumentasi, then the BA step (can be skipped).
        if (config.hasMaterial) {
            router.push({pathname: '/material/[module]', params})
        } else {
            router.push({pathname: '/photos/[module]', params})
        }
    })

    if (!config) return <Text className="m-6 text-center text-slate-600">Modul tidak dikenali: {moduleKey}</Text>

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: config.title}}/>
            <VStack space="lg">
                <VStack className="flex-1" space="xl">
                    <CustomerLookupCard
                        control={form.control}
                        name="reff_id_pelanggan"
                        customer={customer}
                        onCustomer={setCustomer}
                        autoSearch={!!reffParam}
                        // Route key 'gas-in' is 'gas_in' on the server.
                        module={moduleKey.replace('-', '_') as 'sk' | 'sr' | 'gas_in'}
                    />
                    {customer && <CustomerLocationCard reff={customer.reff_id_pelanggan}/>}
                    <FormDateField
                        control={form.control}
                        name="tanggal"
                        label={`${config.dateLabel} *`}
                        placeholder="30/12/26"
                        // Field work already done: no date after today.
                        maximumDate={new Date()}
                        rules={{required: `${config.dateLabel} wajib diisi`}}
                    />
                    {config.isometric && <IsometricSourceField control={form.control}/>}
                    {config.extraFields.map((field: ExtraField) => {
                        if (!field.picker) return null
                        const choices = fieldOptions.options[field.key] ?? []
                        const none = fieldOptions.loaded && choices.length === 0
                        return (
                            <VStack key={field.key} space="xs">
                                <FormSelectField
                                    control={form.control}
                                    name={`extra.${field.key}`}
                                    label={field.label}
                                    placeholder={none ? 'Belum ada pilihan' : field.placeholder}
                                    isDisabled={choices.length === 0}
                                    // First choice empties it again: the field is optional.
                                    options={[
                                        {label: '(Tidak diisi)', value: ''},
                                        ...choices.map((o) => ({label: o, value: o})),
                                    ]}
                                />
                                {none && (
                                    <Text size="xs" className="text-slate-500">
                                        Buka sekali saat online untuk memuat pilihan.
                                    </Text>
                                )}
                            </VStack>
                        )
                    })}
                    {config.extraFields.filter((field: ExtraField) => !field.picker).map((field: ExtraField) => (
                        <FormTextField
                            key={field.key}
                            control={form.control}
                            name={`extra.${field.key}`}
                            label={field.required ? `${field.label} *` : field.label}
                            placeholder={field.placeholder}
                            maxLength={field.maxLength ?? 50}
                            keyboardType={extraFieldKeyboard(field)}
                            rules={extraFieldRules(field)}
                        />
                    ))}
                    <FormTextField
                        control={form.control}
                        name="notes"
                        label="Keterangan"
                        placeholder="(Opsional)"
                        multiline
                    />
                </VStack>
                <Button className="bg-blue-400 flex-1 gap-3" onPress={() => next()}>
                    <ButtonText className="text-slate-100">
                        Lanjutkan
                    </ButtonText>
                    <FontAwesome6 name="arrow-right" color="#e2e8f0"/>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    )
}
