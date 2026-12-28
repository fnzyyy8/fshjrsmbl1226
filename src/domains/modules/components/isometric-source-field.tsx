import {type Control, type FieldValues, type Path, useWatch} from 'react-hook-form';

import {FormSelectField} from '@/components/form-select-field';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {ISOMETRIC_SOURCE_HINTS, ISOMETRIC_SOURCES, ISOMETRIC_WEB_MESSAGE, type IsometricSource} from '@/domains/modules/isometric';
import {notify} from '@/lib/dialog';

/**
 * SK / SR first step: where the isometric comes from. Picking "aplikasi" tells the user right away
 * to draw it in the web app; the photos page then has no isometric slot. The hint under the picker
 * says what the photos page asks for (camera / gallery image, or a PDF scan).
 */
export function IsometricSourceField<T extends FieldValues>({control, onPicked}: { control: Control<T>, onPicked?: () => void }) {
    const name = 'isometric_source' as Path<T>;
    const source = useWatch({control, name}) as string | undefined;
    const hint = source ? ISOMETRIC_SOURCE_HINTS[source as IsometricSource] : undefined;

    return (
        <VStack space="xs">
            <FormSelectField
                control={control}
                name={name}
                label="Sumber Isometrik *"
                placeholder="Pilih sumber isometrik"
                options={ISOMETRIC_SOURCES}
                rules={{required: 'Sumber isometrik wajib dipilih'}}
                onPicked={(value) => {
                    onPicked?.();
                    if (value === 'aplikasi') void notify('Gunakan Aplikasi Web', ISOMETRIC_WEB_MESSAGE);
                }}
            />
            {hint && (
                <Text size="sm" className={source === 'aplikasi' ? 'text-amber-700' : 'text-slate-500'}>{hint}</Text>
            )}
        </VStack>
    );
}
