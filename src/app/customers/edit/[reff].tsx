import {useLocalSearchParams} from 'expo-router';
import {ActivityIndicator, View} from 'react-native';

import {Text} from '@/components/ui/text';
import {Brand} from '@/constants/brand';
import {updateCustomerRequest} from '@/domains/customers/api';
import {CustomerForm, emptyCustomerForm} from '@/domains/customers/components/customer-form';
import {useCustomer} from '@/domains/customers/queries';
import type {CustomerDetail, CustomerFormValues} from '@/domains/customers/types';

/** Server data → form values (null becomes '', so every field is a controlled text input). */
function toFormValues(c: CustomerDetail): CustomerFormValues {
    const text = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v));
    return {
        project_id: text(c.project_id),
        reff_id_pelanggan: c.reff_id_pelanggan,
        nama_pelanggan: text(c.nama_pelanggan),
        alamat: text(c.alamat),
        no_telepon: text(c.no_telepon),
        no_ktp: text(c.no_ktp),
        email: text(c.email),
        provinsi: text(c.provinsi),
        kota_kabupaten: text(c.kota_kabupaten),
        kecamatan: text(c.kecamatan),
        kelurahan: text(c.kelurahan),
        padukuhan: text(c.padukuhan),
        rt: text(c.rt),
        rw: text(c.rw),
        jenis_pelanggan: c.jenis_pelanggan ?? emptyCustomerForm.jenis_pelanggan,
        keterangan: text(c.keterangan),
    };
}

/** Route: /customers/edit/00123456 (admin, tracer, super admin). */
export default function EditCustomerScreen() {
    const {reff} = useLocalSearchParams<{ reff: string }>();
    const {data: customer, error, isPending} = useCustomer(reff ?? '');

    if (isPending && !error) {
        return (
            <View className="flex-1 items-center justify-center">
                <ActivityIndicator color={Brand.navy}/>
            </View>
        );
    }

    if (!customer) {
        return <Text className="m-6 text-center text-slate-600">{error?.message ?? 'Pelanggan tidak ditemukan.'}</Text>;
    }

    return (
        <CustomerForm
            key={customer.reff_id_pelanggan}
            defaultValues={toFormValues(customer)}
            toRequest={(values) => updateCustomerRequest(customer.reff_id_pelanggan, values, customer.updated_at)}
            successMessage="Data pelanggan berhasil diperbarui."
            lockReffId
        />
    );
}
