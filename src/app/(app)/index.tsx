import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {router} from 'expo-router';
import {useEffect, useState} from 'react';
import {
    Alert,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
    useWindowDimensions,
} from 'react-native';

import {ModuleCard} from '@/components/module-card';
import {Brand} from '@/constants/brand';
import {useAuth} from '@/stores/auth';
import {inputModuleOf} from '@/domains/modules/config';
import {hasServerPickers, refreshFieldOptions} from '@/domains/modules/options';

/**
 * The Calon Pelanggan card opens the customer list in the app (the web card still opens the
 * create form), so its server text "Buat Data Calon Pelanggan" is replaced here.
 */
const CARD_TEXT: Record<string, { action: string, description: string, icon: string }> = {
    customers: {
        action: 'Lihat Data Calon Pelanggan',
        description: 'Daftar calon pelanggan beserta aksi SK, SR, dan Gas In.',
        icon: 'users',
    },
};

/** Web-only modules not offered in the app (jalur is done on the web). */
const HIDDEN_MODULES = ['jalur_lowering', 'jalur_joint'];

/**
 * Calon Pelanggan opens the customer list (offline: the customers saved on the phone);
 * SK / SR / Gas In ask for the customer first, then open its work screen; the others show the module screen.
 */
function openModule(key: string) {
    if (key === 'customers') {
        router.push('/customers');
        return;
    }
    const inputModule = inputModuleOf(key);
    if (inputModule) {
        router.push({pathname: '/create/[module]', params: {module: inputModule}});
        return;
    }
    router.push({pathname: '/module/[key]', params: {key}});
}

export default function ModuleMenuScreen() {
    const {user, refreshUser} = useAuth();
    const {width} = useWindowDimensions();
    const [refreshing, setRefreshing] = useState(false);

    // While online, keep the picker choices (SR jenis tapping) saved on the phone for offline forms.
    useEffect(() => {
        for (const m of user?.modules ?? []) {
            const module = inputModuleOf(m.key);
            if (module && hasServerPickers(module)) refreshFieldOptions(module).catch(() => undefined);
        }
    }, [user]);

    if (!user) return null;

    const modules = (user.modules ?? [])
        .filter((m) => !HIDDEN_MODULES.includes(m.key))
        .map((m) => ({...m, ...CARD_TEXT[m.key]}));
    const twoColumns = width >= 640 && modules.length > 1;
    const displayName = user.full_name || user.name;

    async function onRefresh() {
        setRefreshing(true);
        try {
            await refreshUser();
        } catch {
            Alert.alert('Gagal memuat', 'Tidak dapat memuat ulang data. Periksa koneksi Anda.');
        } finally {
            setRefreshing(false);
        }
    }

    return (
        <View style={styles.flex}>
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Brand.navy}/>}>
                <View style={styles.intro}>
                    <Text style={styles.heading}>Pilih Modul Input</Text>
                    <Text style={styles.lead}>
                        Halo, <Text style={styles.leadName}>{displayName}</Text>. Pilih modul di bawah untuk langsung
                        membuka halaman
                        pembuatan data.
                    </Text>
                </View>

                {modules.length > 0 ? (
                    <View style={[styles.grid, twoColumns && styles.gridTwo]}>
                        {modules.map((m) => (
                            <View key={m.key} style={twoColumns ? styles.cellHalf : styles.cellFull}>
                                <ModuleCard
                                    module={m}
                                    onPress={() => openModule(m.key)}
                                />
                            </View>
                        ))}
                    </View>
                ) : (
                    <View style={styles.empty}>
                        <View style={styles.emptyIcon}>
                            <FontAwesome6 name="lock" size={18} color={Brand.slate500}/>
                        </View>
                        <Text style={styles.emptyTitle}>Belum Ada Modul yang Dapat Diakses</Text>
                        <Text style={styles.emptyText}>
                            Akun Anda belum memiliki akses modul input. Hubungi administrator untuk mengatur role akun
                            Anda.
                        </Text>
                    </View>
                )}
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: {flex: 1, backgroundColor: Brand.slate50},

    content: {
        width: '100%',
        maxWidth: 896,
        alignSelf: 'center',
        paddingHorizontal: 16,
        paddingTop: 24,
        paddingBottom: 40,
    },
    intro: {marginBottom: 24},
    heading: {fontSize: 24, fontWeight: '700', color: Brand.slate900, letterSpacing: -0.3},
    lead: {marginTop: 6, fontSize: 14, lineHeight: 21, color: Brand.slate600},
    leadName: {fontWeight: '600', color: '#1E293B'},

    grid: {gap: 16},
    gridTwo: {flexDirection: 'row', flexWrap: 'wrap', gap: 20},
    cellFull: {width: '100%'},
    cellHalf: {width: '48.5%'},

    empty: {
        backgroundColor: Brand.white,
        borderWidth: 1,
        borderColor: Brand.slate200,
        borderRadius: 12,
        padding: 24,
        alignItems: 'center',
    },
    emptyIcon: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: Brand.slate100,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 12,
    },
    emptyTitle: {fontSize: 16, fontWeight: '600', color: Brand.slate900, textAlign: 'center'},
    emptyText: {marginTop: 4, fontSize: 14, lineHeight: 20, color: Brand.slate600, textAlign: 'center'},
});
