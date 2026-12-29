import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  SET_TYPES, SET_TYPE_COLORS, SET_TYPE_LABELS, setBadges, type SetType, type WorkoutSessionExercise, type WorkoutSessionSet,
} from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../../theme';
import { hapticSelect } from '../../../lib/haptics';
import { useTranslation } from '../../../stores/i18nStore';
import { AppText, BottomSheet } from '../../common';
import { decimalText } from '../../../lib/number';

const RPE_VALUES = [6, 7, 7.5, 8, 8.5, 9, 9.5, 10];

interface SetOptionsSheetProps {
  exercise: WorkoutSessionExercise | null;
  setId: string | null;
  /** false: solo el tipo (al armar una rutina todavía no hay esfuerzo). */
  withRpe?: boolean;
  onChange: (patch: Partial<Pick<WorkoutSessionSet, 'type' | 'rpe'>>) => void;
  onClose: () => void;
}

/** Tipo de serie (normal, calentamiento, drop, al fallo) y esfuerzo, como en Hevy. */
export function SetOptionsSheet({ exercise, setId, withRpe = true, onChange, onClose }: SetOptionsSheetProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const index = exercise?.sets.findIndex((item) => item.id === setId) ?? -1;
  const set = exercise?.sets[index] ?? null;
  const type = set?.type ?? 'normal';
  const hints: Record<SetType, string> = {
    normal: t.training.set_type_hint_normal,
    warmup: t.training.set_type_hint_warmup,
    drop: t.training.set_type_hint_drop,
    failure: t.training.set_type_hint_failure,
  };
  const title = exercise && set
    ? type === 'warmup' ? t.training.warmup_set : i18n(t.training.set_n, { n: exercise.sets.slice(0, index + 1).filter((s) => s.type !== 'warmup').length })
    : undefined;

  return (
    <BottomSheet visible={set !== null} onClose={onClose} title={title} subtitle={exercise?.exerciseName}>
      <AppText variant="caps12" color={colors.text.tertiary}>{t.training.set_type}</AppText>
      <View style={styles.types}>
        {SET_TYPES.map((option) => {
          const selected = option === type;
          return (
            <Pressable
              key={option}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => { hapticSelect(); onChange({ type: option }); }}
              style={({ pressed }) => [styles.type, selected && styles.typeSelected, pressed && styles.pressed]}
            >
              <View style={styles.letter}>
                <AppText variant="body14SemiBold" color={option === 'normal' ? colors.text.primary : SET_TYPE_COLORS[option]}>
                  {option === type && exercise ? setBadges(exercise.sets, language)[index] : setBadges([{ type: option }], language)[0]}
                </AppText>
              </View>
              <View style={styles.typeText}>
                <AppText variant="body14SemiBold" color={colors.text.primary}>{SET_TYPE_LABELS[option][language]}</AppText>
                <AppText variant="body12" color={colors.text.tertiary}>{hints[option]}</AppText>
              </View>
              {selected ? <Ionicons name="checkmark-circle" size={22} color={colors.primary.text} /> : null}
            </Pressable>
          );
        })}
      </View>

      {withRpe ? (<>
      <AppText variant="caps12" color={colors.text.tertiary} style={styles.rpeTitle}>{t.training.set_rpe}</AppText>
      <View style={styles.rpeRow}>
        {RPE_VALUES.map((value) => {
          const selected = set?.rpe === value;
          return (
            <Pressable
              key={value}
              accessibilityRole="button"
              accessibilityLabel={`RPE ${value}`}
              accessibilityState={{ selected }}
              onPress={() => { hapticSelect(); onChange({ rpe: selected ? null : value }); }}
              style={({ pressed }) => [styles.rpe, selected && styles.rpeSelected, pressed && styles.pressed]}
            >
              <AppText variant="body14SemiBold" color={selected ? colors.primary.onText : colors.text.primary}>{decimalText(value)}</AppText>
            </Pressable>
          );
        })}
      </View>
      <AppText variant="body12" color={colors.text.tertiary}>{t.training.set_rpe_hint}</AppText>
      </>) : null}
    </BottomSheet>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    types: { gap: spacing.xs, marginTop: spacing.xs },
    type: {
      flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm,
      borderRadius: radius.md, borderWidth: 1, borderColor: colors.border.subtle, backgroundColor: colors.surface.elevated,
    },
    typeSelected: { borderColor: colors.primary.dark },
    typeText: { flex: 1, gap: 1 },
    letter: { width: 32, height: 32, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.base },
    rpeTitle: { marginTop: spacing.lg },
    rpeRow: { flexDirection: 'row', gap: 6, marginVertical: spacing.xs },
    rpe: { flex: 1, height: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface.elevated, borderWidth: 1, borderColor: colors.border.default },
    rpeSelected: { backgroundColor: colors.primary.default, borderColor: colors.primary.default },
    pressed: { opacity: 0.7 },
  });
