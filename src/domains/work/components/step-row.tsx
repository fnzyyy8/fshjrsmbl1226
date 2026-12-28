import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Pressable, StyleSheet, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import type {DraftStep} from '@/domains/drafts/types';

export const STEP_LABELS: Record<DraftStep, string> = {data: 'Data', material: 'Material', photos: 'Foto'};

/** Data / Material / Foto: any step can be opened at any time; a check marks the finished ones. */
export function StepRow({steps, active, done, onChange}: {
    steps: DraftStep[], active: DraftStep, done: Set<DraftStep>, onChange: (step: DraftStep) => void,
}) {
    return (
        <View style={styles.row}>
            {steps.map((step) => {
                const selected = step === active;
                const color = selected ? Brand.white : Brand.slate700;
                return (
                    <Pressable key={step} onPress={() => onChange(step)} accessibilityRole="button"
                               accessibilityState={{selected}}
                               accessibilityLabel={`${STEP_LABELS[step]}${done.has(step) ? ', lengkap' : ''}`}
                               style={[styles.step, selected && styles.active]}>
                        {done.has(step) && <FontAwesome6 name="check" size={12} color={color}/>}
                        <Text size="sm" className="font-semibold" style={{color}}>{STEP_LABELS[step]}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {flexDirection: 'row', gap: 6, paddingHorizontal: 16, paddingTop: 12},
    step: {
        flex: 1, minHeight: 48, borderRadius: 10, borderWidth: 1, borderColor: '#CBD5E1', backgroundColor: Brand.white,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    },
    active: {backgroundColor: Brand.ocean, borderColor: Brand.ocean},
});
