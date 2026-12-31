import React from 'react';
import { ActivityIndicator, StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTabReloading } from '../../lib/tabReselect';
import { radius, useTheme } from '../../theme';

/** Indicador de que se está actualizando la pestaña. Flota arriba de todo: no corre el contenido. */
export function TabReloading(): React.JSX.Element | null {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reloading = useTabReloading((s) => s.reloading);
  if (!reloading) return null;
  return (
    <Animated.View
      pointerEvents="none"
      entering={FadeInUp.duration(180)}
      exiting={FadeOutUp.duration(180)}
      style={[styles.pill, { top: insets.top + 62, backgroundColor: colors.surface.elevated }]}
    >
      <ActivityIndicator color={colors.primary.default} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', alignSelf: 'center', width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', boxShadow: '0 4px 16px rgba(0,0,0,0.35)' },
});
