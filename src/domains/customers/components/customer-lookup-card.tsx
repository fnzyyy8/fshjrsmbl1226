import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useState} from "react";
import {type Control, Controller, type FieldValues, type Path, useWatch} from "react-hook-form";

import {CopyButton} from "@/components/copy-button";
import {Button, ButtonSpinner, ButtonText} from "@/components/ui/button";
import {Card} from "@/components/ui/card";
import {Divider} from "@/components/ui/divider";
import {HStack} from "@/components/ui/hstack";
import {Input, InputField} from "@/components/ui/input";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";
import {lookupCustomer} from "@/domains/customers/api";
import type {CustomerLookup} from "@/domains/customers/types";
import {formatSavedAt} from "@/domains/offline-customers/storage";

type Props<T extends FieldValues> = {
    control: Control<T>;
    /** The form field that holds the Reff ID. */
    name: Path<T>;
    customer: CustomerLookup | null;
    onCustomer: (customer: CustomerLookup | null) => void;
};

function Row({label, value}: { label: string, value?: string | null }) {
    return (
        <HStack className="justify-between gap-4 border-b border-slate-100 py-2">
            <Text size="sm" className="text-slate-500">{label}</Text>
            <Text size="sm" className="flex-1 text-right text-slate-900">{value || '-'}</Text>
        </HStack>
    )
}

/**
 * Reff ID input + "Cari" button + the customer found. The parent keeps the customer.
 */
export function CustomerLookupCard<T extends FieldValues>({control, name, customer, onCustomer}: Props<T>) {
    const reff = String(useWatch({control, name}) ?? '');
    const [searching, setSearching] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function search() {
        if (!reff.trim()) {
            setError('Isi Reff ID dulu');
            return;
        }
        setSearching(true);
        setError(null);
        onCustomer(null);
        try {
            onCustomer(await lookupCustomer(reff));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Gagal mencari pelanggan');
        } finally {
            setSearching(false);
        }
    }

    return (
        <Card className="rounded-xl border border-slate-200 bg-white p-4">
            <VStack space="md">
                <Controller
                    control={control}
                    name={name}
                    render={({field: {onChange, onBlur, value}, fieldState}) => (
                        <VStack space="xs">
                            <Text size="sm" className="font-medium text-slate-700">Reff ID Pelanggan</Text>
                            <HStack className="items-center" space="sm">
                                <Input className="h-10 flex-1 border-slate-300 bg-white dark:bg-white">
                                    <InputField
                                        className="text-slate-900 placeholder:text-slate-400"
                                        // Same as FormTextField: without it Android cuts the digits in half.
                                        textAlignVertical="bottom"
                                        placeholder="00001234" keyboardType="number-pad" returnKeyType="search"
                                        value={value ?? ''} onChangeText={onChange} onBlur={onBlur}
                                        onSubmitEditing={search}/>
                                </Input>
                                <Button className="h-10 w-24 bg-slate-200" isDisabled={searching} onPress={search}>
                                    {searching ? (
                                        <ButtonSpinner color="#45556c"/>
                                    ) : (
                                        <>
                                            <FontAwesome6 name="magnifying-glass" size={12} color="#45556c"/>
                                            <ButtonText className="text-slate-600">Cari</ButtonText>
                                        </>
                                    )}
                                </Button>
                            </HStack>
                            {(error ?? fieldState.error?.message) && (
                                <Text size="sm" className="text-red-600">{error ?? fieldState.error?.message}</Text>
                            )}
                        </VStack>
                    )}
                />
                <Divider/>
                {customer ? (
                    <VStack>
                        <HStack className="mb-1 items-center justify-between">
                            <Text bold size="sm" className="text-slate-700">Data Pelanggan</Text>
                            <CopyButton value={customer.reff_id_pelanggan} label={customer.reff_id_pelanggan}/>
                        </HStack>
                        {customer.offline_saved_at && (
                            <HStack className="mb-1 items-center rounded-md bg-amber-50 px-2 py-1" space="xs">
                                <FontAwesome6 name="cloud-arrow-down" size={11} color="#b45309"/>
                                <Text size="xs" className="text-amber-700">
                                    Data offline · disimpan {formatSavedAt(customer.offline_saved_at)}
                                </Text>
                            </HStack>
                        )}
                        <Row label="Nama Pelanggan" value={customer.nama_pelanggan}/>
                        <Row label="No. Telepon" value={customer.no_telepon}/>
                        <Row label="Alamat" value={customer.alamat}/>
                        <Row label="Kelurahan" value={customer.kelurahan}/>
                        <Row label="Kecamatan" value={customer.kecamatan}/>
                    </VStack>
                ) : (
                    <Text size="sm" className="text-center text-slate-500">
                        Cari Reff ID untuk menampilkan data pelanggan.
                    </Text>
                )}
            </VStack>
        </Card>
    )
}
