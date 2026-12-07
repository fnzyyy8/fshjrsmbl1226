import {Column, Text, TextInput, type TextInputProps} from '@expo/ui';

import {fullWidth} from '@/lib/expo-ui';

type Props = Omit<TextInputProps, 'style' | 'modifiers'> & {
    label: string;
    error?: string;
};

export function UiTextField({label, error, ...input}: Props) {
    return (
        <Column spacing={4} modifiers={fullWidth} style={{width: '100%'}}>
    <Text textStyle={{fontSize: 14, fontWeight: '500', color: '#334155'}}>{label}</Text>
    <TextInput {...input}
    modifiers={fullWidth}
    placeholderTextColor="#94A3B8"
    textStyle={{fontSize: 16, color: '#0F172A'}}
    style={{
        width: '100%',
            backgroundColor: '#FFFFFF',
            borderWidth: 1,
            borderColor: error ? '#EF4444' : '#CBD5E1',
            borderRadius: 8,
            paddingHorizontal: 12,
            paddingVertical: 10,
    }}/>
    {!!error && <Text textStyle={{fontSize: 12, color: '#DC2626'}}>{error}</Text>}
    </Column>
    );
    }