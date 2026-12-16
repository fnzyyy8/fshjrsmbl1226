/** Signature status of one BA of a customer (GET /signatures/{reff}), same data as the web card. */
export type BaStatus = {
    /** ba_sk, ba_sr, ba_mgrt, ba_gas_in, iso_sk, iso_sr. */
    ba_type: string;
    label: string;
    short_label: string;
    /** Module the BA belongs to: 'sk', 'sr' or 'gas_in'. */
    module: string;
    /** The customer has signed. */
    signed: boolean;
    /** False while the BA is not ready (e.g. SK materials missing); see blocked_reason. */
    can_preview_and_sign: boolean;
    blocked_reason: string | null;
    signer_name: string | null;
    signed_at_formatted: string | null;
    signed_by: string | null;
    /** The officer also signs this BA ("Pelaksana Tugas" / "Dibuat oleh"), after the customer. */
    is_officer_signable: boolean;
    officer_function_label: string;
    officer_signed: boolean;
    officer_signer_name: string | null;
    officer_signed_at_formatted: string | null;
};

export type BaStatusList = {
    customer: { reff_id_pelanggan: string, nama_pelanggan: string };
    /** Only the BA types this account may sign, keyed by ba_type. */
    signatures: Record<string, BaStatus>;
};
