import {useQuery} from '@tanstack/react-query';

import {fetchProject, fetchProjects} from '@/domains/projects/api';
import {useAuth} from '@/stores/auth';

/** Cache keys for projects. Invalidate `projectKeys.all` after creating/editing/deleting one. */
export const projectKeys = {
    all: ['projects'] as const,
    list: () => [...projectKeys.all, 'list'] as const,
    detail: (id: number) => [...projectKeys.all, 'detail', id] as const,
};

export function useProjects() {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: projectKeys.list(),
        queryFn: ({signal}) => fetchProjects(signal),
        enabled: !!token,
    });
}

/** One project with its coverage areas (edit form). */
export function useProject(id: number) {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: projectKeys.detail(id),
        queryFn: ({signal}) => fetchProject(id, signal),
        enabled: !!token && id > 0,
        // Always load fresh data before editing.
        staleTime: 0,
    });
}
