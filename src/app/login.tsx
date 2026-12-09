import FontAwesome6 from '@expo/vector-icons/FontAwesome6';
import {Image} from 'expo-image';
import {LinearGradient} from 'expo-linear-gradient';
import {StatusBar} from 'expo-status-bar';
import * as Updates from 'expo-updates';
import {useEffect, useRef, useState, type ComponentRef} from 'react';
import {
    Keyboard,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

import {Brand} from '@/constants/brand';
import {reportClientError} from '@/lib/error-report';
import {ApiError} from '@/services/api';
import {useAuth} from '@/stores/auth';
import {Button, ButtonSpinner, ButtonText} from "@/components/ui/button";
import Constants from "expo-constants";

/**
 * Which JS bundle is running, so a release build shows whether an EAS update was applied.
 * Null in development, where expo-updates is disabled.
 */
function runningUpdateLabel(): string | null {
    if (__DEV__ || !Updates.isEnabled) return null;
    if (Updates.isEmbeddedLaunch) return 'Versi bawaan APK';
    const id = Updates.updateId?.slice(0, 8) ?? '-';
    const date = Updates.createdAt?.toLocaleDateString('id-ID') ?? '';
    return `Update ${id}${date ? ` · ${date}` : ''}`;
}

const UPDATE_LABEL = runningUpdateLabel();
const APP_VERSION = Constants.expoConfig?.version ?? null;

/** True while the on-screen keyboard is open. */
function useKeyboardVisible(): boolean {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
        const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () =>
            setVisible(true),
        );
        const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () =>
            setVisible(false),
        );
        return () => {
            show.remove();
            hide.remove();
        };
    }, []);
    return visible;
}

export default function LoginScreen() {
    const {signIn} = useAuth();
    const insets = useSafeAreaInsets();
    const keyboardVisible = useKeyboardVisible();
    const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [focused, setFocused] = useState<'username' | 'password' | null>(null);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    async function handleSubmit() {
        if (username.trim() === '' || password === '') {
            setError('Username dan password wajib diisi.');
            return;
        }
        Keyboard.dismiss();
        setError(null);
        setSubmitting(true);
        try {
            await signIn(username, password);
            // On success the root layout switches to the module menu.
        } catch (e) {
            if (e instanceof ApiError) {
                setError(e.message);
            } else {
                // Not a server answer: a bug on the phone. Show the cause, send it to the aergas
                // Log Viewer (mobile log) and log it for `adb logcat -s ReactNativeJS`.
                console.error('[login] sign-in failed', e);
                reportClientError('login', e);
                const cause = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
                setError(`Gagal melakukan login. Silakan coba lagi.\n(${cause})`);
            }
            setSubmitting(false);
        }
    }

    return (
        <View style={styles.flex}>
            <StatusBar style="light"/>
            <LinearGradient
                colors={[Brand.navy, Brand.navyDark, Brand.green]}
                locations={[0, 0.5, 1]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 1}}
                style={StyleSheet.absoluteFill}
            />
            {/* Soft decorative circles */}
            <View style={[styles.blob, styles.blobTop]}/>
            <View style={[styles.blob, styles.blobBottom]}/>

            <KeyboardAvoidingView style={styles.flex} behavior="padding">
                <ScrollView
                    contentContainerStyle={[
                        styles.scroll,
                        {paddingTop: insets.top + (keyboardVisible ? 16 : 40), paddingBottom: insets.bottom + 24},
                    ]}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}>
                    {/* Brand header (compact while typing so the form stays in view) */}
                    <View style={styles.brand}>
                        <View style={[styles.logoBadge, keyboardVisible && styles.logoBadgeSmall]}>
                            <Image
                                source={require('@/assets/images/jars-logo.png')}
                                style={keyboardVisible ? styles.logoSmall : styles.logo}
                                contentFit="contain"
                                accessibilityLabel="Logo JARS"
                            />
                        </View>
                        {!keyboardVisible && (
                            <>
                                <Text style={styles.brandTitle}>JARS</Text>
                                <Text style={styles.brandSubtitle}>Jargas Reporting System</Text>
                            </>
                        )}
                    </View>

                    {/* Form card */}
                    <View style={styles.card}>
                        <Text style={styles.title}>Selamat Datang</Text>
                        <Text style={styles.subtitle}>Masuk untuk melanjutkan pekerjaan lapangan</Text>

                        {error && (
                            <View style={styles.error} accessibilityRole="alert">
                                <FontAwesome6 name="circle-exclamation" size={14} color={Brand.danger}/>
                                <Text style={styles.errorText}>{error}</Text>
                            </View>
                        )}

                        <Text style={styles.label}>Username</Text>
                        <View style={[styles.inputWrap, focused === 'username' && styles.inputFocused]}>
                            <FontAwesome6
                                name="user"
                                size={15}
                                color={focused === 'username' ? Brand.navy : Brand.slate400}
                                style={styles.inputIcon}
                            />
                            <TextInput
                                style={styles.input}
                                placeholder="Masukkan username"
                                placeholderTextColor={Brand.slate400}
                                value={username}
                                onChangeText={setUsername}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="username"
                                textContentType="username"
                                returnKeyType="next"
                                editable={!submitting}
                                onFocus={() => setFocused('username')}
                                onBlur={() => setFocused(null)}
                                onSubmitEditing={() => passwordRef.current?.focus()}
                                submitBehavior="submit"
                            />
                        </View>

                        <Text style={styles.label}>Password</Text>
                        <View style={[styles.inputWrap, focused === 'password' && styles.inputFocused]}>
                            <FontAwesome6
                                name="lock"
                                size={15}
                                color={focused === 'password' ? Brand.navy : Brand.slate400}
                                style={styles.inputIcon}
                            />
                            <TextInput
                                ref={passwordRef}
                                style={styles.input}
                                placeholder="Masukkan password"
                                placeholderTextColor={Brand.slate400}
                                value={password}
                                onChangeText={setPassword}
                                secureTextEntry={!showPassword}
                                autoCapitalize="none"
                                autoCorrect={false}
                                autoComplete="current-password"
                                textContentType="password"
                                returnKeyType="go"
                                editable={!submitting}
                                onFocus={() => setFocused('password')}
                                onBlur={() => setFocused(null)}
                                onSubmitEditing={handleSubmit}
                            />
                            <Pressable
                                onPress={() => setShowPassword((v) => !v)}
                                hitSlop={10}
                                style={styles.eye}
                                accessibilityRole="button"
                                accessibilityLabel={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}>
                                <FontAwesome6 name={showPassword ? 'eye-slash' : 'eye'} size={15}
                                              color={Brand.slate400}/>
                            </Pressable>
                        </View>

                        <Button
                            size="lg"
                            className="mt-1.5 rounded-xl gap-2"
                            style={{backgroundColor: Brand.navy}}
                            onPress={handleSubmit}
                            isDisabled={submitting}
                        >
                            {
                                submitting ? (<ButtonSpinner color={Brand.white}/>) : (
                                    <>
                                        <ButtonText style={styles.buttonText}>Masuk</ButtonText>
                                        <FontAwesome6 name="arrow-right" size={14} color={Brand.white}/>
                                    </>
                                )
                            }

                        </Button>
                    </View>

                    {!keyboardVisible && (
                        <Text style={styles.copyright}>
                            © {new Date().getFullYear()} FSHMIRAVM {APP_VERSION ? `- v${APP_VERSION}` : null}
                            {UPDATE_LABEL ? `\n${UPDATE_LABEL}` : null}
                        </Text>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>
        </View>
    );
}

