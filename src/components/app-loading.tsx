import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, StyleSheet, Text, View } from 'react-native';

import { Brand } from '@/constants/brand';

/**
 * First loading screen, shown while the saved session is checked.
 * It continues the native splash (app.json, expo-splash-screen): same navy background
 * and the same logo in the same place, so the hand-over is seamless. Then the web login's
 * gradient fades in under it.
 *
 * Native splash: image 240dp wide, logo = 480 of its 1024 px.
 */
const LOGO = 240 * (480 / 1024);

/** `message` is shown under the logo, e.g. while an update is installed. */
export function AppLoading({message}: { message?: string } = {}) {
  const [fade] = useState(() => new Animated.Value(0));
  const [rise] = useState(() => new Animated.Value(0));

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 1, duration: 450, delay: 150, useNativeDriver: true }),
    ]).start();
  }, [fade, rise]);

  return (
    <View style={styles.root} accessibilityLabel="Memuat JARS" accessibilityRole="progressbar">
      <StatusBar style="light" />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: fade }]}>
        <LinearGradient
          colors={[Brand.deep, Brand.ocean, Brand.forest]}
          locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View style={[styles.blob, styles.blobTop]} />
        <View style={[styles.blob, styles.blobBottom]} />
      </Animated.View>

      <Image
        source={require('@/assets/images/jarvis-mark.png')}
        style={styles.logo}
        contentFit="contain"
        accessibilityLabel="Logo JARVIS"
      />

      {/* Below the centred logo, so the logo never moves */}
      <Animated.View
        style={[
          styles.below,
          { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
        ]}>
        {!!message && <Text style={styles.title}>{message}</Text>}
        <ActivityIndicator color={Brand.white} style={styles.spinner} />
      </Animated.View>

      <Animated.Text style={[styles.footer, { opacity: rise }]}>JarsByJargas</Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Brand.deep, alignItems: 'center', justifyContent: 'center' },
  blob: { position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.06)' },
  blobTop: { width: 300, height: 300, top: -100, right: -120 },
  blobBottom: { width: 360, height: 360, bottom: -150, left: -160 },
  logo: { width: LOGO, height: LOGO },
  below: { position: 'absolute', top: '50%', marginTop: LOGO / 2 + 24, alignItems: 'center' },
  title: { color: Brand.white, fontSize: 15, fontWeight: '600', letterSpacing: 0.5 },
  spinner: { marginTop: 18 },
  footer: {
    position: 'absolute',
    bottom: 40,
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    letterSpacing: 1,
  },
});
