export type AppVersionInfo = {
    latest_version: string | null;
    min_version: string | null;
    download_url: string | null;
    notes: string | null;
}

export type UpdateStatus = 'none' | 'optional' | 'required';

export function isOlderVersion(current: string, target: string | null): boolean {
    if (!target) return false;

    const a = current.split('.').map(Number)
    const b = target.split('.').map(Number)

    for (let i = 0; i < 3; i++) {
        if (a[i] !== b[i]) return a[i] < b[i]
    }

    return false
}

export function updateStatus(current: string, info: AppVersionInfo): UpdateStatus {
    if (!info.download_url || !isOlderVersion(current, info.latest_version)) return "none";

    return isOlderVersion(current, info.min_version) ? 'required' : 'optional'
}
