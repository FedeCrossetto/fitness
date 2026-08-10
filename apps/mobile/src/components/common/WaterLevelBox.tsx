import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { Accelerometer } from 'expo-sensors';
import { radius, spacing } from '../../theme';

function withAlpha(hex: string, alpha: number): string {
  const h = hex.replace('#', '');
  const r = Number.parseInt(h.slice(0, 2), 16);
  const g = Number.parseInt(h.slice(2, 4), 16);
  const b = Number.parseInt(h.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Mezcla el color con negro para simular profundidad (pct 0..1). */
function darken(hex: string, pct: number, alpha: number): string {
  const h = hex.replace('#', '');
  const r = Math.round(Number.parseInt(h.slice(0, 2), 16) * (1 - pct));
  const g = Math.round(Number.parseInt(h.slice(2, 4), 16) * (1 - pct));
  const b = Math.round(Number.parseInt(h.slice(4, 6), 16) * (1 - pct));
  return `rgba(${r},${g},${b},${alpha})`;
}

function wavePath(w: number, h: number, amplitude: number, freq: number): string {
  let d = `M 0 ${h}`;
  for (let x = 0; x <= w; x += 2) {
    const y = amplitude * Math.sin((x / w) * freq * Math.PI * 2);
    d += ` L ${x} ${y + amplitude}`;
  }
  d += ` L ${w} ${h} Z`;
  return d;
}

/** Olas animadas ancladas al tope del cuerpo de agua; `energy` escala su amplitud. */
function Waves({ width, color, energy }: { width: number; color: string; energy: Animated.Value }): React.JSX.Element {
  const phase1 = useRef(new Animated.Value(0)).current;
  const phase2 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const a1 = Animated.loop(
      Animated.timing(phase1, { toValue: 1, duration: 3000, easing: Easing.linear, useNativeDriver: true })
    );
    const a2 = Animated.loop(
      Animated.timing(phase2, { toValue: 1, duration: 4300, easing: Easing.linear, useNativeDriver: true })
    );
    a1.start();
    a2.start();
    return () => {
      a1.stop();
      a2.stop();
    };
  }, [phase1, phase2]);

  const waveH = 22;
  const tx1 = phase1.interpolate({ inputRange: [0, 1], outputRange: [0, -width] });
  const tx2 = phase2.interpolate({ inputRange: [0, 1], outputRange: [-width * 0.5, width * 0.5] });
  const path1 = wavePath(width * 2, waveH, 7, 2);
  const path2 = wavePath(width * 2, waveH, 5, 2.5);

  return (
    <>
      <Animated.View
        style={{
          position: 'absolute',
          top: -waveH + 4,
          left: 0,
          width: width * 2,
          height: waveH,
          transform: [{ translateX: tx1 }, { scaleY: energy }],
        }}
      >
        <Svg width={width * 2} height={waveH}>
          <Path d={path1} fill={withAlpha(color, 0.3)} />
        </Svg>
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          top: -waveH + 9,
          left: 0,
          width: width * 2,
          height: waveH,
          transform: [{ translateX: tx2 }, { scaleY: energy }],
        }}
      >
        <Svg width={width * 2} height={waveH}>
          <Path d={path2} fill={withAlpha(color, 0.18)} />
        </Svg>
      </Animated.View>
    </>
  );
}

/** Burbuja que sube en loop con deriva lateral y fade. */
function Bubble({
  size,
  left,
  height,
  duration,
  delay,
  color,
}: {
  size: number;
  left: number;
  height: number;
  duration: number;
  delay: number;
  color: string;
}): React.JSX.Element {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(t, { toValue: 1, duration, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [t, duration, delay]);

  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [0, -height] });
  const translateX = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, size * 1.2, 0] });
  const opacity = t.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 0.7, 0.5, 0] });

  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        bottom: 0,
        left,
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1,
        borderColor: withAlpha(color, 0.8),
        backgroundColor: 'rgba(255,255,255,0.12)',
        opacity,
        transform: [{ translateY }, { translateX }],
      }}
    />
  );
}

