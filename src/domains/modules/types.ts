import type {ConversionItem} from "@/domains/material/conversion";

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

/** GET /{sk|sr|gas-in}/{id}/detail: one record for the edit pages. */
export type ModuleDetail = {
    id: number;
    reff_id_pelanggan: string;
    nama_pelanggan: string | null;
    /** "YYYY-MM-DD" (tanggal_instalasi / tanggal_pemasangan / tanggal_gas_in). */
    tanggal: string | null;
    notes: string | null;
    status: string | null;
    module_status: string | null;
    /** Material counts plus the SR text fields (jenis_tapping, no_seri_mgrt, merk_brand_mgrt, nama_operator). */
    materials: Record<string, string | number | null>;
    /** SK / SR: aplikasi | gambar | scan; null when none was chosen (and Gas In). */
    isometric_source?: string | null;
    /** A signed BA locks the header and materials (the server refuses the update); the message, else null. */
    data_lock?: string | null;
    // SK / SR: when the pneumatic "start" photo was taken ("Y-m-d H:i:s"), null when unknown.
    pneumatic_start_at?: string | null;
    // SK only: conversion appliances of the customer's project with the saved counts.
    conversion_items?: ConversionItem[];
    /** Uploaded photos by slot key. */
    photos: Record<string, { url: string | null, status: string | null, rejection_reason: string | null }>;
};
