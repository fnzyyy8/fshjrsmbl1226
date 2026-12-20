import {AppVersionInfo, updateStatus} from "@/lib/version/app-version";
import {apiRequest} from "@/services/api";
import {useQuery} from "@tanstack/react-query";
import {Platform} from "react-native";
import Constants from "expo-constants";

async function fetchAppVersion(): Promise<AppVersionInfo> {
    const res = await apiRequest<{ data: AppVersionInfo }>('/app-version');
    return res.data;
}

export function useAppVersion() {
    const {data, isSuccess, isFetchedAfterMount} = useQuery({
        queryKey: ['app-version'],
        queryFn: fetchAppVersion,
        enabled: Platform.OS === 'android',
        staleTime: 10 * 60_000,
    });

    const current = Constants.expoConfig?.version;
    if (!data || !current || !isSuccess || !isFetchedAfterMount) return null;

    return {current, info: data, status: updateStatus(current, data)};
}