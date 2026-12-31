import React from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

export const DELETE_ACTION_WIDTH = 72;
/** El mismo rojo para todo lo que se borra deslizando: con el tacho blanco se lee bien en los dos temas. */
export const DELETE_RED = '#E5322D';

interface SwipeDeleteActionProps {
  translation: SharedValue<number>;
  label: string;
  onPress: () => void;
  style: StyleProp<ViewStyle>;
  iconStyle: StyleProp<ViewStyle>;
}

/** Acción "eliminar" de las filas deslizables: crece a medida que se desliza. */
export function SwipeDeleteAction({ translation, label, onPress, style, iconStyle }: SwipeDeleteActionProps): React.JSX.Element {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: interpolate(translation.value, [-DELETE_ACTION_WIDTH, 0], [1, 0.85], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={style}>
      <Animated.View style={[iconStyle, animatedStyle]}>
        <Ionicons name="trash-outline" size={22} color="#FFFFFF" />
      </Animated.View>
    </Pressable>
  );
}
