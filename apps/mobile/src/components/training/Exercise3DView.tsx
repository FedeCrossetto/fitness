import React, { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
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
import { Colors, radius, useTheme, useThemedStyles } from '../../theme';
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
  /** true mientras hay un dedo sobre el modelo: la pantalla de afuera no tiene que desplazarse. */
  onTouch?: (touching: boolean) => void;
}

function Viewer3D({ config, onError, style, interactive = true, placeholder, onTouch }: Viewer3DProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const [ready, setReady] = useState(false);
  const json = JSON.stringify(config).replace(/</g, '\\u003c');
  const html = useMemo(() => EXERCISE_3D_EMBED_HTML.replace('<!--CONFIG-->', () => `<script>window.__EXERCISE_3D__=${json}</script>`), [json]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = JSON.parse(event.nativeEvent.data) as { type: 'ready' | 'error' };
    if (message.type === 'ready') setReady(true);
    else onError();
  };

  return (
    <View
      style={[styles.wrap, style]}
      pointerEvents={interactive ? 'auto' : 'none'}
      onTouchStart={() => onTouch?.(true)}
      onTouchEnd={() => onTouch?.(false)}
      onTouchCancel={() => onTouch?.(false)}
    >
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
          {placeholder ?? <ActivityIndicator color={colors.text.secondary} />}
        </View>
      )}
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
  onTouch?: (touching: boolean) => void;
}

/** Modelo 3D del ejercicio (TalktoFit): se gira con el dedo y muestra los errores comunes. */
export function Exercise3DView({ model, onError, style, controls = true, onTouch }: Exercise3DViewProps): React.JSX.Element {
  const options = useViewerOptions();
  const sex = useBodySex();
  return <Viewer3D config={buildExercise3dConfig(model, { ...options, controls, sex })} onError={onError} style={style} interactive={controls} onTouch={onTouch} />;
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
  return <Viewer3D config={buildZones3dConfig(zones, { ...options, sex })} {...props} />;
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    wrap: { borderRadius: radius.lg, backgroundColor: colors.surface.elevated, overflow: 'hidden' },
    web: { flex: 1, backgroundColor: 'transparent' },
    loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  });
