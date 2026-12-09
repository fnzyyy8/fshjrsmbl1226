import {ApiError} from "@/services/api";
import type {CustomerLookup} from "@/domains/customers/types";

/** true = answer from the data below instead of the server. Set to false once the API is ready. */
export const USE_DUMMY = false;

const DUMMY_CUSTOMER: CustomerLookup = {
    reff_id_pelanggan: '00001234',
    nama_pelanggan: 'Farhan Septiansyah',
    status: 'validated',
    no_telepon: '081121636288',
    alamat: 'Jl. Garu 2 A No.23 Lk. II',
    provinsi: 'DKI Jakarta',
    kelurahan: 'Pademangan Barat',
    kecamatan: 'Pademangan',
    padukuhan: null,
    progress_status: 'sk',
    project_id: 1,
};

/** Same result as GET /customers/validate-reff/{reff}, after a short wait that stands in for the network. */
export async function lookupCustomerDummy(reff: string): Promise<CustomerLookup> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    if (reff !== DUMMY_CUSTOMER.reff_id_pelanggan) {
        throw new ApiError('Pelanggan tidak ditemukan', 404);
    }
    return DUMMY_CUSTOMER;
}
