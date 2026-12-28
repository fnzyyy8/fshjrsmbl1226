import {useMemo} from 'react';
import type {UseFormReturn} from 'react-hook-form';

import {Card} from '@/components/ui/card';
import {Text} from '@/components/ui/text';
import {VStack} from '@/components/ui/vstack';
import {MaterialField} from '@/domains/material/components/material-field';
import {type ConversionItem, conversionMaterialItems} from '@/domains/material/conversion';
import {MATERIAL_MODULES, type MaterialGroup, type MaterialModule} from '@/domains/material/items';
import type {FormValues} from '@/domains/modules/fields';

/** Material counts of SK / SR, and for SK the conversion appliances of the customer's project. */
export function MaterialStep({module, form, conversionItems, onLeave}: {
    module: MaterialModule, form: UseFormReturn<FormValues>, conversionItems: ConversionItem[] | undefined, onLeave: () => void,
}) {
    const groups: MaterialGroup[] = MATERIAL_MODULES[module].groups;
    const conversion = useMemo(() => conversionMaterialItems(conversionItems ?? []), [conversionItems]);

    // Every row in screen order, so the keyboard "next" key can jump to the following one.
    const keys = [...groups.flatMap((g) => g.items), ...conversion].map((item) => item.key);
    const nextOf = (key: string) => {
        const following = keys[keys.indexOf(key) + 1];
        return following ? () => form.setFocus(following) : undefined;
    };

    return (
        <VStack space="lg">
            {[...groups, ...(conversion.length > 0 ? [{title: 'Alat Konversi', items: conversion}] : [])].map((group) => (
                <VStack key={group.title} space="xs">
                    <Text bold className="text-slate-700">{group.title}</Text>
                    {group.items === conversion && (
                        <Text size="xs" className="text-slate-500">Kosongkan jika alat tidak ada di rumah pelanggan.</Text>
                    )}
                    <Card className="p-0">
                        {group.items.map((item) => (
                            <MaterialField key={item.key} control={form.control} item={item} onNext={nextOf(item.key)}
                                           onLeave={onLeave}/>
                        ))}
                    </Card>
                </VStack>
            ))}
        </VStack>
    );
}
