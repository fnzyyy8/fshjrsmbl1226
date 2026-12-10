import FontAwesome6 from "@expo/vector-icons/FontAwesome6";
import {useEffect, useRef, useState} from "react";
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
import type {CustomerLookup, CustomerModuleStatus} from "@/domains/customers/types";
import {formatSavedAt} from "@/domains/offline-customers/storage";

type Props<T extends FieldValues> = {
    control: Control<T>;
    /** The form field that holds the Reff ID. */
    name: Path<T>;
    customer: CustomerLookup | null;
    onCustomer: (customer: CustomerLookup | null) => void;
    /**
     * Create pages: the module being made. A customer whose data for it already exists
     * (draft or further) is refused, so the same SK / SR / Gas In is not made twice.
     */
    module?: keyof CustomerModuleStatus;
    /** Search once on open, for a Reff ID already filled in (e.g. from the customer list). */
    autoSearch?: boolean;
};

const MODULE_LABELS: Record<keyof CustomerModuleStatus, string> = {sk: 'SK', sr: 'SR', gas_in: 'Gas In'};

function Row({label, value}: { label: string, value?: string | null }) {
    return (
        <HStack className="justify-between gap-4 border-b border-slate-100 py-2">
            <Text size="sm" className="text-slate-500">{label}</Text>
            <Text size="sm" className="flex-1 text-right text-slate-900">{value || '-'}</Text>
        </HStack>
    )
}

/**
 * Reff ID input + "Cari" button + the customer found, for the SK / SR / Gas In forms.
 * The parent keeps the customer, so it can check one was found before going on.
 */
export function CustomerLookupCard<T extends FieldValues>({control, name, customer, onCustomer, module, autoSearch}: Props<T>) {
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
            const found = await lookupCustomer(reff);
            // Same checks as the server before it creates SK / SR / Gas In (CheckCustomerValidated,
            // the store methods): refuse here, so the worker does not fill the whole form for nothing.
            if (module && found.status === 'batal') {
                setError(`Pelanggan ini sudah dibatalkan, tidak bisa dibuat ${MODULE_LABELS[module]}.`);
                return;
            }
            if (module && found.status === 'pending') {
                setError('Pelanggan belum divalidasi. Minta Admin / Super Admin memvalidasinya dulu.');
                return;
            }
            const existing = module ? found.modules?.[module] : null;
            if (module && existing) {
                setError(`Data ${MODULE_LABELS[module]} pelanggan ini sudah ada (status ${existing}).`);
                return;
            }
            onCustomer(found);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Gagal mencari pelanggan');
        } finally {
            setSearching(false);
        }
    }

    // Latest search() for the one-off auto search below (it reads the current Reff ID).
    const searchRef = useRef(search);
    useEffect(() => {
        searchRef.current = search;
    });
    useEffect(() => {
        if (!autoSearch) return;
        // Next tick: search() sets state, which must not happen inside the effect itself.
        const timer = setTimeout(() => searchRef.current(), 0);
        return () => clearTimeout(timer);
    }, [autoSearch]);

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
