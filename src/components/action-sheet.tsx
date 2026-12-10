import {BottomSheet, Column, Row, Text} from '@expo/ui';
import {fillMaxWidth} from '@expo/ui/jetpack-compose/modifiers';
import {Platform} from 'react-native'

export type SheetAction = {
    label: string;
    tone?: 'green' | 'blue' | 'red' | 'amber';
    onPress: () => void;
};

const tones = {
    green: {bg: '#E8F5E9', fg: '#2E7D32'},
    blue: {bg: '#E3EBF7', fg: '#1E5FB4'},
    red: {bg: '#F8E1E3', fg: '#B71C1C'},
    amber: {bg: '#FFF3E0', fg: '#B45309'},
};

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
                    const tone = tones[action.tone ?? 'blue'];
                    return (
                        <Row key={action.label}
                             onPress={() => {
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
                    );
                })}
            </Column>
        </BottomSheet>
    );
}