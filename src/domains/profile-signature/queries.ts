import {useQuery} from '@tanstack/react-query';

import {fetchProfileSignature} from '@/domains/profile-signature/api';
import {useAuth} from '@/stores/auth';

/** Cache keys for the account's signature. Set `profileSignatureKeys.all` after a change. */
export const profileSignatureKeys = {
    all: ['profile-signature'] as const,
};

export function useProfileSignature() {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: profileSignatureKeys.all,
        queryFn: ({signal}) => fetchProfileSignature(signal),
        enabled: !!token,
    });
}
