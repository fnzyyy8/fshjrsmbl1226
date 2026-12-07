import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useMemo, useState} from 'react';
import {Controller, type Control, type FieldValues, type Path, type RegisterOptions} from 'react-hook-form';
import {Modal, Pressable, ScrollView, StyleSheet, Text as RNText, TextInput, View, useWindowDimensions} from 'react-native';

import {
    FormControl,
    FormControlError,
    FormControlErrorText,
    FormControlLabel,
    FormControlLabelText,
} from '@/components/ui/form-control';
import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';

/** Show a search box when the list is longer than this. */
const SEARCH_FROM = 8;

export type SelectOption = { label: string; value: string };

type Props<T extends FieldValues> = {
    control: Control<T>;
    name: Path<T>;
    label: string;
    options: SelectOption[];
    placeholder?: string;
    rules?: RegisterOptions<T, Path<T>>;
    isDisabled?: boolean;
    /** Called after a new value is picked, e.g. to clear the fields that depend on it. */
    onPicked?: (value: string) => void;
};

/**
 * Pick one value from a list, connected to react-hook-form. Opens a scrollable list,
 * so it also works for long lists (e.g. every kelurahan of a project).
 *
 *   <FormSelectField control={form.control} name="jenis_pelanggan" label="Jenis" options={[...]}/>
 */
export function FormSelectField<T extends FieldValues>({
    control,
    name,
    label,
    options,
    placeholder = 'Pilih',
    rules,
    isDisabled = false,
    onPicked,
}: Props<T>) {
    const [open, setOpen] = useState(false);

    return (
        <Controller
            control={control}
            name={name}
            rules={rules}
            render={({field: {onChange, value}, fieldState: {error}}) => {
                const selected = options.find((o) => o.value === value);

                return (
                    <FormControl isInvalid={!!error} isDisabled={isDisabled}>
                        <FormControlLabel>
                            <FormControlLabelText className="text-slate-700">{label}</FormControlLabelText>
                        </FormControlLabel>
                        <Pressable
                            disabled={isDisabled}
                            onPress={() => setOpen(true)}
                            className={`min-h-9 flex-row items-center justify-between rounded-md border bg-white px-3 py-2 ${
                                error ? 'border-red-400' : 'border-slate-300'
                            } ${isDisabled ? 'opacity-50' : ''}`}>
                            <Text size="sm" className={selected ? 'text-slate-900' : 'text-slate-400'}>
                                {selected?.label ?? (value ? String(value) : placeholder)}
                            </Text>
                            <FontAwesome6 name="chevron-down" size={12} color="#64748B"/>
                        </Pressable>
                        <FormControlError>
                            <FormControlErrorText className="text-red-600">{error?.message}</FormControlErrorText>
                        </FormControlError>

                        <SelectDialog
                            open={open}
                            title={label}
                            options={options}
                            value={value}
                            onClose={() => setOpen(false)}
                            onSelect={(picked) => {
                                onChange(picked);
                                setOpen(false);
                                onPicked?.(picked);
                            }}
                        />
                    </FormControl>
                );
            }}
        />
    );
}

type DialogProps = {
    open: boolean;
    title: string;
    options: SelectOption[];
    value: unknown;
    onClose: () => void;
    onSelect: (value: string) => void;
};

/**
 * The list itself: a box in the middle of the screen with a fixed maximum height,
 * so every option is visible and long lists scroll inside it.
 */
function SelectDialog({open, title, options, value, onClose, onSelect}: DialogProps) {
    const {height} = useWindowDimensions();
    const [query, setQuery] = useState('');

    const shown = useMemo(() => {
        const q = query.trim().toLowerCase();
        return q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;
    }, [options, query]);

    const close = () => {
        setQuery('');
        onClose();
    };

    return (
        <Modal visible={open} transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
            <View style={styles.backdrop}>
                {/* Tapping outside the box closes it. */}
                <Pressable style={StyleSheet.absoluteFill} onPress={close}/>

                <View style={[styles.box, {maxHeight: Math.round(height * 0.7)}]}>
                    <View style={styles.header}>
                        <RNText style={styles.title} numberOfLines={1}>{title}</RNText>
                        <Pressable onPress={close} hitSlop={12}>
                            <FontAwesome6 name="xmark" size={16} color={Brand.slate500}/>
                        </Pressable>
                    </View>

                    {options.length > SEARCH_FROM && (
                        <TextInput
                            value={query}
                            onChangeText={setQuery}
                            placeholder="Cari..."
                            placeholderTextColor={Brand.slate400}
                            style={styles.search}
                        />
                    )}

                    <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                        {shown.length === 0 && <RNText style={styles.empty}>Tidak ada pilihan.</RNText>}
                        {shown.map((option) => {
                            const active = option.value === value;
                            return (
                                <Pressable
                                    key={option.value}
                                    onPress={() => {
                                        setQuery('');
                                        onSelect(option.value);
                                    }}
                                    style={({pressed}) => [
                                        styles.option,
                                        active && styles.optionActive,
                                        pressed && styles.optionPressed,
                                    ]}>
                                    <RNText style={[styles.optionText, active && styles.optionTextActive]}>
                                        {option.label}
                                    </RNText>
                                    {active && <FontAwesome6 name="check" size={14} color={Brand.navy}/>}
                                </Pressable>
                            );
                        })}
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
    },
    box: {
        width: '100%',
        maxWidth: 440,
        overflow: 'hidden',
        borderRadius: 16,
        backgroundColor: Brand.white,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: Brand.slate200,
    },
    title: {flex: 1, fontSize: 16, fontWeight: '600', color: Brand.slate900},
    search: {
        margin: 12,
        marginBottom: 4,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: Brand.slate200,
        borderRadius: 8,
        fontSize: 14,
        color: Brand.slate900,
        backgroundColor: Brand.white,
    },
    // flexGrow 0: the list is as tall as its options, up to the box's maximum height.
    list: {flexGrow: 0},
    empty: {padding: 16, fontSize: 14, color: Brand.slate500, textAlign: 'center'},
    option: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
        paddingHorizontal: 16,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: Brand.slate100,
    },
    optionActive: {backgroundColor: '#EFF8FD'},
    optionPressed: {backgroundColor: Brand.slate100},
    optionText: {flex: 1, fontSize: 15, color: Brand.slate900},
    optionTextActive: {fontWeight: '600', color: Brand.navyDark},
});
