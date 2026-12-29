import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from '../../lib/speech';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { illustrations, layout, radius, shadows, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { AppText, Button, ErrorState, IconButton, Input } from '../../components/common';
import { useAppActive } from '../../hooks/useAppActive';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { NutritionStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<NutritionStackParamList, 'VoiceLog'>;

/** blocked = ya dijo que no: solo se cambia en los ajustes del teléfono. */
type PermissionStatus = 'pending' | 'granted' | 'denied' | 'blocked';

const KCAL_REGEX = /(?:\b(?:con|de|unas|son)\s+)?(\d+)\s*(?:kcal|calorías|calorias)/i;

/** "milanesa con puré, 600 calorías" → "Milanesa con puré" y 600. */
function readTranscript(text: string): { name: string; kcal: number } {
  const name = text.replace(KCAL_REGEX, '').replace(/[\s,.;]+$/, '').trim().slice(0, 80);
  return { name: name.charAt(0).toUpperCase() + name.slice(1), kcal: Number(KCAL_REGEX.exec(text)?.[1] ?? 0) };
}

export function VoiceLogScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const { mealType } = route.params;

  const [permission, setPermission] = useState<PermissionStatus>('pending');
  const [supported] = useState(() => {
    try {
      return ExpoSpeechRecognitionModule.isRecognitionAvailable();
    } catch {
      return false;
    }
  });
  const [recording, setRecording] = useState(false);
  const [finished, setFinished] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);

  const pulse = useSharedValue(1);

  const askPermission = useCallback(() => {
    ExpoSpeechRecognitionModule.requestPermissionsAsync()
      .then((res) => setPermission(res.granted ? 'granted' : res.canAskAgain ? 'denied' : 'blocked'))
      .catch(() => setPermission('denied'));
  }, []);
  useEffect(askPermission, [askPermission]);
  // Al volver de los ajustes del teléfono puede haberlo habilitado.
  useAppActive(() => { if (permission === 'blocked') askPermission(); });

  useEffect(() => {
    if (recording) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.15, { duration: 550 }), withTiming(1, { duration: 550 })),
        -1
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 200 });
    }
  }, [recording, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  useSpeechRecognitionEvent('result', (event) => {
    const text = event.results[0]?.transcript ?? '';
    if (text) setTranscript(text);
  });

  useSpeechRecognitionEvent('end', () => {
    setRecording(false);
    setFinished(true);
  });

  useSpeechRecognitionEvent('error', (event) => {
    setRecording(false);
    if (event.error === 'aborted') return;
    if (event.error === 'not-allowed') {
      setPermission('denied');
      return;
    }
    setError(
      event.error === 'no-speech' || event.error === 'speech-timeout'
        ? t.nutrition.voice_nothing
        : t.nutrition.voice_error
    );
  });

  const startRecording = () => {
    setError(null);
    setFinished(false);
    setTranscript('');
    setRecording(true);
    ExpoSpeechRecognitionModule.start({ lang: language === 'en' ? 'en-US' : 'es-AR', interimResults: true });
  };

  const stopRecording = () => {
    ExpoSpeechRecognitionModule.stop();
  };

  const dictated = readTranscript(transcript);

  const onContinue = () => {
    if (!dictated.name) {
      useUiStore.getState().showToast('error', t.nutrition.voice_name_required);
      return;
    }
    navigation.replace('FoodDetail', {
      mealType,
      entryMode: 'create',
      initialName: dictated.name,
      initialKcal: dictated.kcal || undefined,
      voiceTranscript: transcript.trim(),
    });
  };

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.xxl,
          paddingHorizontal: layout.screenPadding,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <AppText variant="h2" color={colors.text.primary}>
            {t.nutrition.voice_title}
          </AppText>
          <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.close} />
        </View>

        {permission === 'pending' ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary.text} />
            <AppText variant="body14" color={colors.text.secondary} style={styles.centerText}>
              {t.nutrition.voice_asking}
            </AppText>
          </View>
        ) : !supported ? (
          <ErrorState
            icon="mic-off-outline"
            title={t.nutrition.voice_unsupported_title}
            message={t.nutrition.voice_unsupported}
            actionLabel={t.nutrition.manual_entry}
            onRetry={() => navigation.replace('FoodDetail', { mealType, entryMode: 'create' })}
          />
        ) : permission !== 'granted' ? (
          <ErrorState
            icon="mic-outline"
            title={t.nutrition.voice_permission_title}
            message={t.nutrition.voice_permission_denied}
            actionLabel={permission === 'blocked' ? t.ui.open_settings : t.nutrition.voice_permission_allow}
            onRetry={() => (permission === 'blocked' ? void Linking.openSettings() : askPermission())}
          />
        ) : (
          <>
            <Image source={illustrations.pillarHeader.nutrition} style={styles.mascot} contentFit="contain" />
            <AppText variant="body14" color={colors.text.secondary} align="center" style={styles.instruction}>
              {recording
                ? t.nutrition.voice_listening
                : finished
                  ? t.nutrition.voice_review
                  : t.nutrition.voice_start}
            </AppText>

            <View style={styles.micArea}>
              <Animated.View style={[styles.micPulse, recording && styles.micPulseActive, pulseStyle]}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={recording ? t.nutrition.voice_stop : t.nutrition.voice_record}
                  onPress={recording ? stopRecording : startRecording}
                  style={({ pressed }) => [styles.micButton, recording && styles.micButtonActive, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={recording ? 'stop' : 'mic-outline'}
                    size={36}
                    color={recording ? colors.primary.onText : colors.primary.text}
                  />
                </Pressable>
              </Animated.View>
            </View>

            {error ? (
              <AppText variant="body13" color={colors.states.error} align="center" style={styles.errorText}>
                {error}
              </AppText>
            ) : null}

            {recording && transcript ? (
              <AppText variant="body16Medium" color={colors.text.primary} align="center" style={styles.liveTranscript}>
                “{transcript}”
              </AppText>
            ) : null}

            {finished ? (
              <>
                <Input
                  label={t.nutrition.voice_text}
                  value={transcript}
                  onChangeText={setTranscript}
                  multiline
                  placeholder={t.nutrition.voice_text_ph}
                  containerStyle={styles.transcriptInput}
                />
                <AppText variant="body12" color={colors.text.tertiary} style={styles.kcalHint}>
                  {dictated.kcal > 0
                    ? i18n(t.nutrition.voice_kcal, { n: dictated.kcal })
                    : t.nutrition.voice_no_kcal}
                </AppText>
                <Button label={t.ui.continue} onPress={onContinue} fullWidth style={styles.cta} />
                <Button
                  label={t.nutrition.voice_again}
                  variant="ghost"
                  size="md"
                  onPress={startRecording}
                  fullWidth
                  style={styles.secondaryCta}
                />
              </>
            ) : null}
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  center: { alignItems: 'center', paddingVertical: spacing.xxxl },
  centerText: { marginTop: spacing.md },
  mascot: { width: 96, height: 116, alignSelf: 'center' },
  instruction: { marginTop: spacing.md, maxWidth: 300, alignSelf: 'center' },
  micArea: { alignItems: 'center', marginTop: spacing.xxl },
  micPulse: { borderRadius: radius.pill },
  micPulseActive: { ...shadows.glow },
  micButton: {
    width: 96,
    height: 96,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.border.strong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micButtonActive: {
    backgroundColor: colors.primary.default,
    borderColor: colors.primary.default,
  },
  pressed: { opacity: 0.85 },
  errorText: { marginTop: spacing.lg },
  liveTranscript: { marginTop: spacing.xl },
  transcriptInput: { marginTop: spacing.xl },
  kcalHint: { marginTop: spacing.xs },
  cta: { marginTop: spacing.xl },
  secondaryCta: { marginTop: spacing.sm },
});
