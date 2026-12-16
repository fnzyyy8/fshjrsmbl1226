/** A BA template in use by one of the account's projects (GET /ba-templates). */
export type BaTemplateMeta = {
    id: number;
    project_id: number;
    ba_type: string;
    /** 'sk', 'sr' or 'gas_in'. */
    module: string | null;
    /** Hash of the Word file. */
    sha256: string;
    /** Changes when the template is replaced or its base PDF / positions are built again. */
    version: string;
    /** False while the server has no base PDF / positions (the preview is then not possible). */
    has_fields: boolean;
};

/**
 * Where a placeholder sits in the base PDF (GET /ba-templates/{id}/fields), in PDF points
 * from the bottom-left corner; y is the text baseline.
 */
export type BaField = {
    /** As in the Word template, e.g. "sk_data.tanggal_instalasi|hari". */
    placeholder: string;
    /** 0-based. */
    page: number;
    x: number;
    y: number;
    font_size: number;
    /** Room up to the next text on the line, or the right margin. */
    width: number;
};
