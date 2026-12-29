import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Colors, spacing, typography, useTheme, useThemedStyles } from '../../theme';
import { AppText } from './AppText';

interface NumberRowProps {
  label: string;
  unit: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  error?: string | null;
  decimals?: boolean;
  autoFocus?: boolean;
  onFocus?: () => void;
  /** Con esto la unidad se puede tocar para cambiarla. */
  onUnitPress?: () => void;
}

/** Fila de formulario: el nombre a la izquierda y un número con su unidad a la derecha. */
export function NumberRow({ label, unit, value, onChangeText, placeholder = '–', error, decimals = true, autoFocus, onFocus, onUnitPress }: NumberRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.item}>
      <View style={styles.row}>
        <AppText variant="body16" color={colors.text.primary} style={styles.label}>{label}</AppText>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.text.disabled}
          selectionColor={colors.primary.default}
          keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
          maxLength={6}
          selectTextOnFocus
          autoFocus={autoFocus}
          onFocus={onFocus}
          accessibilityLabel={`${label} (${unit})`}
          style={styles.input}
        />
        <Pressable accessibilityRole={onUnitPress ? 'button' : undefined} disabled={!onUnitPress} onPress={onUnitPress} hitSlop={16} style={styles.unit}>
          <AppText variant={onUnitPress ? 'body14SemiBold' : 'body14'} color={onUnitPress ? colors.primary.text : colors.text.tertiary}>{unit}</AppText>
        </Pressable>
      </View>
      {error ? <AppText variant="body13" color={colors.states.error} accessibilityRole="alert" style={styles.error}>{error}</AppText> : null}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 52 },
  label: { flex: 1 },
  input: { width: 96, minWidth: 0, paddingVertical: spacing.sm, textAlign: 'right', color: colors.text.primary, fontFamily: typography.body16SemiBold.fontFamily, fontSize: 17 },
  unit: { width: 28 },
  error: { paddingBottom: spacing.sm },
});
