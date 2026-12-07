import {createCustomerRequest} from '@/domains/customers/api';
import {CustomerForm, emptyCustomerForm} from '@/domains/customers/components/customer-form';

export default function CreateCustomerScreen() {
    return (
        <CustomerForm
            defaultValues={emptyCustomerForm}
            toRequest={createCustomerRequest}
            successMessage="Calon pelanggan berhasil didaftarkan dan menunggu validasi."
        />
    );
}
