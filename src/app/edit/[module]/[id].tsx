import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router, Stack, useLocalSearchParams} from "expo-router";
import {useEffect} from "react";
import {useForm} from "react-hook-form";
import {ActivityIndicator, View} from "react-native";
import {KeyboardAwareScrollView} from "react-native-keyboard-controller";

import {FormDateField} from "@/components/form-date-field";
import {FormSelectField} from "@/components/form-select-field";
import {FormTextField} from "@/components/form-text-field";
import {Button, ButtonText} from "@/components/ui/button";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {CustomerLocationCard} from "@/domains/customers/components/customer-location-card";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";
import {type ExtraField, extraFieldKeyboard, extraFieldRules, extraFromApi, INPUT_MODULES, type InputModule, type ModuleFormValues} from "@/domains/modules/config";
import {useFieldOptions} from "@/domains/modules/options";
import {useModuleDetail} from "@/domains/modules/queries";
import {IsometricSourceField} from "@/domains/modules/components/isometric-source-field";
import {useScreenPadding} from "@/lib/use-screen-padding";

/**
 * Edit, step 1 of SK / SR / Gas In: the same fields as the create page, filled from the server.
 * The customer cannot change. Then the same material and photo pages, with `id` in the params
 * so they load the saved values too.
 */
export default function EditModuleScreen() {
    const screenPadding = useScreenPadding();
    const {module: moduleKey, id} = useLocalSearchParams<{ module: string, id: string }>()
    const config = INPUT_MODULES[moduleKey as InputModule]
    const module = config ? moduleKey as InputModule : undefined

    const {data, error, isPending} = useModuleDetail(module, id)
    const fieldOptions = useFieldOptions(module)
    const form = useForm<ModuleFormValues>()

    // Fill the form once the record arrives.
    useEffect(() => {
        if (!data || !config) return
        const extra: Record<string, string> = {}
        for (const field of config.extraFields as ExtraField[]) {
            extra[field.key] = extraFromApi(field, data.materials[field.key])
        }
        form.reset({
            reff_id_pelanggan: data.reff_id_pelanggan, tanggal: data.tanggal ?? '', notes: data.notes ?? '', extra,
            isometric_source: data.isometric_source ?? '',
        })
    }, [data, config, form])

    if (!config) return <Text className="m-6 text-center text-slate-600">Modul tidak dikenali: {moduleKey}</Text>
    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator/>
            </View>
        )
    }
    if (!data) return <Text className="m-6 text-center text-slate-600">{error?.message ?? 'Data tidak ditemukan.'}</Text>

    const next = form.handleSubmit((values) => {
        const params = {
            module: moduleKey,
            id,
            reff: data.reff_id_pelanggan,
            name: data.nama_pelanggan ?? '',
            tanggal: values.tanggal ?? '',
            notes: values.notes ?? '',
            isometric_source: values.isometric_source ?? '',
            // A signed BA locks the header and materials: the last page sends only the photos.
            data_locked: data.data_lock ? '1' : '',
            ...values.extra,
        }
        // Material (SK, SR), then Dokumentasi, then the BA step (can be skipped).
        if (config.hasMaterial) router.push({pathname: '/material/[module]', params})
        else router.push({pathname: '/photos/[module]', params})
    })

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: config.title.replace('Tambah', 'Edit')}}/>
            <VStack space="xl">
                <CustomerNameCard name={data.nama_pelanggan ?? ''} reff={data.reff_id_pelanggan}/>
                <CustomerLocationCard reff={data.reff_id_pelanggan}/>
                {!!data.data_lock && (
                    <View className="rounded-xl border border-amber-300 bg-amber-50 p-3">
                        <Text className="text-sm text-amber-900">
                            {data.data_lock} Perubahan data dan material tidak disimpan; foto masih bisa diganti.
                        </Text>
                    </View>
                )}
                <FormDateField
                    control={form.control}
                    name="tanggal"
                    label={`${config.dateLabel} *`}
                    placeholder="30/12/26"
                    maximumDate={new Date()}
                    rules={{required: `${config.dateLabel} wajib diisi`}}
                />
                {config.isometric && <IsometricSourceField control={form.control}/>}
                {(config.extraFields as ExtraField[]).map((field) => {
                    if (!field.picker) {
                        return (
                            <FormTextField key={field.key} control={form.control} name={`extra.${field.key}`}
                                           label={field.required ? `${field.label} *` : field.label} placeholder={field.placeholder}
                                           maxLength={field.maxLength ?? 50} keyboardType={extraFieldKeyboard(field)}
                                           rules={extraFieldRules(field)}/>
                        )
                    }
                    const choices = fieldOptions.options[field.key] ?? []
                    return (
                        <FormSelectField key={field.key} control={form.control} name={`extra.${field.key}`}
                                         label={field.label} placeholder={field.placeholder}
                                         isDisabled={choices.length === 0}
                                         options={[
                                             {label: '(Tidak diisi)', value: ''},
                                             ...choices.map((o) => ({label: o, value: o})),
                                         ]}/>
                    )
                })}
                <FormTextField control={form.control} name="notes" label="Keterangan" placeholder="(Opsional)" multiline/>
                <Button className="bg-blue-400 gap-3" onPress={() => next()}>
                    <ButtonText className="text-slate-100">Lanjutkan</ButtonText>
                    <FontAwesome6 name="arrow-right" color="#e2e8f0"/>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    )
}
