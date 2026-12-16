import {File, Paths} from 'expo-file-system';

import type {OfficerTask, TaskList} from '@/domains/tasks/types';
import {API_BASE_URL, apiRequest} from '@/services/api';

type Answer = { success: boolean, message: string | null, data: TaskList };

/** The signed-in token is attached by the axios client in src/services/api.ts. */
export async function fetchTasks(signal?: AbortSignal) {
    const res = await apiRequest<Answer>('/tasks', {signal});

    return res.data;
}

/** Signs the documents with the signature from My Profile; answers the new list and a message. */
export async function signTasks(ids: number[]) {
    return apiRequest<Answer>('/tasks/sign', {method: 'POST', body: {items: ids}});
}

/**
 * Downloads the BA PDF into the cache and opens it in the phone's PDF viewer
 * (Android: ACTION_VIEW intent, iOS: Quick Look).
 */
export async function openTaskPdf(task: OfficerTask, token: string) {
    const url = `${API_BASE_URL}/api/v1/tasks/${encodeURIComponent(task.reff_id_pelanggan)}/${task.ba_type}/preview`;
    const target = new File(Paths.cache, `${task.ba_type}_${task.reff_id_pelanggan}.pdf`);

    const file = await File.downloadFileAsync(url, target, {
        headers: {Authorization: `Bearer ${token}`, Accept: 'application/pdf'},
        idempotent: true,
    });
    await file.preview({title: `${task.ba_short_label} · ${task.nama_pelanggan}`, mimeType: 'application/pdf'});
}
