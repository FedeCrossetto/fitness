import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, radius, useTheme, useThemedStyles } from '../../theme';

interface CheckCircleProps {
  checked: boolean;
  label: string;
  onPress?: () => void;
  size?: number;
}

/** El círculo para marcar una comida. Sin onPress solo muestra el estado. */
export function CheckCircle({ checked, label, onPress, size = 26 }: CheckCircleProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !onPress }}
      accessibilityLabel={label}
      disabled={!onPress}
      onPress={(e) => { e.stopPropagation(); onPress?.(); }}
      hitSlop={12}
    >
      <View style={[styles.circle, { width: size, height: size }, checked && styles.on]}>
        {checked ? <Ionicons name="checkmark" size={size * 0.62} color={colors.primary.onText} /> : null}
      </View>
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  circle: { borderRadius: radius.pill, borderWidth: 1.5, borderColor: colors.border.strong, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.primary.default, borderColor: colors.primary.default },
});
