import type {FieldValues, Path, UseFormSetError} from 'react-hook-form';

import {ApiError} from '@/services/api';

/**
 * Show Laravel validation errors (422) under the matching react-hook-form fields.
 * Returns the message for errors that belong to no field (offline, 403, 500, ...), or null.
 *
 *   onError: (e) => setFormError(applyApiErrors(e, form.setError))
 */
export function applyApiErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>): string | null {
    if (!(error instanceof ApiError)) return 'Terjadi kesalahan. Silakan coba lagi.';

    const fields = Object.keys(error.errors);
    if (error.status !== 422 || fields.length === 0) return error.message;

    fields.forEach((field, index) => {
        setError(field as Path<T>, {type: 'server', message: error.fieldError(field)}, {shouldFocus: index === 0});
    });
    return null;
}
