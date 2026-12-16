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
    /**
     * SK / SR / Gas In (DELETE /{sk|sr|gas-in}/{id}): super admin, once the documentation is
     * cancelled on the web (the server answers 422 with the reason otherwise).
     */
    deleteModule: (user?: User | null) => hasAnyRole(user, ['super_admin']),
    /** Remove a documentation photo, picked or saved (DELETE /{sk|sr|gas-in}/{id}/photos/{slot}). */
    removePhoto: (user?: User | null) => hasAnyRole(user, ['super_admin']),
    manageProject: (user?: User | null) => hasAnyRole(user, ['super_admin']),
    /**
     * Edit an SK / SR / Gas In record: an account with the module, while the record's
     * module_status still allows it (canEdit() of the aergas models).
     * moduleKey is the user module key: 'sk', 'sr' or 'gas_in'.
     */
    editModule: (user: User | null | undefined, moduleKey: string, moduleStatus: string | null | undefined) => {
        if (!(user?.modules ?? []).some((m) => m.key === moduleKey)) return false;
        const status = moduleStatus ?? 'draft';
        if (hasAnyRole(user, ['admin', 'super_admin'])) return status !== 'completed';
        if (hasAnyRole(user, ['tracer'])) return ['draft', 'tracer_review', 'rejected'].includes(status);
        return ['draft', 'rejected'].includes(status);
    },
};
