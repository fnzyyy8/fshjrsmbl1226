import type {NewQueueItem} from "@/lib/offline-queue";
import {apiRequest} from "@/services/api";
import type {Project, ProjectDetail, ProjectFormValues} from "@/domains/projects/types";

/** The signed-in token is attached by the axios client in src/services/api.ts. */
export async function fetchProjects(signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean, data: Project[] }>('/projects', {signal});

    return res.data;
}

export async function fetchProject(id: number, signal?: AbortSignal) {
    const res = await apiRequest<{ success: boolean, data: ProjectDetail }>(`/projects/${id}`, {signal});

    return res.data;
}

/**
 * Form values → request fields. Regions go as `regions[0][provinsi]` fields,
 * which the offline queue sends as form data so Laravel reads them as an array.
 */
function toFields(values: ProjectFormValues): Record<string, string> {
    const fields: Record<string, string> = {
        nama_proyek: values.nama_proyek.trim(),
        kode_proyek: values.kode_proyek.trim(),
        // Always sent ('' = cleared): the server keeps the area only when the field is missing.
        area: values.area.trim(),
    };
    if (values.nomor_spk.trim()) fields.nomor_spk = values.nomor_spk.trim();
    if (values.tanggal_mulai) fields.tanggal_mulai = values.tanggal_mulai;
    if (values.tanggal_selesai) fields.tanggal_selesai = values.tanggal_selesai;

    values.regions.forEach((region, i) => {
        fields[`regions[${i}][provinsi]`] = region.provinsi.trim();
        fields[`regions[${i}][kota_kabupaten]`] = region.kota_kabupaten.trim();
        fields[`regions[${i}][kecamatan]`] = region.kecamatan.trim();
        fields[`regions[${i}][kelurahan]`] = region.kelurahan.trim();
        if (region.padukuhan?.trim()) fields[`regions[${i}][padukuhan]`] = region.padukuhan.trim();
    });

    return fields;
}

const labelOf = (values: ProjectFormValues) =>
    `${values.kode_proyek.trim().toUpperCase()} – ${values.nama_proyek.trim()}`;

/*
 * The functions below build offline-queue items: send them with sendOrQueue() (src/lib/offline-queue.ts),
 * so they wait on the phone while there is no signal.
 */

/** POST /projects */
export function createProjectRequest(values: ProjectFormValues): NewQueueItem {
    return {label: `Proyek baru ${labelOf(values)}`, method: 'POST', path: '/projects', fields: toFields(values), files: []};
}

/** PUT /projects/{id}. SPK documents and other web-only settings are left as they are. */
export function updateProjectRequest(
    id: number,
    values: ProjectFormValues,
    expectedUpdatedAt?: string | null,
): NewQueueItem {
    const fields = {
        ...toFields(values),
        ...(expectedUpdatedAt ? {expected_updated_at: expectedUpdatedAt} : {}),
    };
    return {label: `Edit proyek ${labelOf(values)}`, method: 'PUT', path: `/projects/${id}`, fields, files: []};
}

/** DELETE /projects/{id} */
export function deleteProjectRequest(project: Project): NewQueueItem {
    return {
        label: `Hapus proyek ${project.kode_proyek ?? ''} – ${project.nama_proyek}`,
        method: 'DELETE',
        path: `/projects/${project.id}`,
        fields: {},
        files: [],
    };
}
