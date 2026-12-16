import {KeyboardAwareScrollView} from "react-native-keyboard-controller";
import {router, Stack, useLocalSearchParams} from "expo-router";
import {useEffect} from "react";
import {useForm} from "react-hook-form";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Text} from "@/components/ui/text";
import {Card} from "@/components/ui/card";
import {VStack} from "@/components/ui/vstack";
import {Button, ButtonText} from "@/components/ui/button";
import {defaultMaterialValues, MATERIAL_MODULES, MaterialModule, MaterialValues} from "@/domains/material/items";
import {MaterialField} from "@/domains/material/components/material-field";
import {CustomerNameCard} from "@/domains/customers/components/customer-name-card";
import type {InputModule} from "@/domains/modules/config";
import {useModuleDetail} from "@/domains/modules/queries";
import {useScreenPadding} from "@/lib/use-screen-padding";


export default function MaterialScreen() {
    const screenPadding = useScreenPadding();
    // Everything the first step sent (reff, name, tanggal, notes, module extras such as no_seri_mgrt).
    // id: editing a saved record (from /edit/[module]/[id]); its material values fill the form.
    const params = useLocalSearchParams<{ module: string, reff: string, name: string, id?: string }>()
    const {module: moduleKey, reff, name, id} = params

    const config = MATERIAL_MODULES[moduleKey as MaterialModule]

    const form = useForm<MaterialValues>({defaultValues: config ? defaultMaterialValues(config.groups) : {}})
    const {data: saved} = useModuleDetail(id ? moduleKey as InputModule : undefined, id)

    useEffect(() => {
        if (!saved || !config) return
        const values = defaultMaterialValues(config.groups)
        for (const key of Object.keys(values)) {
            const value = saved.materials[key]
            if (value !== null && value !== undefined) values[key] = String(value)
        }
        form.reset(values)
    }, [saved, config, form])

    if (!config) return <Text className="m-6 text-center text-slate-600">Modul material tidak dikenali: {moduleKey}</Text>

    // Every row in screen order, so the keyboard "next" key can jump to the following one.
    const keys = config.groups.flatMap((g) => g.items.map((i) => i.key))
    const nextOf = (key: string) => {
        const following = keys[keys.indexOf(key) + 1]
        return following ? () => form.setFocus(following) : undefined
    }

    // The photos page sends everything at the end: the counts travel as JSON in the route params.
    const next = form.handleSubmit((values) => router.push({
        pathname: '/photos/[module]',
        params: {...params, module: moduleKey, materials: JSON.stringify(values)},
    }))

    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={screenPadding}>
            <Stack.Screen options={{title: id ? config.title.replace('Material', 'Edit Material') : config.title}}/>
            <VStack space="lg">
                <CustomerNameCard name={name} reff={reff}/>
                {config.groups.map((group) => (
                    <VStack key={group.title} space="xs">
                        <Text bold className="text-slate-700">{group.title}</Text>
                        <Card className="p-0">
                            {group.items.map((item) => (
                                <MaterialField key={item.key} control={form.control} item={item}
                                               onNext={nextOf(item.key)}/>
                            ))}
                        </Card>
                    </VStack>
                ))}
                <Button className="bg-blue-400 gap-3" onPress={() => next()}>
                    <ButtonText className="text-slate-100">Lanjutkan</ButtonText>
                    <FontAwesome6 name="arrow-right" color="#e2e8f0"/>
                </Button>
            </VStack>
        </KeyboardAwareScrollView>
    )
}
