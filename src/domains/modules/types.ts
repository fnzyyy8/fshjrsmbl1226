/** Module key of the sidebar route (/page/sk, /page/sr, /page/gas_in). */
export type ModuleListKey = 'sk' | 'sr' | 'gas_in';

/** App list filter, mapped to module_status values on the server (ModuleController::STATUS_FILTERS). */
export type ModuleStatusFilter = '' | 'draft' | 'review' | 'rejected' | 'completed';

/** One row of GET /{sk|sr|gas-in}/list. */
export type ModuleListItem = {
    id: number;
    reff_id_pelanggan: string;
    nama_pelanggan: string | null;
    alamat: string | null;
    kelurahan: string | null;
    /** tanggal_instalasi (SK), tanggal_pemasangan (SR) or tanggal_gas_in (Gas In), "YYYY-MM-DD". */
    tanggal: string | null;
    status: string | null;
    module_status: string | null;
    photos_uploaded: number;
    photos_total: number;
    created_by: string | null;
    updated_at: string | null;
};

/** Per module: page title, API slug and the Reverb channel that says "the list changed". */
export const MODULE_LISTS: Record<ModuleListKey, { title: string, slug: string, channel: string, dateLabel: string }> = {
    sk: {title: 'SK Form', slug: 'sk', channel: 'sk-data', dateLabel: 'Instalasi'},
    sr: {title: 'SR Form', slug: 'sr', channel: 'sr-data', dateLabel: 'Pemasangan'},
    gas_in: {title: 'Gas In Form', slug: 'gas-in', channel: 'gas-in-data', dateLabel: 'Gas In'},
};
