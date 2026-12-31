import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { DRAW_MS, DrawnLogo } from './DrawnLogo';

/** Mismo tamaño y fondo que el arranque nativo (app.json), para que no salte. */
const LOGO_HEIGHT = 115;
const SPLASH_BG = '#0C0C0C';

/**
 * Pantalla completa de carga (arranque, ingreso, resolución de la sesión): la R se dibuja sola.
 * Si la carga sigue, respira apenas. `onDrawn` avisa cuando terminó de dibujarse.
 */
export function AuthLoadingOverlay({ onDrawn }: { onDrawn?: () => void }): React.JSX.Element {
  const [drawn, setDrawn] = useState(false);
  const breath = useSharedValue(1);

  useEffect(() => {
    breath.set(withDelay(DRAW_MS + 500, withRepeat(withTiming(0.45, { duration: 900, easing: Easing.inOut(Easing.ease) }), -1, true)));
    const timer = setTimeout(() => setDrawn(true), DRAW_MS + 350);
    return () => clearTimeout(timer);
  }, [breath]);
  useEffect(() => { if (drawn) onDrawn?.(); }, [drawn, onDrawn]);

  const style = useAnimatedStyle(() => ({ opacity: breath.value }));
  return (
    <View style={styles.root}>
      <Animated.View style={style}><DrawnLogo height={LOGO_HEIGHT} /></Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: SPLASH_BG },
});
