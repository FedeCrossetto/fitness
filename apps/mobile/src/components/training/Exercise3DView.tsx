import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { buildExercise3dConfig, type Exercise3dModel } from '@reset-fitness/shared';
import { EXERCISE_3D_EMBED_HTML } from '../../generated/exercise3dEmbed';
import { Colors, radius, useTheme, useThemedStyles } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { useProgressStore } from '../../stores/progressStore';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

interface Exercise3DViewProps {
  model: Exercise3dModel;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
  /** false: solo el modelo; los toques pasan al contenedor. */
  controls?: boolean;
}

/** Modelo 3D del ejercicio (TalktoFit): se gira con el dedo y muestra los errores comunes. */
export function Exercise3DView({ model, onError, style, controls = true }: Exercise3DViewProps): React.JSX.Element {
  const { colors } = useTheme();
  const { language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const sex = useProgressStore((s) => (s.measurements[0]?.gender === 'female' ? 'female' : 'male'));
  const [ready, setReady] = useState(false);

  const html = useMemo(() => {
    const config = buildExercise3dConfig(model, {
      supabaseUrl: SUPABASE_URL,
      controls,
      sex,
      language,
      theme: {
        text: colors.text.primary,
        muted: colors.text.tertiary,
        surface: colors.surface.base,
        accent: colors.primary.default,
        onAccent: colors.primary.onText,
      },
    });
    const json = JSON.stringify(config).replace(/</g, '\\u003c');
    return EXERCISE_3D_EMBED_HTML.replace('<!--CONFIG-->', () => `<script>window.__EXERCISE_3D__=${json}</script>`);
  // `model` se arma en cada render del padre; su id alcanza para saber si cambió.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model.id, sex, language, colors, controls]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data) as { type: 'ready' | 'error' };
    if (message.type === 'ready') setReady(true);
    else onError();
  };

  return (
    <View style={[styles.wrap, style]} pointerEvents={controls ? 'auto' : 'none'}>
      <WebView
        source={{ html, baseUrl: SUPABASE_URL }}
        onMessage={onMessage}
        onError={onError}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        setSupportMultipleWindows={false}
        style={styles.web}
      />
      {ready ? null : (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color={colors.text.secondary} />
        </View>
      )}
    </View>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    wrap: { borderRadius: radius.lg, backgroundColor: colors.surface.elevated, overflow: 'hidden' },
    web: { flex: 1, backgroundColor: 'transparent' },
    loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  });
