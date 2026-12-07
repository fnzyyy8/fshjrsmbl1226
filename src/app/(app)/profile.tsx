import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {LinearGradient} from 'expo-linear-gradient';
import {ScrollView, StyleSheet, Text, View} from 'react-native';

import {Brand} from '@/constants/brand';
import {useAuth} from '@/stores/auth';
import {roleLabel} from '@/lib/sidebar';

type IconName = keyof typeof FontAwesome6.glyphMap;

export default function ProfileScreen() {
    const {user} = useAuth();
    if (!user) return null;

    const lastLogin = user.last_login
        ? new Date(user.last_login).toLocaleString('id-ID', {dateStyle: 'medium', timeStyle: 'short'})
        : '-';

    return (
        <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.card}>
                <LinearGradient colors={[Brand.navy, Brand.green]} start={{x: 0, y: 0}} end={{x: 1, y: 1}}
                                style={styles.avatar}>
                    <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
                </LinearGradient>
                <Text style={styles.name}>{user.full_name || user.name}</Text>
                <Text style={styles.username}>@{user.username}</Text>
                <View style={styles.roles}>
                    {user.active_roles.map((role) => (
                        <Text key={role} style={styles.roleChip}>
                            {roleLabel(role)}
                        </Text>
                    ))}
                </View>
            </View>

            <View style={styles.card}>
                <Row icon="envelope" label="Email" value={user.email || '-'}/>
                <Row icon="clock" label="Login terakhir" value={lastLogin}/>
                <Row
                    icon="diagram-project"
                    label="Proyek"
                    value={user.projects.length ? user.projects.map((p) => p.nama_proyek).join(', ') : '-'}
                    last
                />
            </View>

            <Text style={styles.note}>Ubah profil, password, dan tanda tangan melalui JARS versi web.</Text>
        </ScrollView>
    );
}

function Row({icon, label, value, last}: { icon: IconName; label: string; value: string; last?: boolean }) {
    return (
        <View style={[styles.row, !last && styles.rowBorder]}>
            <FontAwesome6 name={icon} size={15} color={Brand.navy} style={styles.rowIcon}/>
            <View style={styles.rowText}>
                <Text style={styles.rowLabel}>{label}</Text>
                <Text style={styles.rowValue}>{value}</Text>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    content: {padding: 16, gap: 16, width: '100%', maxWidth: 640, alignSelf: 'center'},
    card: {
        backgroundColor: Brand.white,
        borderWidth: 1,
        borderColor: Brand.slate200,
        borderRadius: 12,
        padding: 20,
        alignItems: 'stretch',
    },
    avatar: {
        width: 72,
        height: 72,
        borderRadius: 36,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        marginBottom: 12,
    },
    avatarText: {color: Brand.white, fontSize: 28, fontWeight: '600'},
    name: {fontSize: 18, fontWeight: '700', color: Brand.slate900, textAlign: 'center'},
    username: {fontSize: 13, color: Brand.slate500, textAlign: 'center', marginTop: 2},
    roles: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, marginTop: 12},
    roleChip: {
        fontSize: 12,
        color: Brand.slate600,
        backgroundColor: Brand.slate100,
        borderRadius: 999,
        paddingHorizontal: 10,
        paddingVertical: 4,
        overflow: 'hidden',
    },
    row: {flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 12},
    rowBorder: {borderBottomWidth: 1, borderBottomColor: Brand.slate100},
    rowIcon: {width: 22, marginTop: 2, marginRight: 12, textAlign: 'center'},
    rowText: {flex: 1},
    rowLabel: {fontSize: 12, color: Brand.slate500},
    rowValue: {fontSize: 14, color: Brand.slate900, marginTop: 2},
    note: {fontSize: 12, color: Brand.slate500, textAlign: 'center'},
});
