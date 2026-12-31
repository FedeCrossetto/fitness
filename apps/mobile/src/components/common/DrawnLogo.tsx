import React, { useEffect } from 'react';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, G, LinearGradient, Path, Stop } from 'react-native-svg';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const WIDTH = 210;
const HEIGHT = 303.2;
export const DRAW_MS = 1700;

type Edge = readonly [number, number, number, number];
interface Fold { from: Edge; to: Edge; start: number; end: number; fill: string }

/**
 * La R es una cinta plegada. Cada tramo va de un borde al otro y se dibuja en el orden en que la
 * recorrería la mano: pie, tallo, las dos caras de arriba, la vuelta por atrás y la pierna.
 * `start` y `end` son su parte del recorrido, según el largo.
 */
const FOOT: Fold = { from: [0, 269.65, 58, 303.14], to: [0, 211.65, 58, 245.14], start: 0, end: 0.08, fill: 'orange' };
const STEM: Fold = { from: [0, 203.65, 58, 237.14], to: [0, 60.62, 58, 94.11], start: 0.08, end: 0.26, fill: 'stem' };
const BACK: Fold = { from: [0, 60.62, 0, 127.62], to: [105, 0, 105, 67], start: 0.26, end: 0.42, fill: 'shade' };
const TOP: Fold = { from: [105, 0, 105, 67], to: [210, 60.62, 210, 127.62], start: 0.42, end: 0.58, fill: 'lime' };
const TURN: Fold = { from: [210, 60.62, 210, 127.62], to: [66, 143.76, 66, 210.76], start: 0.58, end: 0.79, fill: 'shade' };
const LEG: Fold = { from: [66, 143.76, 66, 210.76], to: [210, 226.9, 210, 293.9], start: 0.79, end: 1, fill: 'cyan' };
/** De atrás hacia adelante. */
const FOLDS = [BACK, TURN, TOP, STEM, LEG, FOOT];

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
  return <AnimatedPath animatedProps={animatedProps} fill={`url(#${fold.fill})`} />;
}

/** El logo de Reset dibujándose solo, una vez. Debajo queda la silueta, muy tenue. */
export function DrawnLogo({ height }: { height: number }): React.JSX.Element {
  const drawn = useSharedValue(0);
  useEffect(() => {
    drawn.set(withTiming(1, { duration: DRAW_MS, easing: Easing.bezier(0.45, 0.05, 0.25, 1) }));
  }, [drawn]);

  return (
    <Svg width={(height * WIDTH) / HEIGHT} height={height} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} accessibilityLabel="Reset">
      <Defs>
        <LinearGradient id="lime" gradientUnits="userSpaceOnUse" x1="105" y1="0" x2="210" y2="127"><Stop offset="0" stopColor="#C5F500" /><Stop offset="1" stopColor="#C5F500" /></LinearGradient>
        <LinearGradient id="shade" gradientUnits="userSpaceOnUse" x1="0" y1="180" x2="180" y2="20"><Stop offset="0" stopColor="#7FA600" /><Stop offset="1" stopColor="#A3CF00" /></LinearGradient>
        <LinearGradient id="stem" gradientUnits="userSpaceOnUse" x1="0" y1="122" x2="0" y2="237"><Stop offset="0" stopColor="#C5F500" /><Stop offset="1" stopColor="#EBFF9E" /></LinearGradient>
        <LinearGradient id="cyan" gradientUnits="userSpaceOnUse" x1="116" y1="196" x2="210" y2="294"><Stop offset="0" stopColor="#00DFFF" /><Stop offset="1" stopColor="#B4F4FF" /></LinearGradient>
        <LinearGradient id="orange" gradientUnits="userSpaceOnUse" x1="0" y1="212" x2="0" y2="303"><Stop offset="0" stopColor="#FF6B47" /><Stop offset="1" stopColor="#FFB49F" /></LinearGradient>
      </Defs>
      <G opacity={0.1}>{FOLDS.map((fold) => <Path key={fold.start} d={outline(fold, 1)} fill="#fff" />)}</G>
      {FOLDS.map((fold) => <DrawnFold key={fold.start} fold={fold} drawn={drawn} />)}
    </Svg>
  );
}
