import React, { useCallback, useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { HomeStackParamList } from '../../types/navigation';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import { computeAchievements, type Achievement } from '../../services/streaks';
import { getTrophyStats, type TrophyStats } from '../../services/trophies';
import { AppText, CardSkeleton, ErrorState, IconButton } from '../../components/common';
import { TrophyBadge } from '../../components/achievements/TrophyBadge';
import { RotatableBadge3D } from '../../components/achievements/RotatableBadge3D';
import { hapticSelect } from '../../lib/haptics';
import { useAuthStore } from '../../stores/authStore';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

type Props = NativeStackScreenProps<HomeStackParamList, 'Achievements'>;

const WEEK_LABELS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/** Íconos que se muestran como insignia dorada (trofeo real), a diferencia
 * de los logros genéricos que quedan con el ícono simple de siempre. */
const TROPHY_ICONS = new Set(['trophy', 'medal', 'flame']);

function isTrophyIcon(icon: string): boolean {
  return TROPHY_ICONS.has(icon);
}

export function AchievementsScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);

  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding();
  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;

  const [trophies, setTrophies] = useState<TrophyStats | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<Achievement | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [trophyStats, achievementList] = await Promise.all([
        getTrophyStats(userId),
        computeAchievements(userId),
      ]);
      setTrophies(trophyStats);
      setAchievements(achievementList);
    } catch {
      setError('No pudimos cargar tus logros.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const { trophyItems, streakItems } = useMemo(() => {
    const trophyItems = achievements.filter((a) => isTrophyIcon(a.icon));
    const streakItems = achievements.filter((a) => !isTrophyIcon(a.icon));
    return { trophyItems, streakItems };
  }, [achievements]);

  const openDetail = useCallback((item: Achievement) => {
    hapticSelect();
    setDetail(item);
  }, []);

  const renderCard = useCallback((item: Achievement) => {
    const trophy = isTrophyIcon(item.icon);
    const iconName = (item.achieved ? item.icon : `${item.icon}-outline`) as keyof typeof Ionicons.glyphMap;
    return (
      <Pressable
        key={item.key}
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${item.achieved ? 'Logrado' : 'Bloqueado'}`}
        onPress={() => openDetail(item)}
        style={({ pressed }) => [
          styles.achievementCard,
          item.achieved ? styles.achieved : styles.locked,
          pressed && styles.pressed,
        ]}
      >
        {!item.achieved ? (
          <View style={styles.lockBadge}>
            <Ionicons name="lock-closed" size={10} color={colors.text.tertiary} />
          </View>
        ) : null}
        {trophy ? (
          <View style={styles.achievementBadgeWrap}>
            <TrophyBadge size={44} icon={item.icon as keyof typeof Ionicons.glyphMap} locked={!item.achieved} />
          </View>
        ) : (
          <View style={[styles.achievementIcon, item.achieved && styles.achievementIconDone]}>
            <Ionicons name={iconName} size={22} color={item.achieved ? colors.primary.default : colors.text.tertiary} />
          </View>
        )}
        <AppText variant="body14SemiBold" color={colors.text.primary} style={styles.achievementTitle}>
          {item.title}
        </AppText>
        <AppText variant="body12" color={colors.text.secondary}>
          {item.description}
        </AppText>
      </Pressable>
    );
  }, [colors, styles, openDetail]);

  let content: React.JSX.Element;
  if (loading && achievements.length === 0) {
    content = (
      <View style={styles.statePad}>
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </View>
    );
  } else if (error && achievements.length === 0) {
    content = <ErrorState message={error} onRetry={() => void load()} />;
  } else {
    content = (
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.listContent, { paddingBottom: scrollBottom }]}
      >
        <View style={styles.hero}>
          <View style={styles.heroRow}>
            <TrophyBadge size={104} icon="trophy" />
            <View style={styles.heroStats}>
              <AppText variant="metricLarge" color={colors.text.primary}>
                {trophies?.total ?? 0}
              </AppText>
              <AppText variant="caps12" color={colors.text.tertiary}>
                {trophies?.total === 1 ? 'trofeo' : 'trofeos'}
              </AppText>
              {(trophies?.currentStreak ?? 0) > 1 ? (
                <View style={styles.streakPill}>
                  <Ionicons name="flame" size={13} color={colors.primary.default} />
                  <AppText variant="caps11" color={colors.primary.default}>
                    {trophies?.currentStreak} días seguidos
                  </AppText>
                </View>
              ) : null}
            </View>
          </View>
          <View style={styles.weekRow}>
            {(trophies?.lastWeek ?? Array.from({ length: 7 }, () => false)).map((earned, i) => (
              <View key={`${WEEK_LABELS[i]}-${i}`} style={styles.weekDayWrap}>
                {earned ? (
                  <TrophyBadge size={32} icon="trophy" />
                ) : (
                  <View style={styles.weekEmpty} />
                )}
                <AppText variant="body12" color={colors.text.disabled}>
                  {WEEK_LABELS[i]}
                </AppText>
              </View>
            ))}
          </View>
        </View>

        {trophyItems.length > 0 ? (
          <>
            <AppText variant="caps13" color={colors.text.tertiary} style={styles.sectionTitle}>
              Trofeos
            </AppText>
            <View style={styles.grid}>{trophyItems.map(renderCard)}</View>
          </>
        ) : null}

        {streakItems.length > 0 ? (
          <>
            <AppText variant="caps13" color={colors.text.tertiary} style={styles.sectionTitle}>
              Racha y logros
            </AppText>
            <View style={styles.grid}>{streakItems.map(renderCard)}</View>
          </>
        ) : null}
      </ScrollView>
    );
  }

  return (
    <View style={styles.flex}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <IconButton icon="chevron-back" onPress={() => navigation.goBack()} accessibilityLabel="Volver" />
        <AppText variant="h3" color={colors.text.primary} style={styles.headerTitle}>
          Trofeos y racha
        </AppText>
        <View style={styles.headerSpacer} />
      </View>

      {content}

      <Modal visible={detail !== null} transparent animationType="fade" onRequestClose={() => setDetail(null)}>
        <View style={styles.detailBackdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={() => setDetail(null)} accessibilityLabel="Cerrar" />
          <View style={styles.detailCard}>
            <IconButton
              icon="close"
              onPress={() => setDetail(null)}
              accessibilityLabel="Cerrar"
              style={styles.detailClose}
            />
            {detail ? (
              <>
                <RotatableBadge3D
                  size={168}
                  icon={detail.icon as keyof typeof Ionicons.glyphMap}
                  locked={!detail.achieved}
                />
                <AppText variant="body12" color={colors.text.tertiary} align="center" style={styles.detailHint}>
                  Arrastrá para girarlo
                </AppText>
                <AppText variant="h3" color={colors.text.primary} align="center" style={styles.detailTitle}>
                  {detail.title}
                </AppText>
                <AppText variant="body14" color={colors.text.secondary} align="center">
                  {detail.description}
                </AppText>
                <View style={[styles.detailStatus, detail.achieved ? styles.detailStatusDone : styles.detailStatusLocked]}>
                  <Ionicons
                    name={detail.achieved ? 'checkmark-circle' : 'lock-closed'}
                    size={14}
                    color={detail.achieved ? colors.primary.default : colors.text.tertiary}
                  />
                  <AppText variant="caps12" color={detail.achieved ? colors.primary.default : colors.text.tertiary}>
                    {detail.achieved ? 'Logrado' : 'Todavía no'}
                  </AppText>
                </View>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: layout.screenPadding,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  headerSpacer: { width: layout.minHitTarget },
  statePad: { paddingHorizontal: layout.screenPadding },
  listContent: {
    paddingHorizontal: layout.screenPadding,
  },
  hero: { paddingTop: spacing.sm },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    marginBottom: spacing.lg,
  },
  heroStats: { flex: 1, gap: spacing.xxs },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.xxs,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.primary.muted,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  weekDayWrap: { alignItems: 'center', gap: spacing.xxs, flex: 1 },
  weekEmpty: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
    borderWidth: 1,
    borderColor: colors.border.default,
  },
  sectionTitle: { alignSelf: 'flex-start', marginTop: spacing.xl, marginBottom: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  achievementCard: {
    width: '47%',
    flexGrow: 1,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  pressed: { opacity: 0.8 },
  achieved: { borderColor: colors.primary.dark },
  locked: { opacity: 0.5 },
  lockBadge: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementBadgeWrap: { marginBottom: spacing.sm },
  achievementIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  achievementIconDone: { backgroundColor: colors.primary.muted },
  achievementTitle: { marginBottom: spacing.xxs },

  detailBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(6,8,4,0.85)',
    paddingHorizontal: spacing.xl,
  },
  detailCard: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    backgroundColor: colors.surface.base,
    borderRadius: radius.xl,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
    gap: spacing.xs,
  },
  detailClose: { position: 'absolute', top: spacing.sm, right: spacing.sm },
  detailHint: { marginTop: -spacing.xs },
  detailTitle: { marginTop: spacing.sm },
  detailStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface.elevated,
  },
  detailStatusDone: {},
  detailStatusLocked: {},
});
