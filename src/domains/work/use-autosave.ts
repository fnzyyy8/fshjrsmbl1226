import {useCallback, useEffect, useRef} from 'react';
import type {UseFormReturn} from 'react-hook-form';
import {AppState} from 'react-native';

import {draftStore} from '@/domains/drafts';
import type {DraftRef, FormDraft} from '@/domains/drafts/types';
import type {FormValues} from '@/domains/modules/fields';

/** Typing is saved this long after the last key, for an app that is killed while the cursor is still in. */
const TYPING_MS = 1000;

/**
 * Keeps a form and its draft the same. What the worker types goes to the draft: a second after the
 * last key, at once with flush() (leaving a field, picking a value, changing step), and when the app
 * goes to the background or the form closes. `values` is what the draft holds: a value changed by the
 * sync goes into the form, except where the worker is typing.
 */
export function useAutosave(
    form: UseFormReturn<FormValues>, ref: DraftRef, seed: Partial<FormDraft>, values: FormValues,
): { flush: () => Promise<void> } {
    const typed = useRef<FormValues>({});
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    const applying = useRef(false);
    const latest = useRef({ref, seed});
    useEffect(() => {
        latest.current = {ref, seed};
    });

    const flush = useCallback(async () => {
        clearTimeout(timer.current);
        const patch = typed.current;
        if (Object.keys(patch).length === 0) return;
        typed.current = {};
        await draftStore.getState().patchValues(latest.current.ref, patch, latest.current.seed);
    }, []);

    useEffect(() => form.subscribe({
        formState: {values: true},
        callback: ({name}) => {
            if (!name || applying.current) return;
            typed.current[name] = form.getValues(name) ?? '';
            clearTimeout(timer.current);
            timer.current = setTimeout(flush, TYPING_MS);
        },
    }), [form, flush]);

    useEffect(() => {
        applying.current = true;
        for (const [key, value] of Object.entries(values)) {
            if (!(key in typed.current) && (form.getValues(key) ?? '') !== value) form.setValue(key, value);
        }
        applying.current = false;
    }, [form, values]);

    useEffect(() => {
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active') void flush();
        });
        return () => {
            sub.remove();
            void flush();
        };
    }, [flush]);

    return {flush};
}
