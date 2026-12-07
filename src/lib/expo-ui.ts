import {fillMaxWidth} from '@expo/ui/jetpack-compose/modifiers';
import {Platform} from 'react-native';

/** Android: make an @expo/ui element as wide as its parent (percent widths are not always resolved). */
export const fullWidth = Platform.OS === 'android' ? [fillMaxWidth()] : undefined;