import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Button, CardSkeleton, EmptyState, ErrorState, ScreenHeader } from '../../components/common';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { formatPesos } from '../../lib/plans';
import { claimProgram, fetchProgramOffer } from '../../services/explore';
import { useCheckoutStore } from '../../stores/checkoutStore';
import { useTranslation } from '../../stores/i18nStore';
import { useTrainingStore } from '../../stores/trainingStore';
import { useUiStore } from '../../stores/uiStore';
import type { ExploreProgramDetail } from '../../types/database';
import type { TrainingStackParamList } from '../../types/navigation';
import { useProgramMeta } from './programMeta';

type Props = NativeStackScreenProps<TrainingStackParamList, 'ProgramOffer'>;

/** Qué trae un programa de Explorar, y el botón para comprarlo. */
export function ProgramOfferScreen({ navigation, route }: Props): React.JSX.Element {
  const { id, title } = route.params;
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const insets = useSafeAreaInsets();
  const { t, i18n } = useTranslation();
  const meta = useProgramMeta();
  const paying = useCheckoutStore((s) => s.phase !== 'idle');
  // undefined = cargando; null = ya no está a la venta
  const [program, setProgram] = useState<ExploreProgramDetail | null>();
  const [failed, setFailed] = useState(false);
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(() => {
    fetchProgramOffer(id).then((next) => { setProgram(next); setFailed(false); }).catch(() => setFailed(true));
  }, [id]);
  useFocusEffect(load);

  const claim = async () => {
    setClaiming(true);
    const ok = await claimProgram(id);
    if (ok) await useTrainingStore.getState().loadProgram();
    setClaiming(false);
    useUiStore.getState().showToast(ok ? 'success' : 'error', ok ? t.explore.claimed : t.explore.claim_error);
    if (!ok) return;
    hapticSuccess();
    navigation.popTo('Program');
  };

  if (!program) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title={title} />
        {program === null ? <EmptyState hideIllustration title={title} message={t.explore.gone} />
          : failed ? <ErrorState message={t.explore.error} onRetry={load} />
            : <View style={styles.content}><CardSkeleton /><CardSkeleton /></View>}
      </View>
    );
  }

  const cta = program.owned
    ? { label: t.explore.open, onPress: () => navigation.popTo('Program') }
    : program.price_ars === 0
      ? { label: t.explore.get, onPress: () => void claim() }
      : { label: i18n(t.explore.buy, { price: formatPesos(program.price_ars) }), onPress: () => void useCheckoutStore.getState().start({ kind: 'program', id, title: program.title }) };
  const phases = [...new Set(program.workouts.map((workout) => workout.phase))];

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.explore.program} />
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.head}>
          <AppText variant="h2" color={colors.text.primary}>{program.title}</AppText>
          <AppText variant="body14" color={colors.text.tertiary}>{meta(program)}</AppText>
          {program.description ? <AppText variant="body14" color={colors.text.secondary} style={styles.description}>{program.description}</AppText> : null}
        </View>
        <AppText variant="body17SemiBold" color={colors.text.primary}>{t.explore.includes}</AppText>
        {phases.map((phase) => (
          <View key={phase}>
            {phases.length > 1 ? <AppText variant="body13SemiBold" color={colors.text.tertiary}>{phase}</AppText> : null}
            {program.workouts.map((workout, i) => (workout.phase === phase ? <Workout key={i} workout={workout} first={i === 0} /> : null))}
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.sm }]}>
        <Button label={cta.label} onPress={cta.onPress} loading={paying || claiming} fullWidth />
        {program.owned ? null : <AppText variant="body12" color={colors.text.tertiary} align="center">{program.price_ars === 0 ? t.explore.keep : t.explore.once}</AppText>}
      </View>
    </View>
  );
}

/** Un entrenamiento del programa: se toca para ver sus ejercicios. */
function Workout({ workout, first }: { workout: ExploreProgramDetail['workouts'][number]; first: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n, language } = useTranslation();
  const [open, setOpen] = useState(first);
  const count = workout.exercises.length;
  const detail = [
    count === 0 ? null : count === 1 ? t.explore.exercise_one : i18n(t.explore.exercise_many, { n: count }),
    workout.minutes ? `${workout.minutes} min` : null,
  ].filter(Boolean).join(' · ');
  return (
    <View style={styles.workout}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        disabled={count === 0}
        onPress={() => { hapticSelect(); setOpen(!open); }}
        style={({ pressed }) => [styles.workoutHead, pressed && styles.pressed]}
      >
        <View style={styles.grow}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{workout.title}</AppText>
          {detail ? <AppText variant="body13" color={colors.text.tertiary}>{detail}</AppText> : null}
        </View>
        {count > 0 ? <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.text.tertiary} /> : null}
      </Pressable>
      {open ? workout.exercises.map((exercise, i) => (
        <View key={i} style={styles.exercise}>
          <ExerciseIcon size={36} shape="circle" imageUrl={exercise.image_url} />
          <AppText variant="body14" color={colors.text.primary} style={styles.grow}>{exercise[language]}</AppText>
        </View>
      )) : null}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  content: { gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingTop: spacing.xs, paddingBottom: spacing.lg },
  head: { gap: spacing.xxs, marginBottom: spacing.sm },
  description: { marginTop: spacing.xs },
  workout: { paddingBottom: spacing.xs, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  workoutHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 56 },
  exercise: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxs },
  footer: { gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border.default },
  pressed: { opacity: 0.6 },
});
