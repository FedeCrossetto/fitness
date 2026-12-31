import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

interface SpriteSheetProps {
  source: number;
  size: number;
  /** Cuadros por lado de la planilla. */
  grid: number;
  /** Cuadro a mostrar; fuera de rango no se ve nada. */
  frame: SharedValue<number>;
  onLoad?: () => void;
}

/** Muestra un cuadro de una planilla de imágenes 3D. Se mueve en el hilo de la interfaz. */
export function SpriteSheet({ source, size, grid, frame, onLoad }: SpriteSheetProps): React.JSX.Element {
  const sheet = useAnimatedStyle(() => {
    const at = Math.round(frame.value);
    const shown = at >= 0 && at < grid * grid;
    return { opacity: shown ? 1 : 0, transform: [{ translateX: shown ? -(at % grid) * size : 0 }, { translateY: shown ? -Math.floor(at / grid) * size : 0 }] };
  });
  return (
    <View pointerEvents="none" style={[styles.window, { width: size, height: size }]}>
      <Animated.View style={[{ width: size * grid, height: size * grid }, sheet]}>
        <Image source={source} style={StyleSheet.absoluteFill} contentFit="fill" onLoad={onLoad} accessible={false} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ window: { overflow: 'hidden' } });
