import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, CardSkeleton, ErrorState, ScreenHeader } from '../../components/common';
import { ExerciseIcon } from '../../components/training/ExerciseIcon';
import { usePlans } from '../../hooks/usePlans';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { hapticSelect } from '../../lib/haptics';
import { formatPesos, planMonths } from '../../lib/plans';
import { openPlans } from '../../navigation/navigationRef';
import { fetchExplore } from '../../services/explore';
import { fetchSubscription, isLive } from '../../services/payments';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import type { ExploreProgram } from '../../types/database';
import type { TrainingStackParamList } from '../../types/navigation';
import { plan } from '../plans/planParts';
import { useProgramMeta } from './programMeta';

type Props = NativeStackScreenProps<TrainingStackParamList, 'Explore'>;

/** Los programas que publica el entrenador, para seguirlos solo, y los planes para entrenar con él. */
export function ExploreScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const scrollBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const plans = usePlans(userId);
  const [explore, setExplore] = useState<Awaited<ReturnType<typeof fetchExplore>> | null>(null);
  const [failed, setFailed] = useState(false);
  /** Plan con entrenador que ya tiene: ese no se ofrece. */
  const [current, setCurrent] = useState<string | null>(null);

  const load = useCallback(() => {
    fetchExplore().then((next) => { setExplore(next); setFailed(false); }).catch(() => setFailed(true));
    if (userId) void fetchSubscription(userId).then((sub) => setCurrent(isLive(sub) ? sub?.plan?.plan_type ?? null : null)).catch(() => undefined);
  }, [userId]);
  useFocusEffect(load);

  const coach = explore?.coach?.name ?? '';
  const monthly = Math.min(...(plans?.base ?? []).map((item) => item.price_ars / planMonths(item)));

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.explore.title} />
      {!explore ? (
        failed ? <ErrorState message={t.explore.error} onRetry={load} /> : <View style={styles.content}><CardSkeleton /><CardSkeleton /></View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom: scrollBottom }]}>
          <View style={styles.coach}>
            <Avatar name={coach} imageUrl={explore.coach?.avatar_url ?? null} size={48} />
            <View style={styles.grow}>
              <AppText variant="body17SemiBold" color={colors.text.primary}>{i18n(t.explore.by, { name: coach })}</AppText>
              <AppText variant="body13" color={colors.text.tertiary}>{explore.programs.length > 0 ? t.explore.sub : t.explore.none}</AppText>
            </View>
          </View>
          {explore.programs.map((program) => (
            <ProgramCard key={program.id} program={program} onPress={() => navigation.navigate('ProgramOffer', { id: program.id, title: program.title })} />
          ))}

          {current === 'mentoria' ? null : (
            <View style={styles.plans}>
              <AppText variant="body17SemiBold" color={colors.text.primary}>{i18n(t.explore.with_coach, { name: coach.split(' ')[0] ?? '' })}</AppText>
              {current === 'base' ? null : (
                <PlanCard
                  color={plan.lime}
                  name={t.plans.base_name}
                  text={t.explore.base_sub}
                  price={Number.isFinite(monthly) ? i18n(t.explore.from, { price: formatPesos(monthly) }) : null}
                />
              )}
              <PlanCard color={plan.orange} name={t.plans.mentoria_name} text={t.explore.mentoria_sub} price={t.plans.mentoria_badge} />
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

function ProgramCard({ program, onPress }: { program: ExploreProgram; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const meta = useProgramMeta();
  return (
    <Pressable accessibilityRole="button" onPress={() => { hapticSelect(); onPress(); }} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      {program.images.length > 0 ? (
        <View style={styles.images}>{program.images.map((uri) => <ExerciseIcon key={uri} size={56} shape="circle" imageUrl={uri} />)}</View>
      ) : null}
      <View>
        <AppText variant="body17SemiBold" color={colors.text.primary} numberOfLines={2}>{program.title}</AppText>
        <AppText variant="body13" color={colors.text.tertiary}>{meta(program)}</AppText>
      </View>
      <View style={styles.row}>
        <AppText variant="body16SemiBold" color={program.owned ? colors.text.tertiary : colors.primary.text} style={styles.grow}>
          {program.owned ? t.explore.owned : program.price_ars === 0 ? t.explore.free : formatPesos(program.price_ars)}
        </AppText>
        <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
      </View>
    </Pressable>
  );
}

function PlanCard({ color, name, text, price }: { color: string; name: string; text: string; price: string | null }): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => { hapticSelect(); openPlans({ view: 'coach' }); }}
      style={({ pressed }) => [styles.card, styles.row, { borderWidth: 1, borderColor: color }, pressed && styles.pressed]}
    >
      <View style={styles.grow}>
        <AppText variant="body17SemiBold" color={colors.text.primary}>{name}</AppText>
        <AppText variant="body13" color={colors.text.tertiary}>{text}</AppText>
        {price ? <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.price}>{price}</AppText> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
    </Pressable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  content: { gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingTop: spacing.xs },
  coach: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xs },
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.base, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border.default },
  images: { flexDirection: 'row', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center' },
  plans: { gap: spacing.sm, marginTop: spacing.md },
  price: { marginTop: spacing.xs },
  pressed: { opacity: 0.6 },
});
