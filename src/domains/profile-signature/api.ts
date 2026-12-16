import {apiRequest} from '@/services/api';

/** The account's own signature (My Profile), used to sign "Tugas Anda" documents. */
export type ProfileSignature = {
    has_signature: boolean;
    /** "data:image/png;base64,...", null when none is saved. */
    image: string | null;
    /** "d/m/Y H:i", null when none is saved. */
    updated_at: string | null;
};

type Answer = { success: boolean, message: string | null, data: ProfileSignature };

/** The signed-in token is attached by the axios client in src/services/api.ts. */
export async function fetchProfileSignature(signal?: AbortSignal) {
    const res = await apiRequest<Answer>('/profile/signature', {signal});

    return res.data;
}

/** Saves the signature drawn on the pad ("data:image/svg+xml;base64,..."): the server makes the PNG. */
export function saveDrawnSignature(signature: string) {
    return apiRequest<Answer>('/profile/signature', {method: 'POST', body: {signature}});
}

/**
 * Saves a photo / scan of a signature on paper. removeWhiteBg: the server makes the white paper
 * transparent, so the signature sits cleanly on the BA.
 */
export function uploadSignature(file: { uri: string, name: string, type: string }, removeWhiteBg: boolean) {
    const form = new FormData();
    // React Native's FormData takes a { uri, name, type } object for files.
    form.append('signature_file', file as unknown as Blob);
    form.append('remove_white_bg', removeWhiteBg ? '1' : '0');

    return apiRequest<Answer>('/profile/signature', {method: 'POST', body: form});
}

export function deleteProfileSignature() {
    return apiRequest<Answer>('/profile/signature', {method: 'DELETE'});
}
