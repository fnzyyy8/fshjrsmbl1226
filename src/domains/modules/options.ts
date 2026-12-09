import {File, Paths} from 'expo-file-system';
import {useEffect, useState} from 'react';
import {Platform} from 'react-native';

import {type ExtraField, INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {apiRequest} from '@/services/api';

/**
 * Choice lists of module fields (e.g. SR jenis_tapping), taken from the server so a new value
 * added there shows in the app without an app update.
 *
 * Source: GET /modules/{module}/form, material_fields[].options (built from the "in:" rule).
 * Kept in a file on the phone, apart from the login session: still there after logout and
 * without signal. Refreshed whenever the app is online (home screen, create page).
 */

/** field key => choices, per module. */
type OptionsCache = Partial<Record<InputModule, Record<string, string[]>>>;

type FormResponse = {
    success: boolean;
    data: { material_fields: { field: string, options: string[] | null }[] };
};

const isWeb = Platform.OS === 'web';
const WEB_KEY = 'jars.module-options';

function cacheFile(): File {
    return new File(Paths.document, 'module-options.json');
}

async function readCache(): Promise<OptionsCache> {
    try {
        if (isWeb) return JSON.parse(globalThis.localStorage?.getItem(WEB_KEY) ?? '{}');
        const file = cacheFile();
        return file.exists ? JSON.parse(await file.text()) : {};
    } catch {
        return {};
    }
}

async function writeCache(cache: OptionsCache): Promise<void> {
    const json = JSON.stringify(cache);
    if (isWeb) {
        globalThis.localStorage?.setItem(WEB_KEY, json);
        return;
    }
    const file = cacheFile();
    if (!file.exists) file.create();
    file.write(json);
}

/** Whether the module's first step has a picker whose choices come from the server. */
export function hasServerPickers(module: InputModule): boolean {
    return INPUT_MODULES[module].extraFields.some((f: ExtraField) => f.picker);
}

/** Fetches the choices from the server and keeps them on the phone. Throws when offline. */
export async function refreshFieldOptions(module: InputModule): Promise<Record<string, string[]>> {
    const res = await apiRequest<FormResponse>(`/modules/${module}/form`);
    const options: Record<string, string[]> = {};
    for (const field of res.data.material_fields) {
        if (field.options?.length) options[field.field] = field.options;
    }
    await writeCache({...(await readCache()), [module]: options});
    return options;
}

/**
 * Choices of the module's picker fields: the saved ones at once, then the server's when online.
 * `loaded` stays false until either answered, so the page can tell "none saved yet" apart.
 */
export function useFieldOptions(module: InputModule | undefined) {
    const [options, setOptions] = useState<Record<string, string[]>>({});
    const [loaded, setLoaded] = useState(false);

    const needed = !!module && hasServerPickers(module);

    useEffect(() => {
        if (!module || !needed) return;
        let active = true;
        readCache().then((cache) => {
            if (!active) return;
            setOptions(cache[module] ?? {});
            setLoaded(true);
        });
        // No signal: keep the saved choices.
        refreshFieldOptions(module)
            .then((fresh) => active && setOptions(fresh))
            .catch(() => undefined);
        return () => {
            active = false;
        };
    }, [module, needed]);

    // A module without pickers has nothing to wait for.
    return {options, loaded: !needed || loaded};
}
