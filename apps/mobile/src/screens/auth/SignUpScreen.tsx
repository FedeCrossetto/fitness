import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { InvitePreview } from '@reset-fitness/shared';
import { spacing } from '../../theme';
import { AppText, IconButton } from '../../components/common';
import { useAuthStore, type OAuthProvider } from '../../stores/authStore';
import { DEFAULT_INVITE_CODE, fetchInvitePreview, readPendingInviteCode } from '../../services/invite';
import type { AuthStackParamList } from '../../types/navigation';
import { authColors } from './authScreenTheme';
import { AuthButton, AuthErrorBox, AuthInput, AuthSocialLoginCard } from './authUi';
import { openTermsAndConditions } from '../../lib/legalLinks';

type Props = NativeStackScreenProps<AuthStackParamList, 'SignUp'>;
type CodeStatus = 'idle' | 'loading' | 'valid' | 'invalid' | 'offline';

export function SignUpScreen({ navigation, route }: Props): React.JSX.Element {
  const insets = useSafeAreaInsets();
  const { signUp, signInWithOAuth, loading, oauthProvider, error, clearError } = useAuthStore();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName]   = useState('');
  const [email, setEmail]       = useState('');
  const [password, setPassword] = useState('');
  /** Solo si llegó por la invitación de un coach. Sin código, la cuenta es genérica. */
  const [trainerCode, setTrainerCode] = useState('');
  const [codeStatus, setCodeStatus] = useState<CodeStatus>('idle');
  const [preview, setPreview]       = useState<InvitePreview | null>(null);
  const [editingCode, setEditingCode] = useState(false);
  const [fieldError, setFieldError] = useState<{ firstName?: string; lastName?: string; email?: string; password?: string }>({});
  /** De dónde salió el error, para mostrarlo al lado de lo que se tocó. */
  const [errorFrom, setErrorFrom] = useState<'social' | 'email'>('email');

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [codeSelection, setCodeSelection] = useState<{ start: number; end: number } | undefined>();

  const handleCodeFocus = () => {
    const end = trainerCode.length;
    setCodeSelection({ start: end, end });
    setTimeout(() => setCodeSelection(undefined), 100);
  };

  const validateCode = useCallback(async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) { setCodeStatus('idle'); setPreview(null); return; }

    setCodeStatus('loading');
    setPreview(null);

    let data: InvitePreview | null;
    try {
      data = await fetchInvitePreview(code);
    } catch {
      setCodeStatus('offline');
      return;
    }
    if (!data) { setCodeStatus('invalid'); return; }

    setPreview(data);
    setCodeStatus('valid');
    setTrainerCode(data.invite_code);
  }, []);

  // El código de una invitación que se abrió antes
  useEffect(() => {
    void (async () => {
      const initial = route.params?.code ?? (await readPendingInviteCode());
      if (!initial || initial === DEFAULT_INVITE_CODE) return;
      setTrainerCode(initial);
      await validateCode(initial);
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live validation on every keystroke (debounced 400 ms)
  const handleCodeChange = (value: string) => {
    const upper = value.toUpperCase();
    setTrainerCode(upper);
    setCodeStatus('idle');
    setPreview(null);
    if (error) clearError();

    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      void validateCode(upper);
    }, 400);
  };

  /** null = hay un código escrito y todavía no se sabe si sirve. */
  const inviteCode = trainerCode.trim() ? preview?.invite_code ?? null : DEFAULT_INVITE_CODE;

  const onSocial = async (provider: OAuthProvider) => {
    if (!inviteCode) return;
    setErrorFrom('social');
    await signInWithOAuth(provider, inviteCode);
  };

  const handleSignUp = async () => {
    if (!inviteCode) return;
    setErrorFrom('email');

    const errors: typeof fieldError = {};
    if (firstName.trim().length < 2) errors.firstName = 'Ingresá tu nombre.';
    if (lastName.trim().length < 2)  errors.lastName = 'Ingresá tu apellido.';
    if (!email.includes('@'))       errors.email = 'Ingresá un email válido.';
    if (password.length < 6)        errors.password = 'Mínimo 6 caracteres.';
    setFieldError(errors);
    if (Object.keys(errors).length > 0) return;

    const fullName = `${firstName.trim()} ${lastName.trim()}`;
    const result = await signUp(email, password, fullName, inviteCode);
    if (result === 'verify') {
      navigation.navigate('VerifyEmail', { email: email.trim(), password });
    }
    // 'session' → RootNavigator navega solo · 'error' → se muestra en AuthErrorBox
  };

  const goToLogin = () => (navigation.canGoBack() ? navigation.goBack() : navigation.replace('Login'));

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.xl, flexGrow: 1, justifyContent: 'center' },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          {navigation.canGoBack() ? (
            <IconButton
              icon="chevron-back"
              onPress={() => navigation.goBack()}
              accessibilityLabel="Volver"
              color={authColors.textPrimary}
              backgroundColor={authColors.surface}
              style={styles.backBtn}
            />
          ) : null}
          <AppText variant="h2" color={authColors.textPrimary} style={styles.title}>
            CREÁ TU CUENTA
          </AppText>
        </View>
        <AuthSocialLoginCard
          onGoogle={() => void onSocial('google')}
          onApple={() => void onSocial('apple')}
          loadingProvider={oauthProvider}
          disabled={!inviteCode || (loading && !oauthProvider)}
        />
        {error && errorFrom === 'social' ? <View style={styles.socialError}><AuthErrorBox message={error} /></View> : null}

        <View style={styles.dividerRow}>
          <View style={styles.divider} />
          <AppText variant="caps11" color={authColors.textTertiary}>O CREÁ TU CUENTA CON TU EMAIL</AppText>
          <View style={styles.divider} />
        </View>

        <AuthInput
          label="NOMBRE"
          icon="person-outline"
          placeholder="Ej: Martina"
          autoComplete="given-name"
          value={firstName}
          onChangeText={(v) => { setFirstName(v); if (error) clearError(); }}
          error={fieldError.firstName}
          containerStyle={styles.field}
        />
        <AuthInput
          label="APELLIDO"
          icon="person-outline"
          placeholder="Ej: López"
          autoComplete="family-name"
          value={lastName}
          onChangeText={(v) => { setLastName(v); if (error) clearError(); }}
          error={fieldError.lastName}
          containerStyle={styles.field}
        />
        <AuthInput
          label="EMAIL"
          icon="mail-outline"
          placeholder="tu@email.com"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={(v) => { setEmail(v); if (error) clearError(); }}
          error={fieldError.email}
          containerStyle={styles.field}
        />
        <AuthInput
          label="CONTRASEÑA"
          icon="lock-closed-outline"
          placeholder="Mínimo 6 caracteres"
          secureTextEntry
          autoComplete="new-password"
          value={password}
          onChangeText={(v) => { setPassword(v); if (error) clearError(); }}
          error={fieldError.password}
          containerStyle={styles.field}
        />

        {/* Se muestra a pedido, o si algo falló con el de la invitación */}
        {editingCode || codeStatus === 'invalid' || codeStatus === 'offline' ? <View style={styles.codeBlock}>
          <AuthInput
            label="CÓDIGO DE INVITACIÓN"
            icon="key-outline"
            placeholder="El que te pasó tu coach"
            autoCapitalize="characters"
            autoCorrect={false}
            value={trainerCode}
            selection={codeSelection}
            onFocus={handleCodeFocus}
            onChangeText={handleCodeChange}
            containerStyle={styles.codeField}
          />

          {/* Tooltip */}
          {codeStatus === 'loading' && (
            <View style={styles.tooltipRow}>
              <ActivityIndicator size="small" color={authColors.textTertiary} />
              <AppText variant="caps11" color={authColors.textTertiary}>
                VERIFICANDO…
              </AppText>
            </View>
          )}
          {codeStatus === 'valid' && (
            <View style={styles.tooltipRow}>
              <Ionicons name="checkmark-circle" size={16} color="#C1ED00" />
              <AppText variant="caps11" color="#C1ED00">
                CÓDIGO VÁLIDO
              </AppText>
            </View>
          )}
          {codeStatus === 'invalid' && (
            <View style={styles.tooltipRow}>
              <Ionicons name="close-circle" size={16} color={authColors.errorText} />
              <AppText variant="caps11" color={authColors.errorText}>
                CÓDIGO INVÁLIDO
              </AppText>
            </View>
          )}
          {codeStatus === 'offline' && (
            <Pressable style={styles.tooltipRow} onPress={() => void validateCode(trainerCode)} accessibilityRole="button" hitSlop={8}>
              <Ionicons name="cloud-offline-outline" size={16} color={authColors.errorText} />
              <AppText variant="caps11" color={authColors.errorText}>
                SIN CONEXIÓN · REINTENTAR
              </AppText>
            </Pressable>
          )}
        </View> : null}
        {error && errorFrom === 'email' ? <AuthErrorBox message={error} /> : null}

        <AuthButton
          label="CREAR CUENTA"
          onPress={() => void handleSignUp()}
          loading={loading}
          disabled={!inviteCode || !firstName || !lastName || !email || !password}
          fullWidth
          style={styles.cta}
        />

        <AppText variant="body12" color={authColors.textTertiary} align="center" style={styles.terms}>
          Al crear tu cuenta, con tu email o con Google o Apple, aceptás nuestros{' '}
          <AppText
            variant="body12"
            color={authColors.textTertiary}
            style={styles.termsLink}
            onPress={openTermsAndConditions}
            suppressHighlighting
          >
            términos y condiciones
          </AppText>
          .
        </AppText>

        {editingCode ? null : (
          <Pressable onPress={() => setEditingCode(true)} style={styles.haveCode} accessibilityRole="button">
            <AppText variant="body13" color={authColors.textTertiary}>Tengo un código de invitación</AppText>
          </Pressable>
        )}

        <Pressable
          onPress={goToLogin}
          style={styles.footer}
          accessibilityRole="button"
        >
          <AppText variant="caps11" color={authColors.textSecondary}>
            ¿YA TENÉS CUENTA?{' '}
            <AppText variant="caps11" color="#C1ED00">
              INICIÁ SESIÓN
            </AppText>
          </AppText>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex:    { flex: 1, backgroundColor: authColors.background },
  content: { paddingHorizontal: spacing.xl },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.xl,
  },
  backBtn: { borderColor: authColors.border, flexShrink: 0 },
  title:   { flex: 1, letterSpacing: -0.5 },

  codeBlock: { marginBottom: spacing.md },
  codeField: { marginBottom: spacing.xs },

  tooltipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.sm,
  },

  field:  { marginBottom: spacing.md },
  cta:    { marginTop: spacing.xs },
  terms:  { marginTop: spacing.md, lineHeight: 16 },
  termsLink: { textDecorationLine: 'underline' },
  socialError: { marginTop: spacing.sm },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
    marginBottom: spacing.lg,
  },
  divider:     { flex: 1, height: 1, backgroundColor: authColors.border },
  haveCode:    { alignItems: 'center', justifyContent: 'center', minHeight: 44, marginTop: spacing.md },
  footer:      { alignItems: 'center', minHeight: 44, justifyContent: 'center' },
});
