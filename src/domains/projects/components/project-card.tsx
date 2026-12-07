import type {Project} from "@/domains/projects/types";
import {format} from '@/helper/format';
import {Pressable} from '@/components/ui/pressable';
import {Card} from '@/components/ui/card';
import {HStack} from '@/components/ui/hstack';
import {Heading} from '@/components/ui/heading';
import {Text} from '@/components/ui/text';
import {Badge, BadgeText} from '@/components/ui/badge';

type Props = {
    project: Project;
    onPress?: () => void;
};

export function ProjectCard({project, onPress}: Props) {
    return (
        <Pressable onPress={onPress} className="mb-3 active:opacity-80">
            <Card className="rounded-xl border border-slate-200 bg-white p-4">
                <HStack space="md" className="items-start justify-between">
                    <Heading size="md" className="flex-1 text-slate-900">{project.nama_proyek}</Heading>
                    {!!project.kode_proyek && (
                        <Badge variant="outline" className="rounded-full border-slate-300">
                            <BadgeText className="text-slate-700">{project.kode_proyek}</BadgeText>
                        </Badge>
                    )}
                </HStack>
                <Text size="xs" className="mt-1 text-slate-500">SPK: {project.nomor_spk ?? '-'}</Text>
                <Text size="sm" className="mt-2 text-slate-700">
                    {format(project.tanggal_mulai)} – {format(project.tanggal_selesai)}
                </Text>
            </Card>
        </Pressable>
    );
}
