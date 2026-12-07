import {Alert, Platform} from 'react-native';

/**
 * Alert.alert does nothing on web (react-native-web), so these fall back to the browser's dialogs there.
 *
 *   if (await confirmDialog('Hapus proyek?', project.nama_proyek, 'Hapus')) { ... }
 *   await notify('Berhasil', 'Proyek tersimpan.');  // resolves when the user taps OK
 */
export function confirmDialog(title: string, message: string, confirmText = 'Ya'): Promise<boolean> {
    if (Platform.OS === 'web') {
        return Promise.resolve(globalThis.confirm?.(`${title}\n\n${message}`) ?? false);
    }

    return new Promise((resolve) => {
        Alert.alert(title, message, [
            {text: 'Batal', style: 'cancel', onPress: () => resolve(false)},
            {text: confirmText, style: 'destructive', onPress: () => resolve(true)},
        ], {cancelable: true, onDismiss: () => resolve(false)});
    });
}

export function notify(title: string, message: string): Promise<void> {
    if (Platform.OS === 'web') {
        globalThis.alert?.(`${title}\n\n${message}`);
        return Promise.resolve();
    }

    return new Promise((resolve) => {
        Alert.alert(title, message, [{text: 'OK', onPress: () => resolve()}], {
            cancelable: true,
            onDismiss: () => resolve(),
        });
    });
}