interface WaterLevelBoxProps {
  progress: number;
  width: number;
  height: number;
  color: string;
  surfaceColor: string;
  /** Radio del contenedor; con width/2 (y width === height) queda circular. */
  borderRadius?: number;
  /** Física de líquido: péndulo amortiguado con el acelerómetro; salpica al agitar. */
  interactive?: boolean;
  children?: React.ReactNode;
}

export function WaterLevelBox({
  progress,
  width,
  height,
  color,
  surfaceColor,
  borderRadius,
  interactive = false,
  children,
}: WaterLevelBoxProps): React.JSX.Element {
  // Ángulo de la superficie (rad) y energía de oleaje, alimentados por la simulación.
  const tilt = useRef(new Animated.Value(0)).current;
  const energy = useRef(new Animated.Value(1)).current;

  const clamped = Math.min(progress, 1);
  const fillH = Math.max(height * clamped, 0);

  // Nivel animado: el agua sube/baja con resorte en vez de saltar entre renders.
  const levelAnim = useRef(new Animated.Value(fillH)).current;
  useEffect(() => {
    Animated.spring(levelAnim, {
      toValue: fillH,
      useNativeDriver: true,
      damping: 14,
      stiffness: 110,
      mass: 0.8,
    }).start();
  }, [fillH, levelAnim]);

  useEffect(() => {
    if (!interactive) return;

    // Simulación física: resorte angular amortiguado hacia la "horizontal real"
    // (contra-rotación del tilt del teléfono), con impulsos por sacudidas.
    let theta = 0; // ángulo actual de la superficie
    let omega = 0; // velocidad angular
    let target = 0; // hacia dónde apunta la gravedad
    let smoothEnergy = 1;
    let prevX = 0;

    Accelerometer.setUpdateInterval(50);
    const sub = Accelerometer.addListener(({ x, y, z }) => {
      target = -Math.max(-0.6, Math.min(0.6, Math.atan2(x, Math.max(Math.abs(y), 0.25))));
      // Jerk lateral (cambio brusco de aceleración) = impulso angular, como
      // cuando sacudís un vaso: el agua recibe la energía y sigue oscilando.
      const jerk = x - prevX;
      prevX = x;
      if (Math.abs(jerk) > 0.18) {
        omega += Math.max(-3, Math.min(3, jerk * 3.2));
      }
      // Sacudida fuerte en cualquier eje también inyecta energía.
      const magnitude = Math.sqrt(x * x + y * y + z * z);
      if (Math.abs(magnitude - 1) > 0.9) {
        omega += (Math.random() > 0.5 ? 1 : -1) * 0.9;
      }
    });

    const DT = 1 / 30;
    const STIFFNESS = 16; // qué tan rápido busca la horizontal
    const DAMPING = 2.4; // fricción del líquido (menos = oscila más tiempo)
    const loop = setInterval(() => {
      const acc = -STIFFNESS * (theta - target) - DAMPING * omega;
      omega += acc * DT;
      theta += omega * DT;
      // Clamp duro para nunca mostrar los bordes del cuerpo de agua.
      theta = Math.max(-0.7, Math.min(0.7, theta));
      tilt.setValue(theta);

      // La amplitud de las olas sigue la energía del movimiento, suavizada.
      const targetEnergy = 1 + Math.min(2.2, Math.abs(omega) * 2.4);
      smoothEnergy += (targetEnergy - smoothEnergy) * 0.18;
      energy.setValue(smoothEnergy);
    }, 1000 / 30);

    return () => {
      sub.remove();
      clearInterval(loop);
      tilt.setValue(0);
      energy.setValue(1);
    };
  }, [interactive, tilt, energy]);

  // El cuerpo de agua es más grande que la caja para que al rotar no se vean bordes.
  const bodyW = width * 2.4;
  const bodyH = height * 2.4;
  // Recipiente real: la superficie solo puede inclinarse si queda aire. Cuanto más
  // lleno, menos se mueve; lleno del todo, el agua no tiene adónde ir.
  // Animado (no por render) para que los ticks rápidos no recreen nodos y parpadee.
  const airFactor = Math.min(1, Math.max(0, (1 - clamped) * 4));
  const airAnim = useRef(new Animated.Value(airFactor)).current;
  useEffect(() => {
    Animated.timing(airAnim, { toValue: airFactor, duration: 180, useNativeDriver: true }).start();
  }, [airFactor, airAnim]);

  const rotate = useMemo(
    () =>
      Animated.multiply(tilt, airAnim).interpolate({
        inputRange: [-1, 1],
        outputRange: ['-57.3deg', '57.3deg'],
      }),
    [tilt, airAnim]
  );

  // Siempre montado (desmontarlo al llegar a 0 causaba un flicker): con poca agua
  // se desvanece por opacidad, siguiendo el mismo nivel animado.
  const bodyOpacity = useMemo(
    () => levelAnim.interpolate({ inputRange: [0, 10], outputRange: [0, 1], extrapolate: 'clamp' }),
    [levelAnim]
  );
  const negLevel = useMemo(() => Animated.multiply(levelAnim, -1), [levelAnim]);

  return (
    <View style={[styles.box, { width, height, backgroundColor: surfaceColor }, borderRadius !== undefined && { borderRadius }]}>
      {
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: width / 2 - bodyW / 2,
            // La superficie arranca en el piso de la caja y sube con el nivel animado.
            top: height,
            width: bodyW,
            height: bodyH,
            opacity: bodyOpacity,
            transform: [
              { translateY: negLevel },
              // Pivot en el borde superior (la superficie del agua), no en el centro.
              { translateY: -bodyH / 2 },
              { rotate },
              { translateY: bodyH / 2 },
            ],
          }}
        >
          {/* Cuerpo de agua con profundidad: claro en la superficie, oscuro al fondo */}
          <LinearGradient
            colors={[withAlpha(color, 0.5), darken(color, 0.35, 0.6), darken(color, 0.7, 0.75)]}
            locations={[0, 0.4, 1]}
            style={StyleSheet.absoluteFillObject}
          />
          {/* Superficie y olas se desvanecen cuando no queda aire (recipiente colmado) */}
          <Animated.View style={{ width: '100%', height: 0, opacity: airAnim }}>
            <View style={styles.surfaceHighlight} />
            <Waves width={bodyW} color={color} energy={energy} />
          </Animated.View>
        </Animated.View>
      }

      {/* Burbujas subiendo dentro del agua (solo con agua suficiente) */}
      {interactive && fillH >= 40 ? (
        <View style={[styles.bubbleLayer, { height: fillH - 8 }]} pointerEvents="none">
          <Bubble size={7} left={width * 0.24} height={fillH - 16} duration={2600} delay={0} color={color} />
          <Bubble size={5} left={width * 0.52} height={fillH - 20} duration={3400} delay={900} color={color} />
          <Bubble size={9} left={width * 0.72} height={fillH - 14} duration={2900} delay={1700} color={color} />
        </View>
      ) : null}
      {!interactive && fillH >= 40 ? (
        <>
          <View style={[styles.bubble1, { backgroundColor: withAlpha(color, 0.4) }]} />
          <View style={[styles.bubble2, { backgroundColor: withAlpha(color, 0.6) }]} />
        </>
      ) : null}

      <View style={styles.content} pointerEvents="none">
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  content: {
    alignItems: 'center',
    zIndex: 2,
  },
  surfaceHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  bubbleLayer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    overflow: 'hidden',
  },
  bubble1: {
    position: 'absolute',
    top: '25%',
    left: '22%',
    width: 8,
    height: 8,
    borderRadius: spacing.xxs,
  },
  bubble2: {
    position: 'absolute',
    top: '40%',
    left: '35%',
    width: 4,
    height: 4,
    borderRadius: 2,
  },
});
