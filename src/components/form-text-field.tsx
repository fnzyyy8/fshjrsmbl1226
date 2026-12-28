import type {ComponentProps} from 'react';
import {Controller, type Control, type FieldValues, type Path, type RegisterOptions} from 'react-hook-form';

import {
    FormControl,
    FormControlError,
    FormControlErrorText,
    FormControlHelper,
    FormControlHelperText,
    FormControlLabel,
    FormControlLabelText,
} from '@/components/ui/form-control';
import {Input, InputField} from '@/components/ui/input';

type Props<T extends FieldValues> = Omit<
    ComponentProps<typeof InputField>,
    'value' | 'defaultValue' | 'onChangeText' | 'onBlur'
> & {
    control: Control<T>;
    name: Path<T>;
    label: string;
    /** Short note under the input, hidden while an error is shown. */
    hint?: string;
    rules?: RegisterOptions<T, Path<T>>;
    /** Called after the field loses focus, e.g. to save it. */
    onLeave?: () => void;
};


/**
 * gluestack Input connected to react-hook-form: label, value, change, blur and error message in one line.
 *
 *   <FormTextField control={form.control} name="nama_proyek" label="Nama Proyek *" rules={{required: 'Wajib diisi'}}/>
 */
export function FormTextField<T extends FieldValues>({control, name, label, hint, rules, onLeave, ...input}: Props<T>) {

    const multiline = !!input.multiline
    return (
        <Controller
            control={control}
            name={name}
            rules={rules}
            render={({field: {onChange, onBlur, value, ref}, fieldState: {error}}) => (
                <FormControl isInvalid={!!error}>
                    <FormControlLabel>
                        <FormControlLabelText className="text-slate-700">{label}</FormControlLabelText>
                    </FormControlLabel>
                    <Input
                        className={`border-slate-300 bg-white dark:bg-white ${multiline ? 'h-24 items-start' : ''}`}>
                        <InputField
                            className="text-slate-900 placeholder:text-slate-400" {...input} value={value ?? ''}
                            textAlignVertical={multiline ? 'top' : 'bottom'}
                            onChangeText={onChange}
                            // The ref lets the page move focus here with form.setFocus().
                            ref={ref}
                            onBlur={() => {
                                onBlur();
                                onLeave?.();
                            }}/>
                    </Input>
                    {!!hint && !error && (
                        <FormControlHelper>
                            <FormControlHelperText className="text-xs text-slate-500">{hint}</FormControlHelperText>
                        </FormControlHelper>
                    )}
                    <FormControlError>
                        <FormControlErrorText className="text-red-600">{error?.message}</FormControlErrorText>
                    </FormControlError>
                </FormControl>
            )}
        />
    );
}
