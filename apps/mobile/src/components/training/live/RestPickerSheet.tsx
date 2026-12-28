import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../../theme';
import { hapticSelect } from '../../../lib/haptics';
import { formatRestCountdown } from '../../../lib/trainingSession';
import { useTranslation } from '../../../stores/i18nStore';
import { AppText, BottomSheet } from '../../common';

const OPTIONS = [15, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

interface RestPickerSheetProps {
  visible: boolean;
  title: string;
  subtitle?: string;
  /** Valor elegido; undefined = no marcar ninguno. */
  value?: number | null;
  /** Mostrar "Apagado" (configurar un ejercicio, no iniciar un descanso suelto). */
  allowOff?: boolean;
  onPick: (seconds: number | null) => void;
  onClose: () => void;
}

export function RestPickerSheet({ visible, title, subtitle, value, allowOff, onPick, onClose }: RestPickerSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const options: (number | null)[] = allowOff ? [null, ...OPTIONS] : OPTIONS;

  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      <View style={styles.grid}>
        {options.map((seconds) => {
          const selected = value !== undefined && (value || null) === seconds;
          return (
            <Pressable
              key={seconds ?? 'off'}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => { hapticSelect(); onPick(seconds); onClose(); }}
              style={({ pressed }) => [styles.option, selected && styles.selected, pressed && styles.pressed]}
            >
              <AppText variant="body14SemiBold" color={selected ? colors.primary.onText : colors.text.primary}>
                {seconds == null ? t.training.rest_none : formatRestCountdown(seconds)}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    option: {
      flexGrow: 1,
      flexBasis: '22%',
      height: layout.minHitTarget + 4,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface.elevated,
      borderWidth: 1,
      borderColor: colors.border.default,
    },
    selected: { backgroundColor: colors.primary.default, borderColor: colors.primary.default },
    pressed: { opacity: 0.7 },
  });
