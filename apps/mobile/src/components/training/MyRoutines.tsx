import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { usePreloadExercises } from '../../hooks/usePreloadExercises';
import { useStartGuard } from '../../hooks/useStartGuard';
import { canAddRoutine } from '../../lib/freeLimits';
import { hapticSelect } from '../../lib/haptics';
import { fetchRoutine, type RoutineSummary } from '../../services/routines';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import type { TrainingStackParamList } from '../../types/navigation';
import { AppText, BottomSheet, Button, ListRow, Skeleton } from '../common';

/** Las rutinas que armó el alumno: empezarlas, editarlas o crear otra. */
export function MyRoutines(): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<TrainingStackParamList>>();
  const { colors } = useTheme();
  const { t, i18n, language } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const guard = useStartGuard();
  const userId = useAuthStore((s) => s.session?.user.id);
  const routines = useTrainingStore((s) => s.routines);
  usePreloadExercises([...new Set(routines?.flatMap((routine) => routine.exercises.map((exercise) => exercise.id)))].join(','));
  const startSession = useTrainingStore((s) => s.startSession);
  const removeRoutine = useTrainingStore((s) => s.removeRoutine);
  const [menuFor, setMenuFor] = useState<RoutineSummary | null>(null);
  const [starting, setStarting] = useState<string | null>(null);

  const start = (routine: RoutineSummary) => guard(() => {
    if (!userId) return;
    setStarting(routine.id);
    void startSession(userId, routine.id, routine.title).then(() => {
      setStarting(null);
      if (useTrainingStore.getState().activeSession?.workoutId === routine.id) navigation.navigate('LiveSession');
      else useUiStore.getState().showToast('error', t.training.load_error);
    });
  });
  const duplicate = async (routine: RoutineSummary) => {
    if (!canAddRoutine()) return;
    const draft = await fetchRoutine(routine.id);
    if (draft) navigation.navigate('RoutineEditor', { draft: { ...draft, title: i18n(t.routines.copy_of, { name: draft.title }) } });
    else useUiStore.getState().showToast('error', t.training.load_error);
  };
  const remove = (routine: RoutineSummary) => Alert.alert(t.routines.delete, i18n(t.routines.delete_msg, { name: routine.title }), [
    { text: t.ui.cancel, style: 'cancel' },
    {
      text: t.routines.delete,
      style: 'destructive',
      onPress: () => void removeRoutine(routine.id).then((ok) => { if (!ok) useUiStore.getState().showToast('error', t.routines.delete_error); }),
    },
  ]);
  /** Cierra el menú y después actúa: iOS no abre otro diálogo mientras se cierra. */
  const pick = (run: (routine: RoutineSummary) => void) => () => {
    const routine = menuFor;
    setMenuFor(null);
    if (routine) setTimeout(() => run(routine), 350);
  };

  return (
    <View style={styles.section}>
      <AppText variant="body17SemiBold" color={colors.text.primary}>{t.routines.mine}{routines?.length ? ` (${routines.length})` : ''}</AppText>
      <View style={styles.actions}>
        {([
          ['add', t.routines.new, () => { if (canAddRoutine()) navigation.navigate('RoutineEditor'); }],
          ['search', t.explore.title, () => navigation.navigate('Explore')],
        ] as const).map(([icon, label, onPress]) => (
          <Pressable key={icon} accessibilityRole="button" onPress={() => { hapticSelect(); onPress(); }} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
            <Ionicons name={icon} size={18} color={colors.text.primary} />
            <AppText variant="body14SemiBold" color={colors.text.primary}>{label}</AppText>
          </Pressable>
        ))}
      </View>
      {routines === null ? <Skeleton height={120} /> : null}
      {routines?.length === 0 ? <AppText variant="body14" color={colors.text.tertiary}>{t.routines.none}</AppText> : null}
      {routines?.map((routine) => (
        <View key={routine.id} style={styles.card}>
          <View style={styles.cardHead}>
            <Pressable accessibilityRole="button" style={styles.grow} onPress={() => navigation.navigate('WorkoutDetail', { workoutId: routine.id })}>
              <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1}>{routine.title}</AppText>
              <AppText variant="body14" color={colors.text.tertiary} numberOfLines={2}>{routine.exercises.map((exercise) => exercise[language]).join(', ')}</AppText>
            </Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel={t.routines.options} hitSlop={10} onPress={() => { hapticSelect(); setMenuFor(routine); }}>
              <Ionicons name="ellipsis-horizontal" size={22} color={colors.text.tertiary} />
            </Pressable>
          </View>
          <Button label={t.routines.start} size="md" fullWidth loading={starting === routine.id} disabled={starting !== null} onPress={() => start(routine)} />
        </View>
      ))}

      <BottomSheet visible={menuFor !== null} onClose={() => setMenuFor(null)} title={menuFor?.title}>
        <ListRow icon="pencil-outline" label={t.routines.edit} onPress={pick((routine) => navigation.navigate('RoutineEditor', { workoutId: routine.id }))} />
        <ListRow icon="copy-outline" label={t.routines.duplicate} onPress={pick((routine) => void duplicate(routine))} />
        <ListRow icon="close-outline" label={t.routines.delete} danger onPress={pick(remove)} />
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  section: { gap: spacing.sm },
  grow: { flex: 1, minWidth: 0, gap: 2 },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, minHeight: layout.minHitTarget, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  pressed: { opacity: 0.6 },
  card: { gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.base, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border.default },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
});
