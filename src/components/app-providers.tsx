import {QueryClientProvider} from '@tanstack/react-query';
import type {ReactNode} from 'react';
import {KeyboardProvider} from 'react-native-keyboard-controller';

import {GluestackUIProvider} from '@/components/ui/gluestack-ui-provider';
import {queryClient} from '@/lib/query-client';

/**
 * Every app-wide provider in one place, used once in src/app/_layout.tsx.
 * - GluestackUIProvider: theme, toast and overlay for gluestack components
 * - QueryClientProvider: server data cache (useQuery / useMutation)
 * - KeyboardProvider:    react-native-keyboard-controller (KeyboardAwareScrollView, ...)
 */
export function AppProviders({children}: { children: ReactNode }) {
    return (
        <GluestackUIProvider mode="light">
            <QueryClientProvider client={queryClient}>
                {/* The app draws under the status bar and navigation bar (edge-to-edge). Without these
                    props the keyboard library pads the app by the bars' height, leaving white strips. */}
                <KeyboardProvider statusBarTranslucent navigationBarTranslucent preserveEdgeToEdge>
                    {children}
                </KeyboardProvider>
            </QueryClientProvider>
        </GluestackUIProvider>
    );
}
