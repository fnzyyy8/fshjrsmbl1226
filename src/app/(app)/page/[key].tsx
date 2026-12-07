import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useLocalSearchParams, useNavigation} from 'expo-router';
import {useLayoutEffect} from 'react';
import {StyleSheet, Text, View} from 'react-native';

import {Brand} from '@/constants/brand';
import {CustomerList} from "@/domains/customers/components/customer-list";
import {ProjectList} from "@/domains/projects/components/project-list";

/** Data list pages from the sidebar. The lists themselves come next. */
const PAGES: Record<string, { title: string; icon: keyof typeof FontAwesome6.glyphMap }> = {
    customers: {title: 'Data Calon Pelanggan', icon: 'users'},
    sk: {title: 'SK Form', icon: 'fire'},
    sr: {title: 'SR Form', icon: 'house-user'},
    gas_in: {title: 'Gas In Form', icon: 'gas-pump'},
    projects: {title: 'Proyek', icon: 'diagram-project'}
};

export default function ListPage() {
    const {key} = useLocalSearchParams<{ key: string }>();
    const navigation = useNavigation();
    const page = PAGES[key ?? ''];

    useLayoutEffect(() => {
        navigation.setOptions({title: page?.title ?? 'JARS'});
    }, [navigation, page]);

    if (key === 'customers') return <CustomerList/>;
    if (key === 'projects') return <ProjectList/>;
    return (
        <View style={styles.center}>
            <View style={styles.iconBox}>
                <FontAwesome6 name={page?.icon ?? 'circle-question'} size={26} color={Brand.navy}/>
            </View>
            <Text style={styles.title}>{page?.title ?? 'Halaman tidak ditemukan'}</Text>
            {page &&
                <Text style={styles.text}>Daftar data untuk halaman ini sedang disiapkan di aplikasi mobile.</Text>}
        </View>
    );
}

const styles = StyleSheet.create({
    center: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10},
    iconBox: {
        width: 64,
        height: 64,
        borderRadius: 14,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: 'rgba(4, 155, 213, 0.10)',
        marginBottom: 6,
    },
    title: {fontSize: 18, fontWeight: '700', color: Brand.slate900, textAlign: 'center'},
    text: {fontSize: 14, lineHeight: 20, color: Brand.slate600, textAlign: 'center', maxWidth: 360},
});
