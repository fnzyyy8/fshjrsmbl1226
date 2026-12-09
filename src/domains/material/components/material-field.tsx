import {Controller, type Control} from "react-hook-form";

import {HStack} from "@/components/ui/hstack";
import {Input, InputField} from "@/components/ui/input";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import type {MaterialItem, MaterialValues} from "@/domains/material/items";

type Props = {
    control: Control<MaterialValues>,
    item: MaterialItem,
    /** Keyboard "next" key: focus the following row. Not given on the last row (shows "done"). */
    onNext?: () => void,
}

/** A plain decimal such as "4" or "4.5". The comma from an Indonesian keyboard is turned into a dot on input. */
function isDecimal(text: string) {
    return /^\d+(\.\d+)?$/.test(text)
}

/** One material row: label on the left, a number box on the right (whole numbers for pcs, decimals for m). */
export function MaterialField({control, item, onNext}: Props) {
    const isLength = item.unit === 'm'
    const min = item.min ?? 0
    const max = item.max ?? 100
    return (
        <Controller
            control={control}
            name={item.key}
            rules={{
                // Same rules as SkData / SrData::getMaterialValidationRules().
                validate: (v) => {
                    const text = (v ?? '').trim()
                    if (text === '') return item.optional || 'Wajib diisi'
                    if (isLength ? !isDecimal(text) : !/^\d+$/.test(text)) {
                        return isLength ? 'Angka tidak valid, contoh 4.5' : 'Isi angka bulat, contoh 2'
                    }
                    const n = Number(text)
                    if (n < min) return `Minimal ${min}`
                    if (n > max) return `Maksimal ${max}`
                    return true
                },
            }}
            render={({field: {onChange, onBlur, value, ref}, fieldState: {error}}) => (
                <VStack className="border-b border-slate-100 px-3 py-2">
                    <HStack className="items-center" space="sm">
                        <Text size="sm" className="flex-1 text-slate-900">
                            {item.label}
                            {item.optional && <Text size="xs" className="text-slate-400"> (opsional)</Text>}
                        </Text>
                        <Input className="w-24 border-slate-300 bg-white dark:bg-white">
                            <InputField
                                className="text-slate-900 placeholder:text-slate-400"
                                // Not the text-right class: react-native-css crashes on textAlign in a TextInput.
                                textAlign="right"
                                // Same as FormTextField: without it Android cuts the digits in half.
                                textAlignVertical="bottom"
                                keyboardType={isLength ? 'decimal-pad' : 'number-pad'}
                                // The ref lets the page move focus here with form.setFocus().
                                ref={ref}
                                returnKeyType={onNext ? 'next' : 'done'}
                                // "next" keeps the keyboard open while the focus moves on.
                                submitBehavior={onNext ? 'submit' : 'blurAndSubmit'}
                                onSubmitEditing={onNext}
                                value={value ?? ''} onBlur={onBlur}
                                onChangeText={(t) => onChange(isLength ? t.replace(',', '.') : t)}/>
                        </Input>
                        <Text size="sm" className="w-7 text-slate-500">{item.unit}</Text>
                    </HStack>
                    {error && <Text size="xs" className="mt-1 text-right text-red-600">{error.message}</Text>}
                </VStack>
            )}
        />
    )
}
