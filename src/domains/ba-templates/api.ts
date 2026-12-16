import {File} from 'expo-file-system';

import {startsWithPdfHeader} from '@/domains/ba-signatures/api';
import type {BaField, BaTemplateMeta} from '@/domains/ba-templates/types';
import {API_BASE_URL, apiRequest} from '@/services/api';

/** GET /ba-templates: the templates of the account's projects. */
export async function fetchBaTemplates(): Promise<BaTemplateMeta[]> {
    const res = await apiRequest<{ success: boolean, data: BaTemplateMeta[] }>('/ba-templates');
    return res.data;
}

/** GET /ba-templates/{id}/fields. */
export async function fetchBaTemplateFields(id: number): Promise<BaField[]> {
    const res = await apiRequest<{ success: boolean, data: BaField[] }>(`/ba-templates/${id}/fields`);
    return res.data;
}

/** GET /ba-templates/{id}/base into `target`; throws when the answer is not a PDF. */
export async function downloadBaTemplateBase(id: number, target: File, token: string): Promise<void> {
    const file = await File.downloadFileAsync(`${API_BASE_URL}/api/v1/ba-templates/${id}/base`, target, {
        headers: {Authorization: `Bearer ${token}`, Accept: 'application/pdf'},
        idempotent: true,
    });
    if (!startsWithPdfHeader(file)) {
        file.delete();
        throw new Error('PDF dasar template tidak valid.');
    }
}
