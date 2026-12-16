import {useSafeAreaInsets} from 'react-native-safe-area-context';

/**
 * Padding for a scrolling page: 16 on every side, plus the height of the phone's navigation bar
 * at the bottom (Android draws edge-to-edge), so the last button is never hidden behind it.
 *
 *   <ScrollView contentContainerStyle={useScreenPadding()}>
 */
export function useScreenPadding(padding = 16) {
    const insets = useSafeAreaInsets();

    return {padding, paddingBottom: insets.bottom + padding};
}
