import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  buildExercise3dConfig,
  buildZones3dConfig,
  type Exercise3dConfig,
  type Exercise3dModel,
  type Exercise3dSex,
  type WorkedZoneEntry,
} from '@reset-fitness/shared';
import { EXERCISE_3D_EMBED_HTML } from '../../generated/exercise3dEmbed';
import { exerciseImage } from '../../lib/exerciseImage';
import { exercise3dFiles } from '../../services/exercise3dFiles';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { useBodySex } from '../../hooks/useBodySex';

const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';

interface Viewer3DProps {
  config: Exercise3dConfig;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
  interactive?: boolean;
  /** Lo que se ve hasta que carga el modelo. */
  placeholder?: React.ReactNode;
  /** true mientras se gira o se acerca el modelo: la pantalla de afuera no tiene que desplazarse. */
  onTouch?: (touching: boolean) => void;
}

function Viewer3D({ config, onError, style, interactive = true, placeholder, onTouch }: Viewer3DProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [ready, setReady] = useState(false);
  const [files, setFiles] = useState<Record<string, string> | null>(null);
  const { data, id, sex } = config;
  useEffect(() => {
    let live = true;
    void exercise3dFiles({ data, id, sex }).then((value) => { if (live) setFiles(value); });
    return () => { live = false; };
  }, [data, id, sex]);

  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  const html = useMemo(
    () => (files ? EXERCISE_3D_EMBED_HTML.replace('<!--CONFIG-->', () => `<script>window.__EXERCISE_3D__=${json};window.__EXERCISE_3D_FILES__=${JSON.stringify(files)}</script>`) : null),
    [json, files],
  );

  const onMessage = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data) as { type: 'ready' | 'error' } | { type: 'turn'; on: boolean };
    if (message.type === 'ready') setReady(true);
    else if (message.type === 'turn') onTouch?.(message.on);
    else onError();
  };

  return (
    <View
      style={[styles.wrap, style]}
      pointerEvents={interactive ? 'auto' : 'none'}
      onTouchEnd={() => onTouch?.(false)}
      onTouchCancel={() => onTouch?.(false)}
    >
      {html ? (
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
      ) : null}
      {ready ? null : (
        <View style={styles.loading} pointerEvents="none">
          {placeholder ?? <ActivityIndicator color={colors.text.secondary} />}
        </View>
      )}
    </View>
  );
}

/** Mientras carga: la miniatura del ejercicio, igual que en la lista. */
export function Exercise3DLoading({ thumbnail }: { thumbnail?: string | null }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.waiting}>
      {thumbnail?.includes('/talktofit/') ? <Image source={exerciseImage(thumbnail)} style={styles.thumb} contentFit="cover" /> : null}
      <ActivityIndicator color={colors.text.secondary} />
    </View>
  );
}

function useViewerOptions() {
  const { colors } = useTheme();
  const { language } = useTranslation();
  return {
    supabaseUrl: SUPABASE_URL,
    language,
    theme: {
      text: colors.text.primary,
      muted: colors.text.tertiary,
      surface: colors.surface.base,
      accent: colors.primary.default,
      onAccent: colors.primary.onText,
    },
  };
}

interface Exercise3DViewProps {
  model: Exercise3dModel;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
  /** false: solo el modelo; los toques pasan al contenedor. */
  controls?: boolean;
  thumbnail?: string | null;
  onTouch?: (touching: boolean) => void;
}

/** Modelo 3D del ejercicio (TalktoFit): se gira con el dedo y muestra los errores comunes. */
export function Exercise3DView({ model, onError, style, controls = true, thumbnail, onTouch }: Exercise3DViewProps): React.JSX.Element {
  const options = useViewerOptions();
  const sex = useBodySex();
  return <Viewer3D key={`${model.id}-${sex}`} config={buildExercise3dConfig(model, { ...options, controls, sex })} onError={onError} style={style} interactive={controls} placeholder={<Exercise3DLoading thumbnail={thumbnail} />} onTouch={onTouch} />;
}

/** El mismo cuerpo de los ejercicios con las zonas trabajadas pintadas. Se gira, se acerca y con doble toque vuelve al inicio. */
export function BodyZones3DView({ zones, sex, ...props }: {
  zones: WorkedZoneEntry[];
  sex: Exercise3dSex;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
  placeholder?: React.ReactNode;
  onTouch?: (touching: boolean) => void;
}): React.JSX.Element {
  const options = useViewerOptions();
  return <Viewer3D key={sex} config={buildZones3dConfig(zones, { ...options, sex })} {...props} />;
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    wrap: { borderRadius: radius.lg, backgroundColor: colors.surface.elevated, overflow: 'hidden' },
    web: { flex: 1, backgroundColor: 'transparent' },
    waiting: { alignItems: 'center', gap: spacing.md },
    thumb: { width: 132, height: 132, borderRadius: 66 },
    loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  });