const styles = StyleSheet.create({
    flex: {flex: 1},
    scroll: {flexGrow: 1, paddingHorizontal: 20},

    blob: {position: 'absolute', borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.08)'},
    blobTop: {width: 280, height: 280, top: -90, right: -110},
    blobBottom: {width: 340, height: 340, bottom: -140, left: -150},

    brand: {alignItems: 'center', marginBottom: 20},
    logoBadge: {
        width: 108,
        height: 108,
        borderRadius: 28,
        backgroundColor: Brand.white,
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 12px 30px rgba(3, 129, 179, 0.35)',
    },
    logoBadgeSmall: {width: 64, height: 64, borderRadius: 18},
    logo: {width: 84, height: 84},
    logoSmall: {width: 50, height: 50},
    brandTitle: {marginTop: 14, fontSize: 26, fontWeight: '800', color: Brand.white, letterSpacing: 2},
    brandSubtitle: {marginTop: 2, fontSize: 13, color: 'rgba(255,255,255,0.85)'},

    card: {
        width: '100%',
        maxWidth: 420,
        alignSelf: 'center',
        backgroundColor: Brand.white,
        borderRadius: 20,
        paddingHorizontal: 20,
        paddingVertical: 24,
        boxShadow: '0 20px 50px rgba(7, 42, 64, 0.25)',
    },
    title: {fontSize: 20, fontWeight: '700', color: Brand.slate900},
    subtitle: {marginTop: 4, marginBottom: 18, fontSize: 13, color: Brand.slate500},

    error: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        backgroundColor: Brand.dangerBg,
        borderWidth: 1,
        borderColor: Brand.dangerBorder,
        borderLeftWidth: 4,
        borderLeftColor: Brand.danger,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 14,
    },
    errorText: {flex: 1, color: Brand.danger, fontSize: 13},

    label: {fontSize: 13, fontWeight: '600', color: Brand.slate700, marginBottom: 6},
    inputWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: Brand.slate200,
        borderRadius: 12,
        backgroundColor: Brand.slate50,
        marginBottom: 14,
        minHeight: 50,
    },
    inputFocused: {
        borderColor: Brand.navy,
        backgroundColor: Brand.white,
        boxShadow: '0 0 0 4px rgba(4, 155, 213, 0.12)',
    },
    inputIcon: {width: 44, textAlign: 'center'},
    input: {flex: 1, fontSize: 15, color: Brand.slate900, paddingVertical: 12, paddingRight: 12},
    eye: {paddingHorizontal: 14, paddingVertical: 10},

    buttonText: {color: Brand.white, fontSize: 16, fontWeight: '700'},

    copyright: {marginTop: 'auto', paddingTop: 24, textAlign: 'center', fontSize: 12, color: 'rgba(255,255,255,0.8)'},
});
