const path = require('path');
// Sentry's Expo config is Expo's default config plus Debug IDs in bundles and source maps.
const { getSentryExpoConfig } = require('@sentry/react-native/metro');
const { withNativewind } = require('nativewind/metro');

const config = withNativewind(getSentryExpoConfig(__dirname), { inlineRem: 16 });

// NativeWind (react-native-css) swaps `react-native` imports for its own wrapper, which does not
// re-export NativeComponentRegistry. Libraries need it (expo-router, expo-modules-core for
// expo-image, @expo/ui, ...): "Cannot read property 'get' of undefined" on start.
// So libraries in node_modules get the real react-native; our own code still gets the
// wrapper, so `className` keeps working there.
const nodeModulesDir = `${path.sep}node_modules${path.sep}`;
const redirectedModules = ['react-native', 'react-native-safe-area-context'];
const nativewindResolveRequest = config.resolver.resolveRequest;

config.resolver.resolveRequest = (context, moduleName, platform) => {
  const fromLibrary = context.originModulePath.includes(nodeModulesDir);
  const isRedirected = redirectedModules.includes(moduleName) || moduleName.startsWith('react-native/');

  if (fromLibrary && isRedirected) {
    return context.resolveRequest(context, moduleName, platform);
  }
  return nativewindResolveRequest(context, moduleName, platform);
};

module.exports = config;
