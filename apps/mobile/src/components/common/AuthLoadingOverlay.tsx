import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { DRAW_MS, DrawnLogo } from './DrawnLogo';

/** Mismo tamaño y fondo que el arranque nativo (app.json), para que no salte. */
const LOGO_HEIGHT = 115;
const SPLASH_BG = '#0C0C0C';
/** Lo que queda quieta la R ya dibujada antes de seguir. */
const HOLD_MS = 600;

/**
 * Pantalla completa de carga (arranque, ingreso, resolución de la sesión): la R se dibuja sola.
 * Si la carga sigue, respira apenas. `onDrawn` avisa cuando terminó de dibujarse y se llegó a ver.
 * `still` deja solo la silueta: es lo que hay debajo del arranque nativo, que la tapa.
 */
export function AuthLoadingOverlay({ onDrawn, still = false }: { onDrawn?: () => void; still?: boolean }): React.JSX.Element {
  const [drawn, setDrawn] = useState(false);
  const breath = useSharedValue(1);

  useEffect(() => {
    if (still) return;
    breath.set(withDelay(DRAW_MS + HOLD_MS, withRepeat(withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true)));
    const timer = setTimeout(() => setDrawn(true), DRAW_MS + HOLD_MS);
    return () => clearTimeout(timer);
  }, [breath, still]);
  useEffect(() => { if (drawn) onDrawn?.(); }, [drawn, onDrawn]);

  const style = useAnimatedStyle(() => ({ opacity: breath.value }));
  return (
    <View style={styles.root}>
      <Animated.View style={style}><DrawnLogo height={LOGO_HEIGHT} still={still} /></Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: SPLASH_BG },
});
