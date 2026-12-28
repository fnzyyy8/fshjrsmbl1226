import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Pressable, View} from 'react-native';

import {Text} from '@/components/ui/text';

/** The line under the tabs that says where the input is: on the phone, or also on the server. */
export function SaveStatus({text, failed, onRetry}: { text: string, failed: boolean, onRetry: () => void }) {
    if (!text) return null;
    const onServer = text.includes('dan server');
    const color = failed ? '#991B1B' : onServer ? '#065F46' : '#075985';
    return (
        <View accessibilityLiveRegion="polite"
              className={`flex-row items-center gap-2 px-4 py-2 ${failed ? 'bg-red-100' : onServer ? 'bg-emerald-100' : 'bg-sky-100'}`}>
            <FontAwesome6 name={failed ? 'triangle-exclamation' : onServer ? 'cloud' : 'mobile-screen'} size={14} color={color}/>
            <Text size="sm" className="flex-1 font-medium" style={{color}}>{text}</Text>
            {failed && (
                <Pressable onPress={onRetry} accessibilityRole="button" hitSlop={14}>
                    <Text size="sm" bold className="underline" style={{color}}>Coba lagi</Text>
                </Pressable>
            )}
        </View>
    );
}
