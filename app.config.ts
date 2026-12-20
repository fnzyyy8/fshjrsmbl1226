import type {ConfigContext, ExpoConfig} from 'expo/config';

/**
 * app.json holds the app (JarsByJargas, production server). APP_VARIANT=development (eas.json,
 * profile "development") makes a separate app next to it on the phone: its own package, name and
 * scheme, so installing it never replaces the production app or its data (outbox, offline
 * customers, login). It talks to the Laravel on the laptop (EXPO_PUBLIC_API_URL left empty).
 *
 * The dev app has its own Firebase client (google-services.dev.json), so google-services.json and the
 *  live native fingerprint stay unchanged.
 * That file is not in git (the repo is public): on EAS it comes from the file variable
 * GOOGLE_SERVICES_DEV_JSON (environment "development"), locally from the file in the project root.
 */
const IS_DEV = process.env.APP_VARIANT === 'development';

export default ({config}: ConfigContext): ExpoConfig => {
    if (!IS_DEV) return config as ExpoConfig;

    const android = {
        ...config.android,
        package: 'com.jargas.jarsbyjargas.dev',
        googleServicesFile: process.env.GOOGLE_SERVICES_DEV_JSON ?? './google-services.dev.json',
        adaptiveIcon: {
            ...config.android?.adaptiveIcon,
            foregroundImage: './assets/images/android-icon-foreground-dev.png',
            backgroundColor: '#0F172A',
            backgroundImage: undefined,
        },
    };

    return {
        ...config,
        name: 'JARS Dev',
        icon: './assets/images/icon-dev.png',
        slug: config.slug ?? 'jars-mobile',
        scheme: 'jarsmobile-dev',
        ios: {...config.ios, bundleIdentifier: 'com.jargas.jarsbyjargas.dev'},
        android,
    };
};
