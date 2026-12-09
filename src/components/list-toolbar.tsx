import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useEffect, useState} from "react";
import {Pressable, ScrollView, View} from "react-native";

import {Input, InputField, InputSlot} from "@/components/ui/input";
import {Text} from "@/components/ui/text";

type Props<S extends string> = {
    placeholder: string;
    /** Called 400 ms after the worker stops typing (or at once on the keyboard's search key). */
    onSearch: (search: string) => void;
    filters: { value: S, label: string }[];
    status: S;
    onStatus: (status: S) => void;
    /** Number of rows found; hidden while unknown. */
    total?: number;
};

/** Search box + status chips + count above a list (customers, SK, SR, Gas In). */
export function ListToolbar<S extends string>({placeholder, onSearch, filters, status, onStatus, total}: Props<S>) {
    const [typed, setTyped] = useState('');

    useEffect(() => {
        const timer = setTimeout(() => onSearch(typed), 400);
        return () => clearTimeout(timer);
        // onSearch is a state setter from the parent: only the text should restart the wait.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [typed]);

    return (
        <View className="gap-3 px-4 pt-4">
            <Input className="h-10 border-slate-300 bg-white dark:bg-white">
                <InputSlot className="pl-3">
                    <FontAwesome6 name="magnifying-glass" size={13} color="#90a1b9"/>
                </InputSlot>
                <InputField
                    className="text-slate-900 placeholder:text-slate-400"
                    textAlignVertical="bottom"
                    placeholder={placeholder}
                    returnKeyType="search"
                    value={typed}
                    onChangeText={setTyped}
                    onSubmitEditing={() => onSearch(typed)}/>
            </Input>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
                {filters.map((f) => {
                    const active = f.value === status;
                    return (
                        <Pressable key={f.value || 'all'} onPress={() => onStatus(f.value)}
                                   className={`rounded-full border px-3 py-1 ${active ? 'border-slate-800 bg-slate-800' : 'border-slate-300 bg-white'}`}>
                            <Text size="sm" className={active ? 'text-white' : 'text-slate-600'}>{f.label}</Text>
                        </Pressable>
                    );
                })}
            </ScrollView>
            {total !== undefined && <Text size="xs" className="text-slate-500">{total} data</Text>}
        </View>
    );
}
