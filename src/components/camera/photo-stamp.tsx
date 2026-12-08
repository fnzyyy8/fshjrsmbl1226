import {VStack} from "@/components/ui/vstack";
import {Text} from "@/components/ui/text";

type Props = {
    label: string;
    officer: string;
    time: Date;
}

const pad = (n: number) => String(n).padStart(2, '0');

export function PhotoStamp({label, officer, time}: Props) {
    const date = `${pad(time.getDate())}/${pad(time.getMonth() + 1)}/${pad(time.getFullYear())}`;
    const clock = `${pad(time.getHours())}:${pad(time.getMinutes())}:${pad(time.getSeconds())}`;

    return (
        <VStack className="absolute bottom-4 left-4 bg-black/50 px-3 py-2">
            <Text className={`${styles.label} font-bold`}>{label}</Text>
            <Text className={styles.label}>{officer}</Text>
            <Text className={styles.label}>{date} {clock}</Text>
        </VStack>
    )
}

const styles = {
    label: 'text-sm text-white',
}

