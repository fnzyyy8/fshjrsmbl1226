import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Pressable, StyleSheet, Text, View} from 'react-native';

import {Brand} from '@/constants/brand';
import type {InputModule} from '@/services/api';

type Props = {
    module: InputModule;
    onPress: () => void;
};

/** Module card, same layout as the web "Pilih Modul" page. */
export function ModuleCard({module, onPress}: Props) {
    const webOnly = !module.mobile;

    return (
        <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={`${module.title}. ${module.action}`}>
            {({pressed}) => (
                <View style={[styles.card, pressed && styles.cardPressed]}>
                    <View style={styles.top}>
                        <View style={[styles.iconBox, pressed && styles.iconBoxPressed]}>
                            <FontAwesome6
                                name={module.icon as keyof typeof FontAwesome6.glyphMap}
                                size={20}
                                color={pressed ? Brand.white : Brand.navy}
                            />
                        </View>
                        <View style={styles.body}>
                            <Text style={styles.title}>{module.title}</Text>
                            <Text style={styles.description}>{module.description}</Text>
                        </View>
                    </View>

                    <View style={styles.bottom}>
                        {webOnly ? (
                            <View style={styles.webBadge}>
                                <FontAwesome6 name="globe" size={12} color={Brand.slate500}/>
                                <Text style={styles.webBadgeText}>Tersedia di versi web</Text>
                            </View>
                        ) : (
                            <View style={styles.action}>
                                <FontAwesome6 name={module.key === 'customers' ? 'list' : 'circle-plus'} size={14} color={Brand.green}/>
                                <Text style={styles.actionText}>{module.action}</Text>
                            </View>
                        )}
                        <FontAwesome6 name="chevron-right" size={12} color={pressed ? Brand.navy : Brand.slate400}/>
                    </View>
                </View>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: Brand.white,
        borderWidth: 1,
        borderColor: Brand.slate200,
        borderRadius: 12,
        padding: 18,
        minHeight: 136,
        justifyContent: 'space-between',
        boxShadow: '0 1px 2px rgba(15, 23, 42, 0.05)',
    },
    cardPressed: {
        borderColor: Brand.navy,
        backgroundColor: Brand.lightBlue,
    },
    top: {flexDirection: 'row', alignItems: 'flex-start', gap: 14},
    iconBox: {
        width: 48,
        height: 48,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(4, 155, 213, 0.10)',
    },
    iconBoxPressed: {backgroundColor: Brand.navy},
    body: {flex: 1, minWidth: 0},
    title: {fontSize: 16, fontWeight: '600', color: Brand.slate900},
    description: {marginTop: 4, fontSize: 13.5, lineHeight: 20, color: Brand.slate600},

    bottom: {
        marginTop: 18,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: Brand.slate100,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    action: {flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1},
    actionText: {fontSize: 14, fontWeight: '600', color: Brand.navy, flexShrink: 1},
    webBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: Brand.slate100,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
    },
    webBadgeText: {fontSize: 12, fontWeight: '500', color: Brand.slate500},
});
