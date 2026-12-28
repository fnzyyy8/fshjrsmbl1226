import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Controller, type Control, type FieldValues, type Path, type RegisterOptions} from 'react-hook-form';

import {DateTimePicker, DateTimePickerInput, DateTimePickerTrigger} from '@/components/ui/date-time-picker';
import {
    FormControl,
    FormControlError,
    FormControlErrorText,
    FormControlLabel,
    FormControlLabelText,
} from '@/components/ui/form-control';

type Props<T extends FieldValues> = {
    control: Control<T>;
    name: Path<T>;
    label: string;
    placeholder?: string;
    rules?: RegisterOptions<T, Path<T>>;
    minimumDate?: Date;
    maximumDate?: Date;
    /** Called after a date is picked, e.g. to save it. */
    onPicked?: () => void;
};

/** 'YYYY-MM-DD' (the format Laravel expects) → Date at local midnight, or undefined. */
function parseDate(value: string | null | undefined): Date | undefined {
    if (!value) return undefined;
    const [y, m, d] = value.split('-').map(Number);
    return y && m && d ? new Date(y, m - 1, d) : undefined;
}

/** Date → 'YYYY-MM-DD' in local time (toISOString would shift the day by the timezone). */
export function toDateString(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Date picker connected to react-hook-form. The form value is a 'YYYY-MM-DD' string, ready to send to the API.
 * Android: system date dialog. Web: gluestack calendar.
 *
 *   <FormDateField control={form.control} name="tanggal_mulai" label="Tanggal Mulai"/>
 */
export function FormDateField<T extends FieldValues>({
                                                         control,
                                                         name,
                                                         label,
                                                         placeholder = 'Pilih tanggal',
                                                         rules,
                                                         minimumDate,
                                                         maximumDate,
                                                         onPicked,
                                                     }: Props<T>) {
    return (
        <Controller
            control={control}
            name={name}
            rules={rules}
            render={({field: {onChange, value}, fieldState: {error}}) => (
                <FormControl isInvalid={!!error}>
                    <FormControlLabel>
                        <FormControlLabelText className="text-slate-700">{label}</FormControlLabelText>
                    </FormControlLabel>
                    <DateTimePicker
                        mode="date"
                        format="DD/MM/YYYY"
                        placeholder={placeholder}
                        value={parseDate(value)}
                        onChange={(date) => {
                            onChange(date ? toDateString(date) : '');
                            onPicked?.();
                        }}
                        minimumDate={minimumDate}
                        maximumDate={maximumDate}
                    >
                        <DateTimePickerTrigger size="sm"
                                               className="rounded-md border border-slate-300 bg-white dark:bg-white px-3">
                            <DateTimePickerInput className="flex-1 text-slate-900 placeholder:text-slate-400"/>
                            <FontAwesome6 name="calendar" size={16} color="#64748B"/>
                        </DateTimePickerTrigger>
                    </DateTimePicker>
                    <FormControlError>
                        <FormControlErrorText className="text-red-600">{error?.message}</FormControlErrorText>
                    </FormControlError>
                </FormControl>
            )}
        />
    );
}
