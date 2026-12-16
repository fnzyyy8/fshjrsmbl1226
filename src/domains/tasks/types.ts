/** One BA document the user signs as "Dibuat oleh" / "Pelaksana Tugas" (GET /tasks). */
export type OfficerTask = {
    /** Id of the customer signature; sent to POST /tasks/sign. */
    id: number;
    reff_id_pelanggan: string;
    nama_pelanggan: string;
    alamat: string;
    kelurahan: string;
    /** ba_sk, ba_sr or ba_mgrt. */
    ba_type: string;
    ba_label: string;
    ba_short_label: string;
    /** "Pelaksana Tugas" or "Dibuat oleh". */
    function_label: string;
    customer_signed_at_formatted: string | null;
    officer_signed: boolean;
    officer_signer_name: string | null;
    officer_signed_at_formatted: string | null;
};

export type TaskList = {
    /** False until the user saves a signature in My Profile (web); signing needs it. */
    has_signature: boolean;
    pending_count: number;
    tasks: OfficerTask[];
};
