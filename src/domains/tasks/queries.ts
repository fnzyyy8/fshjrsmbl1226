import {useQuery} from '@tanstack/react-query';

import {fetchTasks} from '@/domains/tasks/api';
import {useAuth} from '@/stores/auth';

/** Cache keys for "Tugas Anda". Set or invalidate `taskKeys.all` after signing. */
export const taskKeys = {
    all: ['tasks'] as const,
};

/** The user's BA tasks; also read by the sidebar for its red dot. */
export function useTasks() {
    const token = useAuth((s) => s.token);

    return useQuery({
        queryKey: taskKeys.all,
        queryFn: ({signal}) => fetchTasks(signal),
        enabled: !!token,
    });
}
