import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import { Ionicons } from '@expo/vector-icons';
import { SET_TYPE_COLORS, matchingSet, type WorkoutSessionExercise, type WorkoutSessionSet } from '@reset-fitness/shared';
import { Colors, fontFamily, layout, radius, spacing, useTheme, useThemedStyles } from '../../../theme';
import { hapticSelect, hapticWarning } from '../../../lib/haptics';
import { decimalText, kilos } from '../../../lib/number';
import { suggestedSetValues } from '../../../lib/trainingSession';
import { useTranslation } from '../../../stores/i18nStore';
import { AppText } from '../../common';
import { DELETE_ACTION_WIDTH, DELETE_RED, SwipeDeleteAction } from '../../nutrition/SwipeDeleteAction';

/** Anchos compartidos entre el encabezado de la tabla y las filas. */
export const setColumns = StyleSheet.create({
  set: { width: 40, alignItems: 'center' },
  previous: { flex: 1.2, alignItems: 'center' },
  input: { flex: 1, minWidth: 0 },
  check: { width: 40, alignItems: 'center' },
});

function parseValue(text: string, decimals: boolean): number | null {
  const value = decimals ? Number.parseFloat(text.replace(',', '.')) : Number.parseInt(text, 10);
  return Number.isFinite(value) ? value : null;
}

interface NumberCellProps {
  value: number | null;
  placeholder: number | null;
  decimals?: boolean;
  label: string;
  onChange: (value: number | null) => void;
}

export function NumberCell({ value, placeholder, decimals = false, label, onChange }: NumberCellProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  // Mientras se edita mandan las teclas: si no, "7." se vuelve 7 y no se puede escribir 7.5.
  const [draft, setDraft] = useState<string | null>(null);

  return (
    <TextInput
      style={[styles.input, setColumns.input, draft !== null && styles.inputFocused]}
      accessibilityLabel={label}
      keyboardType={decimals ? 'decimal-pad' : 'number-pad'}
      placeholder={placeholder != null ? decimalText(placeholder) : '—'}
      placeholderTextColor={colors.text.tertiary}
      selectTextOnFocus
      maxLength={6}
      value={draft ?? (value != null ? decimalText(value) : '')}
      onFocus={() => setDraft(value != null ? decimalText(value) : '')}
      onBlur={() => setDraft(null)}
      onChangeText={(text) => {
        setDraft(text);
        onChange(parseValue(text, decimals));
      }}
    />
  );
}

interface LiveSetRowProps {
  exercise: WorkoutSessionExercise;
  set: WorkoutSessionSet;
  /** Número de serie, o la letra del tipo (C, D, F). */
  badge: string;
  /** Con esta serie se batió un récord. */
  isRecord: boolean;
  onOptions: () => void;
  onChange: (patch: Partial<Pick<WorkoutSessionSet, 'weightKg' | 'reps'>>) => void;
  onToggle: () => void;
  /** null = no se puede quitar (es la única serie). */
  onRemove: (() => void) | null;
}

export function LiveSetRow({ exercise, set, badge, isRecord, onOptions, onChange, onToggle, onRemove }: LiveSetRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const swipeRef = useRef<SwipeableMethods>(null);
  const previous = matchingSet(exercise.previousSets, exercise.sets, exercise.sets.indexOf(set));
  const suggested = suggestedSetValues(exercise, set.id);

  const handleRemove = (): void => {
    hapticWarning();
    swipeRef.current?.close();
    onRemove?.();
  };

  return (
    <Swipeable
      ref={swipeRef}
      enabled={onRemove !== null}
      renderRightActions={(_progress, translation) => (
        <SwipeDeleteAction
          translation={translation}
          label={i18n(t.training.remove_set, { n: set.setNumber })}
          onPress={handleRemove}
          style={styles.deleteAction}
          iconStyle={styles.deleteIcon}
        />
      )}
      overshootRight={false}
      rightThreshold={DELETE_ACTION_WIDTH / 2}
      dragOffsetFromLeft={20}
      dragOffsetFromRight={-20}
    >
      {/* Fondo opaco: si no, el rojo se ve a través de la fila al deslizar. */}
      <View style={styles.rowBackground}>
        <View style={[styles.row, set.completed && styles.rowDone]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={i18n(t.training.set_options, { n: badge })}
            onPress={() => { hapticSelect(); onOptions(); }}
            style={({ pressed }) => [styles.badge, set.completed && styles.badgeDone, pressed && styles.pressed]}
          >
            <AppText variant="body14SemiBold" color={set.type && set.type !== 'normal' ? SET_TYPE_COLORS[set.type] : colors.text.primary}>{badge}</AppText>
            {set.rpe ? <AppText variant="caps11" color={colors.text.tertiary} style={styles.rpe}>RPE {decimalText(set.rpe)}</AppText> : null}
            {isRecord ? <Ionicons name="trophy" size={12} color="#F59E0B" style={styles.trophy} /> : null}
          </Pressable>

          <Pressable
            accessibilityRole="button"
            disabled={!previous}
            hitSlop={8}
            onPress={() => {
              if (!previous) return;
              hapticSelect();
              onChange({ weightKg: previous.weightKg, reps: previous.reps });
            }}
            style={setColumns.previous}
          >
            <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>
              {previous ? `${kilos(previous.weightKg, 2)} × ${previous.reps}` : '—'}
            </AppText>
          </Pressable>

          <NumberCell
            decimals
            label={t.training.kg_column}
            value={set.weightKg}
            placeholder={suggested.weightKg}
            onChange={(weightKg) => onChange({ weightKg })}
          />
          <NumberCell
            label={t.training.reps_column}
            value={set.reps}
            placeholder={suggested.reps}
            onChange={(reps) => onChange({ reps })}
          />

          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: set.completed }}
            accessibilityLabel={`${t.training.set_column} ${set.setNumber}`}
            hitSlop={4}
            onPress={onToggle}
            style={({ pressed }) => [styles.badge, set.completed && styles.checkDone, pressed && styles.pressed]}
          >
            <Ionicons name="checkmark" size={20} color={set.completed ? colors.primary.onText : colors.text.tertiary} />
          </Pressable>
        </View>
      </View>
    </Swipeable>
  );
}

const createStyles = (colors: Colors) =>
  StyleSheet.create({
    rowBackground: { backgroundColor: colors.background },
    deleteAction: {
      width: DELETE_ACTION_WIDTH,
      // Que no asome una línea roja por los bordes con la fila cerrada.
      marginVertical: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: DELETE_RED,
    },
    deleteIcon: { alignItems: 'center', justifyContent: 'center' },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: layout.screenPadding,
      paddingVertical: 6,
    },
    rowDone: { backgroundColor: colors.primary.muted },
    badge: {
      width: 40,
      height: 40,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface.elevated,
    },
    badgeDone: { backgroundColor: 'transparent' },
    rpe: { fontSize: 9, lineHeight: 10, letterSpacing: 0 },
    trophy: { position: 'absolute', top: 1, right: 1 },
    checkDone: { backgroundColor: colors.primary.default },
    input: {
      height: 40,
      borderRadius: radius.sm,
      borderWidth: 1,
      borderColor: colors.border.default,
      color: colors.text.primary,
      fontFamily: fontFamily.semiBold,
      fontSize: 16,
      textAlign: 'center',
      paddingVertical: 0,
      paddingHorizontal: 4,
    },
    inputFocused: { borderColor: colors.primary.default },
    pressed: { opacity: 0.7 },
  });
