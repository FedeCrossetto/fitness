import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { FeedWorkout } from '@reset-fitness/shared';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, BottomSheet, HeaderAvatar, IconButton, ListRow } from '../../components/common';
import { ExpiryWarningBanner } from '../../components/home/ExpiryWarningBanner';
import { TodayGoals } from '../../components/home/TodayGoals';
import { WeekStreak } from '../../components/home/WeekStreak';
import { BadgeButton } from '../../components/social/BadgeButton';
import { FeedEmpty, FeedFooter } from '../../components/social/feedParts';
import { SuggestedPeople } from '../../components/social/SuggestedPeople';
import { WorkoutCard } from '../../components/social/WorkoutCard';
import { ActiveSessionBanner } from '../../components/training/ActiveSessionBanner';
import { useTabReselect } from '../../lib/tabReselect';
import { useStepsAutoSync } from '../../hooks/useStepsAutoSync';
import { useSuggestions } from '../../hooks/useSuggestions';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useWorkoutFeed } from '../../hooks/useWorkoutFeed';
import { getCompletedThisWeek, getCurrentPhase, getNextWorkoutDay, isTrainableDay, todayWeekdayIndex } from '../../lib/trainingProgram';
import { syncPushRegistration } from '../../services/notifications';
import { useAuthStore } from '../../stores/authStore';
import { needsPro } from '../../lib/freeLimits';
import { useGoalsStore } from '../../stores/goalsStore';
import { useTranslation } from '../../stores/i18nStore';
import { useInboxStore } from '../../stores/inboxStore';
import { useProgressStore } from '../../stores/progressStore';
import { useSocialStore } from '../../stores/socialStore';
import { useTrainingStore } from '../../stores/trainingStore';
import type { DailyGoalRow } from '../../types/database';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'HomeMain'>;
type Item = FeedWorkout | 'suggestions';

/** Las sugerencias van después del segundo entrenamiento. */
const SUGGESTIONS_AT = 2;

