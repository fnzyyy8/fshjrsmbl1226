import {Card} from "@/components/ui/card";
import {Text} from "@/components/ui/text";
import {VStack} from "@/components/ui/vstack";

/** The customer being worked on, at the top of the material and photo steps. */
export function CustomerNameCard({name, reff}: { name?: string, reff?: string }) {
    return (
        <Card className="rounded-xl border border-slate-200 bg-white p-3">
            <VStack space="xs">
                <Text className="font-semibold text-black">{name || '-'}</Text>
                <Text className="text-sm text-slate-600">{reff}</Text>
            </VStack>
        </Card>
    )
}
