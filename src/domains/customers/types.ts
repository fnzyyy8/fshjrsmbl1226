import type {ConversionItem} from "@/domains/material/conversion";

/** SK / SR / Gas In record of a customer in the list (null = not made yet). */
export type CustomerModuleRecord = { id: number, module_status: string | null } | null;

export type CustomerListItem = {
    reff_id_pelanggan: string;
    nama_pelanggan: string;
    alamat: string | null;
    padukuhan: string | null;
    kelurahan: string | null;
    status: string;
    progress_status: string | null;
    // Loaded by CalonPelangganController@index (skData / srData / gasInData relations).
    sk_data?: CustomerModuleRecord;
    sr_data?: CustomerModuleRecord;
    gas_in_data?: CustomerModuleRecord;
}

/** GET /customers/{reff}: the fields the app shows and edits. */
export type CustomerDetail = CustomerListItem & {
    project_id: number | null;
    no_telepon: string | null;
    no_ktp: string | null;
    email: string | null;
    provinsi: string | null;
    kota_kabupaten: string | null;
    kecamatan: string | null;
    rt: string | null;
    rw: string | null;
    jenis_pelanggan: string | null;
    keterangan: string | null;
    validation_notes: string | null;
    validated_at: string | null;
    tanggal_registrasi: string | null;
    updated_at?: string | null;
    /** Decimal text from the server; null or 0 = no position yet. */
    latitude?: string | number | null;
    longitude?: string | number | null;
    coordinate_source?: string | null;
};

/** Values of the "Tambah/Edit Calon Pelanggan" form ('' = empty). */
export type CustomerFormValues = {
    project_id: string;
    reff_id_pelanggan: string;
    nama_pelanggan: string;
    alamat: string;
    no_telepon: string;
    no_ktp: string;
    email: string;
    provinsi: string;
    kota_kabupaten: string;
    kecamatan: string;
    kelurahan: string;
    padukuhan: string;
    rt: string;
    rw: string;
    jenis_pelanggan: string;
    keterangan: string;
};

/** Coverage areas of a project: provinsi → kota → kecamatan → kelurahan → padukuhan[]. */
export type RegionTree = Record<string, Record<string, Record<string, Record<string, string[]>>>>;

/** GET /projects/{id}/regions */
export type ProjectRegions = {
    project_id: number;
    has_padukuhan_detail: boolean;
    tree: RegionTree;
};

export const JENIS_PELANGGAN = [
    {value: 'pengembangan', label: 'Pengembangan'},
    {value: 'penetrasi', label: 'Penetrasi'},
    {value: 'on_the_spot_pengembangan', label: 'On The Spot Pengembangan'},
    {value: 'on_the_spot_penetrasi', label: 'On The Spot Penetrasi'},
];

export const STATUS_LABEL: Record<string, string> = {
    pending: 'Menunggu validasi',
    lanjut: 'Tervalidasi',
    in_progress: 'Dalam proses',
    batal: 'Ditolak / batal',
};

export type CustomerModuleStatus = { sk: string | null, sr: string | null, gas_in: string | null };

export type CustomerLookup = {
    reff_id_pelanggan: string;
    nama_pelanggan: string | null;
    status: string | null;
    no_telepon: string | null;
    alamat: string | null;
    rt?: string | null;
    rw?: string | null;
    // Project name, printed on the photo stamps; missing in data saved offline before.
    nama_proyek?: string | null;
    provinsi: string | null;
    kelurahan: string | null;
    kecamatan: string | null;
    padukuhan: string | null;
    progress_status: string | null;
    project_id: number | null;
    /** Status of the SK / SR / Gas In data already made for this customer; null = none yet. */
    modules?: CustomerModuleStatus;
    // SK conversion appliances of the customer's project; missing in data saved offline before.
    conversion_items?: ConversionItem[];
    /** Set only when the answer came from the phone (Data Offline), not from the server. */
    offline_saved_at?: string;
};