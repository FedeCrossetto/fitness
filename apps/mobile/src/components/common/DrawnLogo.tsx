import React, { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { G, Path } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const WIDTH = 210;
const HEIGHT = 303.2;
export const DRAW_MS = 1700;

type Edge = readonly [number, number, number, number];
interface Fold { from: Edge; to: Edge; start: number; end: number; fill: string }

/** Dos tonos planos: la cara iluminada y la que queda en sombra. */
const LIT = '#F4F5F7';
const SHADE = '#C7C7C7';

/**
 * La R es una sola cinta plegada. Cada tramo va de un borde al otro y se dibuja en el orden en que
 * la recorrería la mano: el tallo hacia arriba, las dos caras de arriba, la vuelta por atrás y la
 * pierna. `start` y `end` son su parte del recorrido, según el largo.
 */
const STEM: Fold = { from: [0, 269.65, 58, 303.14], to: [0, 60.62, 58, 94.11], start: 0, end: 0.27, fill: LIT };
const BACK: Fold = { from: [0, 60.62, 0, 127.62], to: [105, 0, 105, 67], start: 0.27, end: 0.43, fill: SHADE };
const TOP: Fold = { from: [105, 0, 105, 67], to: [210, 60.62, 210, 127.62], start: 0.43, end: 0.59, fill: LIT };
const TURN: Fold = { from: [210, 60.62, 210, 127.62], to: [66, 143.76, 66, 210.76], start: 0.59, end: 0.79, fill: SHADE };
const LEG: Fold = { from: [66, 143.76, 66, 210.76], to: [210, 226.9, 210, 293.9], start: 0.79, end: 1, fill: LIT };
/** De atrás hacia adelante. */
const FOLDS = [BACK, TURN, TOP, STEM, LEG];

function outline({ from: a, to: b }: Fold, part: number): string {
  'worklet';
  const at = (i: number) => a[i]! + (b[i]! - a[i]!) * part;
  return `M${a[0]} ${a[1]}L${at(0)} ${at(1)}L${at(2)} ${at(3)}L${a[2]} ${a[3]}Z`;
}

function DrawnFold({ fold, drawn }: { fold: Fold; drawn: SharedValue<number> }): React.JSX.Element {
  const animatedProps = useAnimatedProps(() => {
    const part = Math.min(1, Math.max(0, (drawn.value - fold.start) / (fold.end - fold.start)));
    return { d: outline(fold, part), opacity: part > 0 ? 1 : 0 };
  });
  return <AnimatedPath animatedProps={animatedProps} fill={fold.fill} />;
}

/** El logo de Reset dibujándose solo, una vez. Debajo queda la silueta, muy tenue. */
export function DrawnLogo({ height, still = false }: { height: number; still?: boolean }): React.JSX.Element {
  const drawn = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    drawn.set(withTiming(1, { duration: DRAW_MS, easing: Easing.bezier(0.45, 0.05, 0.25, 1) }));
  }, [drawn, still]);

  return (
    <Svg width={(height * WIDTH) / HEIGHT} height={height} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} accessibilityLabel="Reset">
      <G opacity={0.1}>{FOLDS.map((fold) => <Path key={fold.start} d={outline(fold, 1)} fill="#fff" />)}</G>
      {FOLDS.map((fold) => <DrawnFold key={fold.start} fold={fold} drawn={drawn} />)}
    </Svg>
  );
}
