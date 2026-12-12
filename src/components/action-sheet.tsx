import {BottomSheet, Column, Row, Text} from '@expo/ui';
import {fillMaxWidth} from '@expo/ui/jetpack-compose/modifiers';
import {Fragment} from 'react';
import {Platform} from 'react-native'

export type SheetAction = {
    label: string;
    tone?: 'green' | 'blue' | 'red' | 'amber';
    /** Grey and not pressable. */
    disabled?: boolean;
    /** Draws a line above this action, to set it apart from the ones before. */
    divider?: boolean;
    onPress: () => void;
};

const tones = {
    green: {bg: '#E8F5E9', fg: '#2E7D32'},
    blue: {bg: '#E3EBF7', fg: '#1E5FB4'},
    red: {bg: '#F8E1E3', fg: '#B71C1C'},
    amber: {bg: '#FFF3E0', fg: '#B45309'},
};

const disabledTone = {bg: '#F1F5F9', fg: '#94A3B8'};

type Props = {
    visible: boolean;
    title: string;
    actions: SheetAction[];
    onClose: () => void;
};

/** Native bottom sheet (Material on Android, SwiftUI on iOS) with a list of action buttons. */
export function ActionSheet({visible, title, actions, onClose}: Props) {
    return (
        <BottomSheet isPresented={visible} onDismiss={onClose} contentPadding={16} containerColor="#FFFFFF">
            <Column spacing={8}
                    style={{width: '100%'}}
                    modifiers={Platform.OS === 'android' ? [fillMaxWidth()] : undefined}>
                <Text textStyle={{fontSize: 18, fontWeight: '700', color: '#0F172A'}}>{title}</Text>
                {actions.map((action) => {
                    const tone = action.disabled ? disabledTone : tones[action.tone ?? 'blue'];
                    return (
                        <Fragment key={action.label}>
                            {action.divider && (
                                <Row style={{width: '100%', height: 1, backgroundColor: '#E2E8F0'}}
                                     modifiers={Platform.OS === 'android' ? [fillMaxWidth()] : undefined}/>
                            )}
                            <Row disabled={action.disabled}
                                 onPress={action.disabled ? undefined : () => {
                                     onClose();
                                     action.onPress();
                                 }}
                                 style={{
                                     width: '100%',
                                     backgroundColor: tone.bg,
                                     borderRadius: 8,
                                     paddingHorizontal: 16,
                                     paddingVertical: 14,
                                 }}
                                 // width '100%' alone leaves the button as wide as its text on Android:
                                 // fillMaxWidth stretches it to the sheet's width, like the Column above.
                                 modifiers={Platform.OS === 'android' ? [fillMaxWidth()] : undefined}>
                                <Text textStyle={{color: tone.fg, fontSize: 16}}>{action.label}</Text>
                            </Row>
                        </Fragment>
                    );
                })}
            </Column>
        </BottomSheet>
    );
}