import {useLocalSearchParams, useNavigation} from 'expo-router';
import {useLayoutEffect} from 'react';

import {Text} from '@/components/ui/text';
import {ModuleList} from '@/domains/modules/components/module-list';
import {MODULE_LISTS, type ModuleListKey} from '@/domains/modules/types';

/** Sidebar module pages: /page/sk, /page/sr, /page/gas_in show that module's live list. */
export default function ModulePage() {
    const {key} = useLocalSearchParams<{ key: string }>();
    const navigation = useNavigation();
    const module = key && key in MODULE_LISTS ? (key as ModuleListKey) : null;

    useLayoutEffect(() => {
        navigation.setOptions({title: module ? MODULE_LISTS[module].title : 'JARS'});
    }, [navigation, module]);

    if (!module) return <Text className="m-6 text-center text-slate-600">Halaman tidak ditemukan.</Text>;

    // key: a fresh list (search, filter, scroll) when moving from one module to another.
    return <ModuleList key={module} module={module}/>;
}
