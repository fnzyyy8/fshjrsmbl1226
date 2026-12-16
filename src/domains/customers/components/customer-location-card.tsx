import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {useQueryClient} from '@tanstack/react-query';
import {useEffect, useState} from 'react';

import {Button, ButtonText} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Heading} from '@/components/ui/heading';
import {HStack} from '@/components/ui/hstack';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {
    customerLocationRequest,
    distanceMeters,
    FAR_METERS,
    formatDistance,
    type LatLng,
    savedPosition,
} from '@/domains/customers/location';
import {customerKeys, useCustomer} from '@/domains/customers/queries';
import type {CustomerDetail} from '@/domains/customers/types';
import {confirmDialog, notify} from '@/lib/dialog';
import {sendOrQueue} from '@/lib/offline-queue';
import {getCurrentPosition} from '@/lib/permissions';
import {useAuth} from '@/stores/auth';

function coords(p: LatLng): string {
    return `${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)}`;
}

/**
 * SK / SR / Gas In form: the customer's saved position, a warning when the officer stands more than
 * 1 km from it (read once when the card opens), and "Ambil Lokasi Terkini" to save the GPS position
 * as the customer's (queued without signal).
 */
export function CustomerLocationCard({reff}: { reff: string }) {
    const queryClient = useQueryClient();
    const {data: customer} = useCustomer(reff);
    const saved = savedPosition(customer);
    const [here, setHere] = useState<LatLng | null>(null);
    const [busy, setBusy] = useState(false);

    // Where the officer stands now, for the distance warning.
    useEffect(() => {
        let alive = true;
        getCurrentPosition().then((p) => {
            if (alive && p) setHere({latitude: p.latitude, longitude: p.longitude});
        });
        return () => {
            alive = false;
        };
    }, [reff]);

    const distance = saved && here ? distanceMeters(saved, here) : null;
    const far = distance !== null && distance > FAR_METERS;

    async function takeLocation() {
        const {token, user} = useAuth.getState();
        if (!token || !user) return;
        setBusy(true);
        try {
            const p = await getCurrentPosition();
            if (!p) return;
            const point = {latitude: p.latitude, longitude: p.longitude};
            setHere(point);

            const moved = saved ? distanceMeters(saved, point) : 0;
            if (saved && moved > FAR_METERS) {
                const ok = await confirmDialog('Lokasi terpaut jauh',
                    `Posisi Anda terpaut ${formatDistance(moved)} dari lokasi pelanggan yang tersimpan. `
                    + 'Pastikan Anda di rumah pelanggan yang benar. Tetap perbarui lokasi?', 'Perbarui');
                if (!ok) return;
            }

            const res = await sendOrQueue(token, user.id, customerLocationRequest(reff, point));
            // Shown at once (also offline); the server's answer replaces it on the next fetch.
            queryClient.setQueryData<CustomerDetail>(customerKeys.detail(reff), (old) => old && {
                ...old, latitude: point.latitude, longitude: point.longitude, coordinate_source: 'gps',
            });
            if (!res.queued) await queryClient.invalidateQueries({queryKey: customerKeys.all});
            await notify(res.queued ? 'Tersimpan di HP' : 'Berhasil', res.queued
                ? 'Tidak ada sinyal. Lokasi dikirim otomatis saat online.'
                : 'Lokasi pelanggan diperbarui.');
        } catch (e) {
            await notify('Gagal', e instanceof Error ? e.message : 'Terjadi kesalahan.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <Card className="rounded-xl border border-slate-200 bg-white p-4">
            <VStack space="sm">
                <Heading size="sm" className="text-slate-900">Lokasi Pelanggan</Heading>
                <HStack space="sm" className="items-center">
                    <FontAwesome6 name="location-dot" size={14} color={saved ? '#0f766e' : '#94a3b8'}/>
                    <Text size="sm" className="flex-1 text-slate-700">
                        {saved ? coords(saved) : 'Belum ada lokasi'}
                    </Text>
                </HStack>
                {distance !== null && !far && (
                    <Text size="xs" className="text-slate-500">Posisi Anda {formatDistance(distance)} dari lokasi ini.</Text>
                )}
                {far && (
                    <HStack space="sm" className="items-start rounded-lg bg-red-50 p-3">
                        <FontAwesome6 name="triangle-exclamation" size={14} color="#b91c1c"/>
                        <Text size="sm" className="flex-1 text-red-700">
                            Posisi Anda terpaut {formatDistance(distance)} dari lokasi pelanggan. Pastikan pelanggan dan
                            lokasinya benar.
                        </Text>
                    </HStack>
                )}
                <Button variant="outline" className="h-10 rounded-lg" isDisabled={busy || !reff} onPress={takeLocation}>
                    <FontAwesome6 name="crosshairs" size={13} color="#0f766e"/>
                    <ButtonText className="text-teal-700">{busy ? 'Mengambil lokasi...' : 'Ambil Lokasi Terkini'}</ButtonText>
                </Button>
            </VStack>
        </Card>
    );
}
