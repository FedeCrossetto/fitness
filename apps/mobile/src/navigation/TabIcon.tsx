import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

export type TabIconName = 'home' | 'training' | 'nutrition' | 'profile';

/** Cuerpo de cada ícono (se rellena al estar activo), trazos sueltos y el guion que comparten los cuatro. */
const ICONS: Record<TabIconName, { body: string[]; lines?: string[]; dash: string }> = {
  // Casa
  home: {
    body: ['M4 11.3c0-.7.3-1.4.9-1.9l5.5-4.7a2.5 2.5 0 0 1 3.2 0l5.5 4.7c.6.5.9 1.2.9 1.9v6.2a2.7 2.7 0 0 1-2.7 2.7H6.7A2.7 2.7 0 0 1 4 17.5Z'],
    dash: 'M9.8 16h4.4',
  },
  // Pesa rusa
  training: {
    body: ['M8.6 9.6a6.7 6.7 0 0 0-1.6 9.9c.4.5 1 .7 1.6.7h6.8c.6 0 1.2-.2 1.6-.7a6.7 6.7 0 0 0-1.6-9.9Z'],
    lines: ['M7.4 10.7 6.9 6.2a2.4 2.4 0 0 1 2.4-2.6h5.4a2.4 2.4 0 0 1 2.4 2.6l-.5 4.5'],
    dash: 'M9.8 15.3h4.4',
  },
  // Bowl con una hoja
  nutrition: {
    body: ['M4.7 12h14.6c.5 0 .8.4.7.9a8.2 8.2 0 0 1-4.5 6.5c-.6.3-1.2.5-1.9.5h-3.2c-.7 0-1.3-.2-1.9-.5A8.2 8.2 0 0 1 4 12.9c-.1-.5.2-.9.7-.9Z', 'M12 9c-.2-3.2 1.7-5.2 5.2-5.3C17.3 7 15.3 9 12 9Z'],
    lines: ['M12 9C11.9 7.3 10.8 6 9 5.5'],
    dash: 'M9.8 15.9h4.4',
  },
  // Persona
  profile: {
    body: ['M12 11.3a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z', 'M4.9 18.7c.4-3 3.3-4.9 7.1-4.9s6.7 1.9 7.1 4.9c.1.8-.5 1.5-1.3 1.5H6.2c-.8 0-1.4-.7-1.3-1.5Z'],
    dash: 'M9.8 17.2h4.4',
  },
};

interface TabIconProps {
  name: TabIconName;
  focused: boolean;
  color: string;
  activeColor: string;
  /** Color de la barra: con él se cala el guion sobre el relleno. */
  cutColor: string;
  size?: number;
}

/** Ícono de una pestaña. Pasa de contorno a relleno con un fundido corto, sin moverse. */
export function TabIcon({ name, focused, color, activeColor, cutColor, size = 25 }: TabIconProps): React.JSX.Element {
  const on = useSharedValue(focused ? 1 : 0);
  useEffect(() => {
    on.set(withTiming(focused ? 1 : 0, { duration: 200, easing: Easing.out(Easing.quad) }));
  }, [focused, on]);
  const onStyle = useAnimatedStyle(() => ({ opacity: on.get() }));
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - on.get() }));

  const draw = (stroke: string, fill: string, dash: string) => (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name].lines?.map((d) => <Path key={d} d={d} stroke={stroke} />)}
      {ICONS[name].body.map((d) => <Path key={d} d={d} stroke={stroke} fill={fill} />)}
      <Path d={ICONS[name].dash} stroke={dash} />
    </Svg>
  );

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, offStyle]}>{draw(color, 'none', color)}</Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, onStyle]}>{draw(activeColor, activeColor, cutColor)}</Animated.View>
    </View>
  );
}
