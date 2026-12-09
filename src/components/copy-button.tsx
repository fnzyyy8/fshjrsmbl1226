import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import * as Clipboard from 'expo-clipboard';
import {useEffect, useState} from 'react';
import {Pressable} from 'react-native';

import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';

type Props = {
    /** Text put on the clipboard, e.g. a Reff ID. */
    value: string;
    /** Optional label next to the icon. */
    label?: string;
};

/** Small copy icon; shows a check and "Disalin" for 2 seconds after copying. */
export function CopyButton({value, label}: Props) {
    const [copied, setCopied] = useState(false);

    useEffect(() => {
        if (!copied) return;
        const timer = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timer);
    }, [copied]);

    async function copy() {
        await Clipboard.setStringAsync(value);
        setCopied(true);
    }

    return (
        <Pressable onPress={copy} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Salin ${value}`}>
            <HStack className="items-center" space="xs">
                <FontAwesome6 name={copied ? 'check' : 'copy'} size={13} color={copied ? '#16a34a' : '#62748e'}/>
                {(copied || label) && (
                    <Text size="xs" className={copied ? 'text-green-600' : 'text-slate-500'}>
                        {copied ? 'Disalin' : label}
                    </Text>
                )}
            </HStack>
        </Pressable>
    );
}
