import {router, Stack, useLocalSearchParams} from 'expo-router';
import {useForm} from 'react-hook-form';
import {KeyboardAwareScrollView} from 'react-native-keyboard-controller';

import {Text} from '@/components/ui/text';
import {CustomerLookupCard} from '@/domains/customers/components/customer-lookup-card';
import {INPUT_MODULES, type InputModule} from '@/domains/modules/config';
import {useScreenPadding} from '@/lib/use-screen-padding';

/**
 * Route: /create/{sk|sr|gas-in}: find the customer by Reff ID. Its forms open on the work screen
 * (/work/{reff}), also when the data already exists.
 */
export default function CreateModuleScreen() {
    const screenPadding = useScreenPadding();
    const {module = ''} = useLocalSearchParams<{ module: string }>();
    const config = INPUT_MODULES[module as InputModule];
    const {control} = useForm<{ reff_id_pelanggan: string }>({defaultValues: {reff_id_pelanggan: ''}});

    if (!config) return <Text className="m-6 text-center text-slate-600">Modul tidak dikenali: {module}</Text>;

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: config.title}}/>
            <CustomerLookupCard control={control} name="reff_id_pelanggan" customer={null}
                                onCustomer={(found) => {
                                    if (!found) return;
                                    router.push({
                                        pathname: '/work/[reff]', params: {reff: found.reff_id_pelanggan, tab: module},
                                    });
                                }}/>
        </KeyboardAwareScrollView>
    );
}
