import {useLocalSearchParams} from 'expo-router';
import {ActivityIndicator, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import {updateProjectRequest} from '@/domains/projects/api';
import {emptyRegion, ProjectForm} from '@/domains/projects/components/project-form';
import {useProject} from '@/domains/projects/queries';
import type {ProjectDetail, ProjectFormValues} from '@/domains/projects/types';

/** Server data → form values (null becomes '', so every field is a controlled text input). */
function toFormValues(project: ProjectDetail): ProjectFormValues {
    return {
        nama_proyek: project.nama_proyek,
        kode_proyek: project.kode_proyek ?? '',
        area: project.area ?? '',
        nomor_spk: project.nomor_spk ?? '',
        tanggal_mulai: project.tanggal_mulai ?? '',
        tanggal_selesai: project.tanggal_selesai ?? '',
        regions: project.regions.length > 0
            ? project.regions.map((r) => ({...r, padukuhan: r.padukuhan ?? ''}))
            : [emptyRegion],
    };
}

/** Route: /projects/edit/123 (opened from "Edit Data" in the project list). */
export default function EditProjectScreen() {
    const {id} = useLocalSearchParams<{ id: string }>();
    const projectId = Number(id);
    const {data: project, error, isPending} = useProject(projectId);

    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        );
    }

    if (!project) {
        // Editing needs the current data from the server (e.g. no signal right now).
        return (
            <Text className="m-6 text-center text-slate-600">
                {error?.message ?? 'Proyek tidak ditemukan.'}
            </Text>
        );
    }

    return (
        <ProjectForm
            // Fresh form when another project is opened.
            key={project.id}
            defaultValues={toFormValues(project)}
            toRequest={(values) => updateProjectRequest(project.id, values, project.updated_at)}
            successMessage="Proyek berhasil diperbarui."
            showPadukuhan={project.has_padukuhan_detail}
        />
    );
}
