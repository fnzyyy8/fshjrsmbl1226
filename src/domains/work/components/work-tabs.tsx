import {Pressable, StyleSheet, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';

export type WorkTab = { key: string, label: string, note: string, tone?: 'amber' | 'green' | 'red' | 'grey' };

const COLORS = {amber: '#92400E', green: '#065F46', red: '#991B1B', grey: Brand.slate600};

/** SK / SR / Gas In / TTD of one customer, each with its status. */
export function WorkTabs({tabs, active, onChange}: { tabs: WorkTab[], active: string, onChange: (key: string) => void }) {
    return (
        <View style={styles.row} accessibilityRole="tablist">
            {tabs.map((tab) => {
                const selected = tab.key === active;
                return (
                    <Pressable key={tab.key} onPress={() => onChange(tab.key)} accessibilityRole="tab"
                               accessibilityState={{selected}} accessibilityLabel={`${tab.label}, ${tab.note}`}
                               style={[styles.tab, selected && styles.active]}>
                        <Text bold={selected} className="text-slate-900">{tab.label}</Text>
                        <Text size="xs" numberOfLines={1} style={{color: COLORS[tab.tone ?? 'grey']}}>{tab.note}</Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    row: {flexDirection: 'row', backgroundColor: Brand.white, borderBottomWidth: 1, borderBottomColor: Brand.slate200},
    tab: {
        flex: 1, minHeight: 58, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2,
        borderBottomWidth: 4, borderBottomColor: Brand.white,
    },
    active: {backgroundColor: Brand.lightBlue, borderBottomColor: Brand.navy},
});
