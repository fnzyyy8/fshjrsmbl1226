import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {router, Stack} from "expo-router";
import {ScrollView, View} from "react-native";

import {Button, ButtonText} from "@/components/ui/button";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {draftSync, isHeld} from "@/domains/drafts/sync-runner";
import {fixTargetOf, waitingOn} from "@/domains/sync-failed/fix";
import {confirmDialog} from "@/lib/dialog";
import {offlineQueue, useQueueItems} from "@/lib/offline-queue";
import {useAuth} from "@/stores/auth";
import {useScreenPadding} from "@/lib/use-screen-padding";

/**
 * "Gagal Kirim": data saved offline that the server refused (validation, duplicate...).
 * Each one says why; Perbaiki opens its form with the server's messages, then it goes back in line.
 */
export default function SyncFailedScreen() {
    const screenPadding = useScreenPadding();
    const user = useAuth((s) => s.user);
    const all = useQueueItems();
    const failed = all.filter((i) => i.userId === user?.id && i.status === 'failed');

    async function retry(id: string) {
        await offlineQueue.retry(id);
        const token = useAuth.getState().token;
        // A signature goes only after its form was compared with the server.
        if (user && token) await draftSync.run();
        if (user && token) await offlineQueue.flush(() => useAuth.getState().token, user.id, isHeld);
    }

    async function remove(id: string, waiting: number) {
        const ok = await confirmDialog(
            'Hapus data ini?',
            waiting > 0
                ? `Data ini dan ${waiting} foto yang menunggunya dihapus dari HP dan tidak akan dikirim.`
                : 'Data ini dihapus dari HP dan tidak akan dikirim.',
            'Hapus',
        );
        if (ok) await offlineQueue.remove(id);
    }

    return (
        <ScrollView contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: 'Gagal Kirim'}}/>
            {failed.length === 0 ? (
                <VStack space="md" className="mt-10 items-center">
                    <FontAwesome6 name="circle-check" size={32} color="#16a34a"/>
                    <Text className="text-center text-slate-500">Tidak ada data yang gagal dikirim.</Text>
                </VStack>
            ) : (
                <VStack space="md">
                    <Text size="sm" className="text-slate-600">
                        Data di bawah ditolak server. Perbaiki penyebabnya lalu kirim ulang, atau hapus dari HP.
                    </Text>
                    {failed.map((item) => {
                        const target = fixTargetOf(item);
                        const waiting = waitingOn(item, all).length;
                        const messages = Object.values(item.fieldErrors ?? {}).flat();
                        return (
                            <View key={item.id} className="rounded-xl border border-red-200 bg-white p-4">
                                <Text bold className="text-slate-900">{item.label}</Text>
                                <Text size="xs" className="mt-1 text-slate-400">
                                    Disimpan {new Date(item.createdAt).toLocaleString('id-ID')} · {item.attempts}x dicoba
                                </Text>
                                <View className="mt-3 rounded-md bg-red-50 p-3">
                                    {messages.length > 0
                                        ? messages.map((m) => <Text key={m} size="sm" className="text-red-700">• {m}</Text>)
                                        : <Text size="sm" className="text-red-700">{item.lastError ?? 'Ditolak server.'}</Text>}
                                </View>
                                {waiting > 0 && (
                                    <Text size="xs" className="mt-2 text-amber-700">
                                        {waiting} foto menunggu data ini terkirim.
                                    </Text>
                                )}
                                <View className="mt-3 flex-row gap-2">
                                    {target ? (
                                        <Button size="sm" className="flex-1 bg-blue-600"
                                                onPress={() => router.push({pathname: '/sync-failed/[id]', params: {id: item.id}})}>
                                            <ButtonText>Perbaiki</ButtonText>
                                        </Button>
                                    ) : (
                                        <Button size="sm" className="flex-1 bg-blue-600" onPress={() => retry(item.id)}>
                                            <ButtonText>Kirim Ulang</ButtonText>
                                        </Button>
                                    )}
                                    <Button size="sm" variant="outline" className="flex-1 border-red-300"
                                            onPress={() => remove(item.id, waiting)}>
                                        <ButtonText className="text-red-700">Hapus</ButtonText>
                                    </Button>
                                </View>
                            </View>
                        );
                    })}
                </VStack>
            )}
        </ScrollView>
    );
}
