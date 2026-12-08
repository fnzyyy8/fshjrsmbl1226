import {VStack} from "@/components/ui/vstack";
import {KeyboardAwareScrollView} from "react-native-keyboard-controller";
import {FormTextField} from "@/components/form-text-field";
import {FormDateField} from "@/components/form-date-field";
import {SkFormValues} from "@/domains/sk/type";
import {useForm} from "react-hook-form";
import {Card} from "@/components/ui/card";
import {HStack} from "@/components/ui/hstack";
import {Text} from "@/components/ui/text";
import {Button, ButtonText} from "@/components/ui/button";
import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {Divider} from "@/components/ui/divider";
import {useState} from "react";
import {Modal} from "react-native";
import {StampCamera} from "@/components/camera/stamp-camera";
import {notify} from "@/lib/dialog";


function Row({label, value}: { label: string, value?: string | null }) {
    return (
        <HStack className="py-1">
            <Text size="sm" className="text-slate-500">{label}</Text>
            <Text size="sm" className="text-slate-500"> : </Text>
            <Text size="sm">{value}</Text>
        </HStack>
    )
}

export default function CreateSkScreen() {
    const form = useForm<SkFormValues>()
    const [cameraOpen, setCameraOpen] = useState<boolean>(false)
    return (
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={{padding: 16}}>
            <VStack space="lg">
                <VStack className="flex-1" space="xl">
                    <Card className="p-3">
                        <VStack space="sm">
                            <FormTextField
                                control={form.control}
                                name="reff_id_pelanggan"
                                label="Reff Id Pelanggan"
                                placeholder="0001234"
                            />
                            <Button className="bg-slate-200">
                                <FontAwesome6 name="magnifying-glass" size={12} color="#45556c"/>
                                <ButtonText className="text-slate-600">Cari</ButtonText>
                            </Button>
                        </VStack>
                        <Divider/>
                        <VStack space="xs">
                            <Row label="Name Panjang" value="Farhan Septiansyah"/>
                            <Row label="No. Telepon" value="081121636288"/>
                            <Row label="Alamat" value="Jl. Garu 2 A No.23 Lk. II"/>
                            <Row label="Kelurahan" value="Pademangan"/>
                            <Row label="Kecamatan" value="Pademangan Barat"/>
                        </VStack>
                    </Card>
                    <FormDateField
                        control={form.control}
                        name="tanggal_instalasi"
                        label="Tanggal Instalasi"
                        placeholder="30/12/26"
                    />
                    <FormTextField
                        control={form.control}
                        name="notes"
                        label="Keterangan"
                        placeholder="(Opsional)"
                        multiline
                    />
                </VStack>
                <Button className="bg-blue-400 flex-1 gap-3"
                        onPress={() => form.handleSubmit(() => setCameraOpen(true))()}
                >
                    <ButtonText className="text-slate-100">
                        Lanjutkan
                    </ButtonText>
                    <FontAwesome6 name="arrow-right" color="#e2e8f0"/>
                </Button>
            </VStack>
            <Modal visible={cameraOpen} animationType="slide" onRequestClose={() => setCameraOpen(false)}>
                <StampCamera onConfirm={(uri => {
                    setCameraOpen(false)
                    notify('Foto diambil dummy', uri)
                })} label="Pneumatic Start"/>
            </Modal>
        </KeyboardAwareScrollView>
    )
}