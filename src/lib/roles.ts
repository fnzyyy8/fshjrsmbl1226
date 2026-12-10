import type {User} from '@/services/api';

/**
 * Who may do what. Mirrors the role middleware in aergas/routes/api.php;
 * the server checks again, so these only hide buttons the user cannot use.
 */
export function hasAnyRole(user: User | null | undefined, roles: string[]): boolean {
    return !!user?.active_roles.some((role) => roles.includes(role));
}

export const can = {
    createCustomer: (user?: User | null) => hasAnyRole(user, ['admin', 'tracer', 'super_admin', 'customer_inputer']),
    /** Edit data + validate/reject. */
    manageCustomer: (user?: User | null) => hasAnyRole(user, ['admin', 'tracer', 'super_admin']),
    /** Also deletes the customer's SK/SR/Gas In data. */
    deleteCustomer: (user?: User | null) => hasAnyRole(user, ['admin', 'super_admin']),
    /** SK / SR / Gas In with its photos (DELETE /{sk|sr|gas-in}/{id}). */
    deleteModule: (user?: User | null) => hasAnyRole(user, ['admin', 'super_admin']),
    manageProject: (user?: User | null) => hasAnyRole(user, ['super_admin']),
};