export function HomeScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const scrollBottom = useTabBarScrollPadding(0);

  const userId = useAuthStore((s) => s.session?.user.id);
  const loadGoals = useGoalsStore((s) => s.loadToday);
  const syncAutoGoal = useGoalsStore((s) => s.syncAutoGoal);
  const loadProgram = useTrainingStore((s) => s.loadProgram);
  const loadRecentLogs = useTrainingStore((s) => s.loadRecentLogs);
  const loadMeasurements = useProgressStore((s) => s.loadMeasurements);
  const phases = useTrainingStore((s) => s.phases);
  const recentLogs = useTrainingStore((s) => s.recentLogs);
  const loadInbox = useInboxStore((s) => s.loadInbox);
  const unreadMessages = useInboxStore((s) => s.totalUnread);
  const me = useSocialStore((s) => s.me);
  const loadMe = useSocialStore((s) => s.loadMe);

  const [scope, setScope] = useState<'following' | 'discover'>('following');
  const [scopeSheet, setScopeSheet] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const feed = useWorkoutFeed(scope);
  const { people, dismiss } = useSuggestions(me?.show_suggestions !== false);

  // Al seguir a alguien desde las sugerencias, sus entrenamientos aparecen en el momento.
  const following = me?.following;
  const lastFollowing = useRef(following);
  const { refresh: refreshFeed } = feed;
  useEffect(() => {
    const before = lastFollowing.current;
    lastFollowing.current = following;
    if (before !== undefined && following !== undefined && before !== following) void refreshFeed();
  }, [following, refreshFeed]);

  useStepsAutoSync(userId, syncAutoGoal);
  useEffect(() => {
    if (userId) void syncPushRegistration(userId);
  }, [userId]);

  const loadDay = useCallback(async () => {
    if (!userId) return;
    await Promise.all([loadGoals(userId), loadProgram(), loadRecentLogs(userId), loadMeasurements(userId)]);
  }, [userId, loadGoals, loadProgram, loadRecentLogs, loadMeasurements]);

  // Evita recargar todo en cada cambio de pestaña: lo que está en memoria ya está al día.
  const lastLoad = useRef(0);
  useFocusEffect(useCallback(() => {
    if (!userId) return;
    void loadInbox();
    void loadMe();
    if (Date.now() - lastLoad.current < 30_000) return;
    lastLoad.current = Date.now();
    void loadDay();
  }, [userId, loadInbox, loadMe, loadDay]));

  const onRefresh = async () => {
    setRefreshing(true);
    await Promise.all([loadDay(), feed.refresh(), loadMe()]);
    lastLoad.current = Date.now();
    setRefreshing(false);
  };

  const list = useRef<FlatList>(null);
  useTabReselect('HomeTab', list, () => void onRefresh());

  const today = todayWeekdayIndex();
  const phase = getCurrentPhase(phases, recentLogs);
  const fixedDays = (phase?.days ?? []).filter((day) => isTrainableDay(day) && day.day_of_week != null);
  const restDay = fixedDays.length > 0 && !fixedDays.some((day) => day.day_of_week === today);
  const next = getNextWorkoutDay(phase, getCompletedThisWeek(recentLogs));
  const workoutName = next && (next.day_of_week == null || next.day_of_week === today) ? next.workout?.title ?? null : null;

  const tabs = navigation.getParent() as { navigate: (name: string, params?: object) => void } | undefined;
  const openGoal = (goal: DailyGoalRow) => {
    if (goal.goal_type === 'training') tabs?.navigate('TrainingTab', { screen: 'Program' });
    else if (goal.goal_type === 'meals') { if (!needsPro('nutrition')) tabs?.navigate('NutritionTab', { screen: 'MealsDay', pop: true }); }
    else if (goal.goal_type === 'hydration') navigation.navigate('Hydration');
    else if (goal.goal_type === 'steps') tabs?.navigate('ProfileTab', { screen: 'IntegrationSettings', initial: false });
    else navigation.navigate('Goals');
  };

  const items = useMemo<Item[]>(() => {
    const workouts = feed.items ?? [];
    if (!people?.length || !feed.items) return workouts;
    return [...workouts.slice(0, SUGGESTIONS_AT), 'suggestions', ...workouts.slice(SUGGESTIONS_AT)];
  }, [feed.items, people]);
  const { toggleLike } = feed;
  const renderItem = useCallback(
    ({ item }: { item: Item }) => (item === 'suggestions' ? <SuggestedPeople people={people ?? []} onDismiss={dismiss} /> : <WorkoutCard item={item} onLike={toggleLike} />),
    [people, dismiss, toggleLike],
  );
  const discover = scope === 'discover';
  const empty = (
    <FeedEmpty
      feed={feed}
      message={discover ? t.social.feed_empty_discover : t.social.feed_empty_following}
      action={discover ? undefined : { label: t.social.find_people, onPress: () => navigation.navigate('FindPeople') }}
    />
  );

  return (
    <View style={[styles.flex, { paddingTop: insets.top + spacing.xs }]}>
      <View style={styles.header}>
        <HeaderAvatar />
        <Pressable accessibilityRole="button" onPress={() => setScopeSheet(true)} hitSlop={8} style={styles.title}>
          <AppText variant="h3" color={colors.text.primary} numberOfLines={1}>{discover ? t.social.discover : t.social.home_title}</AppText>
          <Ionicons name="chevron-down" size={16} color={colors.text.secondary} />
        </Pressable>
        <IconButton icon="search" onPress={() => navigation.navigate('FindPeople')} accessibilityLabel={t.social.find_people} />
        <BadgeButton icon="chatbubble-ellipses-outline" count={unreadMessages} label={t.social.messages} onPress={() => navigation.navigate('Messages')} />
        <BadgeButton icon="notifications-outline" count={me?.unread ?? 0} label={t.social.inbox} onPress={() => navigation.navigate('SocialInbox')} />
      </View>

      <FlatList
        ref={list}
        data={items}
        keyExtractor={(item) => (item === 'suggestions' ? item : item.id)}
        renderItem={renderItem}
        showsVerticalScrollIndicator={false}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.6}
        contentContainerStyle={{ paddingBottom: scrollBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={colors.primary.default} />}
        ListHeaderComponent={(
          <View style={styles.top}>
            <View style={styles.banners}>
              <ActiveSessionBanner />
              <ExpiryWarningBanner onPress={() => navigation.navigate('Subscription')} />
            </View>
            {userId ? <WeekStreak userId={userId} onPress={() => navigation.navigate('WorkoutCalendar')} /> : null}
            <TodayGoals workoutName={workoutName} restDay={restDay} onOpen={openGoal} onSeeAll={() => navigation.navigate('Goals')} />
          </View>
        )}
        ListEmptyComponent={empty}
        ListFooterComponent={(
          <>
            {feed.items?.length === 0 && items.length > 0 ? empty : null}
            <FeedFooter loading={feed.loadingMore} />
          </>
        )}
      />

      <BottomSheet visible={scopeSheet} onClose={() => setScopeSheet(false)}>
        {(['following', 'discover'] as const).map((value) => (
          <ListRow
            key={value}
            icon={value === 'following' ? 'home-outline' : 'compass-outline'}
            label={value === 'following' ? t.social.home_title : t.social.discover}
            checked={scope === value}
            onPress={() => { setScope(value); setScopeSheet(false); }}
          />
        ))}
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
  title: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  top: { borderBottomWidth: 8, borderBottomColor: colors.surface.base },
  banners: { paddingHorizontal: layout.screenPadding },
});
