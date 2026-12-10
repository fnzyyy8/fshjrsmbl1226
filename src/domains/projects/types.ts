export type Project = {
    id: number,
    nama_proyek: string,
    nomor_spk: string | null,
    kode_proyek: string | null,
    /** Printed on the customers' BA PDFs; null = their kota/kabupaten. */
    area?: string | null,
    tanggal_mulai: string | null,
    tanggal_selesai: string | null,
};

export type ProjectRegion = {
    provinsi: string;
    kota_kabupaten: string;
    kecamatan: string;
    kelurahan: string;
    /** Only used by projects with "detail padukuhan"; '' otherwise. */
    padukuhan?: string;
};

/** GET /projects/{id}: the project with its coverage areas, for the edit form. */
export type ProjectDetail = Project & {
    has_padukuhan_detail: boolean;
    regions: ProjectRegion[];
    updated_at?: string | null;
};

/** Values of the "Tambah/Edit Proyek" form. Dates are 'YYYY-MM-DD', or '' when empty. */
export type ProjectFormValues = {
    nama_proyek: string;
    kode_proyek: string;
    area: string;
    nomor_spk: string;
    tanggal_mulai: string;
    tanggal_selesai: string;
    /** At least one coverage area (required by the server). */
    regions: ProjectRegion[];
};
