import type {NewQueueItem} from '@/lib/offline-queue';

export type LatLng = { latitude: number, longitude: number };

/** Past this distance from the saved position the form warns: likely the wrong customer or place. */
export const FAR_METERS = 1000;

/** The customer's saved position, or null when there is none (null, empty or 0). */
export function savedPosition(customer?: { latitude?: string | number | null, longitude?: string | number | null }): LatLng | null {
    const latitude = Number(customer?.latitude ?? 0);
    const longitude = Number(customer?.longitude ?? 0);
    return latitude && longitude && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? {latitude, longitude}
        : null;
}

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: LatLng, b: LatLng): number {
    const rad = (deg: number) => deg * Math.PI / 180;
    const dLat = rad(b.latitude - a.latitude);
    const dLng = rad(b.longitude - a.longitude);
    const h = Math.sin(dLat / 2) ** 2
        + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export function formatDistance(meters: number): string {
    return meters >= 1000 ? `${(meters / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(meters)} m`;
}

/** PUT /customers/{reff}/location: the GPS position, also from the offline queue. */
export function customerLocationRequest(reff: string, point: LatLng): NewQueueItem {
    return {
        label: `Lokasi pelanggan ${reff}`,
        method: 'PUT',
        path: `/customers/${encodeURIComponent(reff)}/location`,
        fields: {latitude: point.latitude.toFixed(8), longitude: point.longitude.toFixed(8)},
        files: [],
    };
}
