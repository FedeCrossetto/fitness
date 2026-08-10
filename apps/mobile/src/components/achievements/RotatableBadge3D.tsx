import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, StyleSheet, View } from 'react-native';
import { TrophyBadge } from './TrophyBadge';
import type { Ionicons } from '@expo/vector-icons';

interface RotatableBadge3DProps {
  size?: number;
  icon?: keyof typeof Ionicons.glyphMap;
  locked?: boolean;
}

/**
 * Objeto "3D" que se gira con el dedo: no hay motor 3D real, pero simula un
 * sólido girando con perspectiva + rotateY, una cara trasera que aparece al
 * pasar los 90°, y una sombra de iluminación que se mueve con el ángulo.
 * Sin tocarlo, gira solo despacio para invitar a interactuar.
 */
export function RotatableBadge3D({ size = 180, icon = 'trophy', locked = false }: RotatableBadge3DProps): React.JSX.Element {
  const rotation = useRef(new Animated.Value(0)).current; // grados, sin límite
  const idleLoop = useRef<Animated.CompositeAnimation | null>(null);
  const dragBase = useRef(0);
  const currentDeg = useRef(0);

  const startIdle = () => {
    idleLoop.current?.stop();
    const from = currentDeg.current;
    rotation.setValue(from);
    const loop = Animated.loop(
      Animated.timing(rotation, {
        toValue: from + 360,
        duration: 7000,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    idleLoop.current = loop;
    loop.start();
  };

  useEffect(() => {
    const id = rotation.addListener(({ value }) => {
      currentDeg.current = value;
    });
    startIdle();
    return () => {
      rotation.removeListener(id);
      idleLoop.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: () => {
          idleLoop.current?.stop();
          dragBase.current = currentDeg.current;
          rotation.setValue(dragBase.current);
        },
        onPanResponderMove: (_evt, gesture) => {
          rotation.setValue(dragBase.current + gesture.dx * 0.6);
        },
        onPanResponderRelease: () => {
          startIdle();
        },
        onPanResponderTerminate: () => {
          startIdle();
        },
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const rotateY = rotation.interpolate({
    inputRange: [-360, 0, 360],
    outputRange: ['-360deg', '0deg', '360deg'],
  });

  // La cara "trasera" (misma insignia, más apagada) cross-fadea adentro
  // cuando el ángulo pasa los 90°/270° — sin esto, un plano rotado se ve
  // hueco de canto en vez de sólido.
  const frontOpacity = rotation.interpolate({
    inputRange: [-270, -180, -90, 0, 90, 180, 270],
    outputRange: [0, 1, 0, 1, 0, 1, 0],
  });
  const backOpacity = rotation.interpolate({
    inputRange: [-270, -180, -90, 0, 90, 180, 270],
    outputRange: [1, 0, 1, 0, 1, 0, 1],
  });
  // Sombreado: se oscurece cerca del canto (90°/270°) simulando la luz
  // rasante sobre una superficie curva.
  const edgeShade = rotation.interpolate({
    inputRange: [-180, -90, 0, 90, 180],
    outputRange: [0.55, 0, 0.55, 0, 0.55],
  });
  const scaleX = rotation.interpolate({
    inputRange: [-180, -90, 0, 90, 180],
    outputRange: [1, 0.35, 1, 0.35, 1],
  });

  return (
    <View style={[styles.stage, { width: size * 1.4, height: size * 1.4 }]} {...panResponder.panHandlers}>
      <Animated.View
        style={{
          width: size,
          height: size,
          transform: [{ perspective: 900 }, { rotateY }, { scaleX }],
        }}
      >
        <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: frontOpacity }]}>
          <TrophyBadge size={size} icon={icon} locked={locked} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: backOpacity }]}>
          <TrophyBadge size={size} icon={icon} locked />
        </Animated.View>
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            { borderRadius: size / 2, backgroundColor: '#000', opacity: edgeShade },
          ]}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  stage: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
