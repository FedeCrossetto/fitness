import React from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { hapticSelect } from '../../lib/haptics';
import { AppText } from './AppText';

interface ListRowProps {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  sub?: string;
  value?: string | null;
  onPress?: () => void;
  /** Con esto la fila es un interruptor. */
  toggle?: { value: boolean; onChange: (value: boolean) => void; disabled?: boolean };
  checked?: boolean;
  danger?: boolean;
}

/** Fila de ajustes: ícono, texto y a la derecha un valor, un interruptor o la flecha. */
export function ListRow({ icon, label, sub, value, onPress, toggle, checked, danger = false }: ListRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const color = danger ? colors.states.error : colors.text.primary;
  return (
    <Pressable
      accessibilityRole={toggle ? 'none' : onPress ? 'button' : 'text'}
      accessibilityLabel={value ? `${label}: ${value}` : label}
      disabled={!onPress}
      onPress={() => { hapticSelect(); onPress?.(); }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {icon ? <Ionicons name={icon} size={22} color={color} style={styles.icon} /> : null}
      <View style={styles.text}>
        <AppText variant="body16" color={color}>{label}</AppText>
        {sub ? <AppText variant="body13" color={colors.text.tertiary}>{sub}</AppText> : null}
      </View>
      {value ? <AppText variant="body14" color={colors.text.tertiary} numberOfLines={1} style={styles.value}>{value}</AppText> : null}
      {toggle ? (
        <Switch
          value={toggle.value}
          disabled={toggle.disabled}
          onValueChange={(next) => { hapticSelect(); toggle.onChange(next); }}
          trackColor={{ true: colors.primary.default, false: colors.surface.elevated }}
          ios_backgroundColor={colors.surface.elevated}
          thumbColor="#fff"
          accessibilityLabel={label}
        />
      ) : checked !== undefined ? (
        <Ionicons name="checkmark" size={20} color={checked ? colors.primary.text : 'transparent'} />
      ) : onPress && !danger ? (
        <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
      ) : null}
    </Pressable>
  );
}

export function ListLabel({ children }: { children: string }): React.JSX.Element {
  const { colors } = useTheme();
  return <AppText variant="body13" color={colors.text.tertiary} style={labelStyle.label}>{children}</AppText>;
}

const labelStyle = StyleSheet.create({ label: { marginTop: spacing.xl, marginBottom: spacing.xxs } });

const createStyles = (colors: Colors) => StyleSheet.create({
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: layout.minHitTarget + 8, paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default,
  },
  pressed: { opacity: 0.6 },
  icon: { width: 28 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  value: { flexShrink: 1, maxWidth: '55%' },
});
