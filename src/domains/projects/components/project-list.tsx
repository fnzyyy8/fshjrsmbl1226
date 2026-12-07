import {Project} from "@/domains/projects/types";
import {useState} from "react";
import {FlashList} from "@shopify/flash-list";
import {useQueryClient} from "@tanstack/react-query";
import {projectKeys, useProjects} from "@/domains/projects/queries";
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from "react-native";
import {ProjectCard} from "@/domains/projects/components/project-card";
import {ActionSheet} from "@/components/action-sheet";
import {router} from "expo-router";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Brand} from "@/constants/brand";
import {deleteProjectRequest} from "@/domains/projects/api";
import {confirmDialog, notify} from "@/lib/dialog";
import {sendOrQueue} from "@/lib/offline-queue";
import {useAuth} from "@/stores/auth";
import {useRealtimeRefresh} from "@/lib/use-realtime-refresh";

export function ProjectList() {
    const {data: items, error, isPending, isRefetching, refetch} = useProjects()
    const [selected, setSelected] = useState<Project | null>(null)
    const {token, user} = useAuth()
    const queryClient = useQueryClient()

    // Someone added/edited/deleted a project (web or another phone): reload the list.
    useRealtimeRefresh('projects', 'projects.changed', () =>
        queryClient.invalidateQueries({queryKey: projectKeys.all}))

    async function deleteProject(project: Project) {
        const ok = await confirmDialog(
            'Hapus proyek?',
            `${project.kode_proyek ?? ''} – ${project.nama_proyek}
Data proyek ini akan dihapus.`,
            'Hapus',
        )
        if (!ok || !token || !user) return

        try {
            const result = await sendOrQueue(token, user.id, deleteProjectRequest(project))
            if (result.queued) {
                await notify('Tersimpan di HP', 'Tidak ada sinyal. Proyek akan dihapus otomatis saat online.')
            } else {
                await queryClient.invalidateQueries({queryKey: projectKeys.all})
            }
        } catch (e) {
            await notify('Gagal menghapus', e instanceof Error ? e.message : 'Terjadi kesalahan.')
        }
    }

    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        )
    }

    return (
        <View className="flex-1">
            <FlashList data={items ?? []}
                       keyExtractor={(item) => String(item.id)}
                       renderItem={({item}) => <ProjectCard project={item} onPress={() => setSelected(item)}/>}
                       contentContainerStyle={{padding: 16, paddingBottom: 96}}
                       refreshing={isRefetching}
                       onRefresh={refetch}
                       ListEmptyComponent={
                           <Text className="mt-10 text-center text-slate-500">
                               {error?.message ?? 'Belum ada data proyek'}
                           </Text>
                       }
            />

            <Pressable style={styles.fab} onPress={() => router.push('/projects/create')}>
                <FontAwesome6 name="plus" size={20} color={Brand.white}/>
            </Pressable>

            <ActionSheet
                visible={!!selected}
                title={selected?.nama_proyek ?? ''}
                onClose={() => setSelected(null)}
                actions={selected ? [
                    {
                        label: 'Edit Data', tone: 'blue',
                        onPress: () => router.push({pathname: '/projects/edit/[id]', params: {id: String(selected.id)}}),
                    },
                    {label: 'Hapus Proyek', tone: 'red', onPress: () => deleteProject(selected)},
                ] : []}
            />
        </View>
    )
}

const styles = StyleSheet.create({
    fab: {
        position: 'absolute',
        right: 24,
        bottom: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: Brand.navy,
        elevation: 6,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 6,
        shadowOffset: {width: 0, height: 3},
    },
});