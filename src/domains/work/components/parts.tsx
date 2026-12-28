import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import type {ComponentProps, ReactNode} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';

/** Small building blocks of the work screen. Everything to tap is at least 48 dp high. */

type IconName = ComponentProps<typeof FontAwesome6>['name'];

export function WorkButton({label, onPress, icon, iconRight, secondary, disabled, busy}: {
    label: string, onPress: () => void, icon?: IconName, iconRight?: IconName, secondary?: boolean,
    disabled?: boolean, busy?: boolean,
}) {
    const color = secondary ? Brand.ocean : Brand.white;
    return (
        <Pressable onPress={onPress} disabled={disabled || busy} accessibilityRole="button"
                   accessibilityState={{disabled: !!disabled || !!busy, busy: !!busy}}
                   style={({pressed}) => [
                       styles.button, secondary ? styles.secondary : styles.primary,
                       (disabled || pressed) && styles.dimmed,
                   ]}>
            {busy ? <ActivityIndicator color={color}/> : (
                <>
                    {icon && <FontAwesome6 name={icon} size={15} color={color}/>}
                    <Text className="shrink text-center font-semibold" style={{color}}>{label}</Text>
                    {iconRight && <FontAwesome6 name={iconRight} size={15} color={color}/>}
                </>
            )}
        </Pressable>
    );
}

/** The buttons under the page, above the phone's navigation bar. */
export function WorkFooter({children}: { children: ReactNode }) {
    const insets = useSafeAreaInsets();
    return <View style={[styles.footer, {paddingBottom: insets.bottom + 12}]}>{children}</View>;
}

const TONES = {
    amber: 'bg-amber-100 text-amber-800', green: 'bg-emerald-100 text-emerald-800', blue: 'bg-sky-100 text-sky-800',
    red: 'bg-red-100 text-red-800', grey: 'bg-slate-200 text-slate-700',
};
export type Tone = keyof typeof TONES;

export function Pill({label, tone}: { label: string, tone: Tone }) {
    return (
        <Text size="xs" className={`overflow-hidden rounded-full px-2.5 py-1 font-semibold ${TONES[tone]}`}>{label}</Text>
    );
}

const NOTICES = {
    amber: ['border-amber-300 bg-amber-50', 'text-amber-900'], red: ['border-red-300 bg-red-50', 'text-red-900'],
    blue: ['border-sky-200 bg-sky-50', 'text-sky-900'], green: ['border-emerald-300 bg-emerald-50', 'text-emerald-900'],
} as const;

export function Notice({tone, title, text, children}: {
    tone: keyof typeof NOTICES, title?: string, text?: string, children?: ReactNode,
}) {
    const [box, ink] = NOTICES[tone];
    return (
        <View className={`gap-2 rounded-xl border p-4 ${box}`}>
            {!!title && <Text bold className={ink}>{title}</Text>}
            {!!text && <Text size="sm" className={ink}>{text}</Text>}
            {children}
        </View>
    );
}

export function WorkCard({title, children}: { title?: string, children: ReactNode }) {
    return (
        <View className="gap-3 rounded-xl border border-slate-200 bg-white p-4">
            {!!title && <Text bold className="text-slate-900">{title}</Text>}
            {children}
        </View>
    );
}

const styles = StyleSheet.create({
    button: {
        minHeight: 48, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 10,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    },
    primary: {backgroundColor: Brand.ocean},
    secondary: {backgroundColor: Brand.white, borderWidth: 1, borderColor: Brand.slate400},
    dimmed: {opacity: 0.5},
    footer: {
        paddingHorizontal: 16, paddingTop: 12, gap: 10,
        backgroundColor: Brand.white, borderTopWidth: 1, borderTopColor: Brand.slate200,
    },
});
