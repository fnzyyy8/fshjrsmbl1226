import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {router, useFocusEffect} from 'expo-router';
import {useCallback, useState} from 'react';
import {useForm} from 'react-hook-form';
import {Alert, Pressable, ScrollView} from 'react-native';

import {CopyButton} from '@/components/copy-button';
import {Button, ButtonSpinner, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {Brand} from '@/constants/brand';
import {deleteCachedBaPdfs} from '@/domains/ba-signatures/api';
import {prepareBaOffline} from '@/domains/ba-signatures/queries';
import {CustomerLookupCard} from '@/domains/customers/components/customer-lookup-card';
import type {CustomerLookup} from '@/domains/customers/types';
import {
    formatSavedAt,
    listOfflineCustomers,
    OFFLINE_LIMIT_PER_ACCOUNT,
    type OfflineCustomer,
    removeOfflineCustomer,
    saveOfflineCustomer,
    timeLeft,
} from '@/domains/offline-customers/storage';
import {useBaTemplateStatus} from '@/domains/ba-templates/storage';
import {useAuth} from '@/stores/auth';

type SearchForm = { reff_id_pelanggan: string };

/**
 * Data Offline: search a customer while there is signal and save it on the phone,
 * so the SK / SR / Gas In search still finds it without signal.
 * Rules (3 days, 5 per account, own data only) live in domains/offline-customers/storage.ts.
 */
export default function OfflineDataScreen() {
    const {user, token} = useAuth();
    const templates = useBaTemplateStatus();
    const {control, reset} = useForm<SearchForm>({defaultValues: {reff_id_pelanggan: ''}});
    const [customer, setCustomer] = useState<CustomerLookup | null>(null);
    const [items, setItems] = useState<OfflineCustomer[]>([]);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string, error: boolean } | null>(null);

    const load = useCallback(() => {
        if (!user) return;
        listOfflineCustomers(user).then(setItems).catch(() => setItems([]));
    }, [user]);

    // Reload on every visit: entries may have expired meanwhile.
    useFocusEffect(load);

    if (!user) return null;

    const alreadySaved = !!customer && items.some((i) => i.customer.reff_id_pelanggan === customer.reff_id_pelanggan);
    const full = items.length >= OFFLINE_LIMIT_PER_ACCOUNT && !alreadySaved;
    // Only a server answer can be saved; an answer from the phone is already saved.
    const canSave = !!customer && !customer.offline_saved_at;

    async function save() {
        if (!customer || !user) return;
        setSaving(true);
        setMessage(null);
        try {
            await saveOfflineCustomer(user, customer);
            // BA documents and statuses too, so the customer can sign without signal.
            if (token) await prepareBaOffline(customer.reff_id_pelanggan, token).catch(() => undefined);
            setMessage({
                text: alreadySaved ? 'Data diperbarui, berlaku 3 hari lagi.' : 'Tersimpan di HP selama 3 hari.',
                error: false,
            });
            // Clear the search card, ready for the next customer.
            reset({reff_id_pelanggan: ''});
            setCustomer(null);
            load();
        } catch (e) {
            setMessage({text: e instanceof Error ? e.message : 'Gagal menyimpan', error: true});
        } finally {
            setSaving(false);
        }
    }

    function confirmRemove(item: OfflineCustomer) {
        Alert.alert(
            'Hapus data offline?',
            `${item.customer.nama_pelanggan ?? '-'} (${item.customer.reff_id_pelanggan}) dihapus dari HP ini.`,
            [
                {text: 'Batal', style: 'cancel'},
                {
                    text: 'Hapus',
                    style: 'destructive',
                    onPress: async () => {
                        if (!user) return;
                        await removeOfflineCustomer(user, item.customer.reff_id_pelanggan);
                        deleteCachedBaPdfs(item.customer.reff_id_pelanggan);
                        load();
                    },
                },
            ],
        );
    }

    return (
        <ScrollView contentContainerStyle={{gap: 16, padding: 16}} keyboardShouldPersistTaps="handled">
            <CustomerLookupCard
                control={control}
                name="reff_id_pelanggan"
                customer={customer}
                onCustomer={(c) => {
                    setCustomer(c);
                    setMessage(null);
                }}
            />

            {canSave && (
                <Button className="h-11" style={{backgroundColor: Brand.navy}} isDisabled={saving || full}
                        onPress={() => save()}>
                    {saving ? <ButtonSpinner color="#fff"/> : (
                        <>
                            <FontAwesome6 name="download" size={13} color="#fff"/>
                            <ButtonText>{alreadySaved ? 'Perbarui di HP' : 'Simpan ke HP'}</ButtonText>
                        </>
                    )}
                </Button>
            )}
            {canSave && full && (
                <Text size="sm" className="text-center text-red-600">
                    Sudah {OFFLINE_LIMIT_PER_ACCOUNT} data. Hapus salah satu dulu.
                </Text>
            )}
            {message && (
                <Text size="sm" className={`text-center ${message.error ? 'text-red-600' : 'text-green-700'}`}>
                    {message.text}
                </Text>
            )}

            <HStack space="sm" className="items-center rounded-xl border border-slate-200 bg-white px-4 py-3">
                <FontAwesome6 name="file-contract" size={14} color={Brand.navy}/>
                <Text size="sm" className="flex-1 text-slate-700">
                    Template BA: {templates.saved}/{templates.total} tersimpan
                </Text>
                <Text size="xs" className="text-slate-500">untuk pratinjau offline</Text>
            </HStack>

            <Card className="rounded-xl border border-slate-200 bg-white p-4">
                <VStack space="sm">
                    <HStack className="items-center justify-between">
                        <Text bold size="sm" className="text-slate-700">Tersimpan di HP</Text>
                        <Text size="xs" className="text-slate-500">
                            {items.length} / {OFFLINE_LIMIT_PER_ACCOUNT}
                        </Text>
                    </HStack>
                    <Text size="xs" className="text-slate-500">
                        Hanya akun ini yang bisa melihatnya. Tiap data terhapus otomatis 3 hari setelah disimpan.
                    </Text>

                    {items.length === 0 ? (
                        <Text size="sm" className="py-4 text-center text-slate-500">Belum ada data offline.</Text>
                    ) : items.map((item) => (
                        <HStack key={item.customer.reff_id_pelanggan}
                                className="items-center border-t border-slate-100 pt-3" space="md">
                            <VStack className="flex-1" space="xs">
                                {/* Opens the detail page (also offline), e.g. to sign a BA */}
                                <Pressable accessibilityRole="link"
                                           onPress={() => router.push({pathname: '/customers/[reff]', params: {reff: item.customer.reff_id_pelanggan}})}>
                                    <Text bold size="sm" className="text-sky-700">
                                        {item.customer.nama_pelanggan || '-'}
                                    </Text>
                                </Pressable>
                                <CopyButton value={item.customer.reff_id_pelanggan}
                                            label={item.customer.reff_id_pelanggan}/>
                                <Text size="xs" className="text-slate-500">
                                    Disimpan {formatSavedAt(item.saved_at)} · terhapus {timeLeft(item.expires_at)}
                                </Text>
                            </VStack>
                            <Pressable onPress={() => confirmRemove(item)} hitSlop={8}
                                       accessibilityRole="button" accessibilityLabel="Hapus data offline">
                                <FontAwesome6 name="trash-can" size={15} color="#dc2626"/>
                            </Pressable>
                        </HStack>
                    ))}
                </VStack>
            </Card>
        </ScrollView>
    );
}
