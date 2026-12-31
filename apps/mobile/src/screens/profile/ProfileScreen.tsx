import React, { useCallback, useRef, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { yearReviewFor } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, MentoriaTag, MyAvatar } from '../../components/common';
import { TrophyBadge } from '../../components/achievements/TrophyBadge';
import { CommunityCard } from '../../components/community/CommunityCard';
import { HeaderAction } from '../../components/home/HeaderAction';
import { FeedEmpty, FeedFooter } from '../../components/social/feedParts';
import { ProfileCounters } from '../../components/social/ProfileCounters';
import { WeeklyChart } from '../../components/social/WeeklyChart';
import { WorkoutCard } from '../../components/social/WorkoutCard';
import { useTabReselect } from '../../lib/tabReselect';
import { useCommunity } from '../../hooks/useCommunity';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useWorkoutFeed } from '../../hooks/useWorkoutFeed';
import { hapticSelect } from '../../lib/haptics';
import { inviteFriend } from '../../lib/share';
import { getTrophyStats, type TrophyStats } from '../../services/trophies';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import type { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'ProfileMain'>;
type Tile = { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void };

/** Mi perfil: números, progreso, trofeos y todos mis entrenamientos. La tuerca abre los ajustes. */
export function ProfileScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const insets = useSafeAreaInsets();
  const paddingBottom = useTabBarScrollPadding(0);
  const userId = useAuthStore((s) => s.session?.user.id);
  const profile = useAuthStore((s) => s.profile);
  const me = useSocialStore((s) => s.me);
  const loadMe = useSocialStore((s) => s.loadMe);
  const feed = useWorkoutFeed('me');
  const [trophies, setTrophies] = useState<TrophyStats | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const { community, reload: reloadCommunity } = useCommunity();

  const load = useCallback(async () => {
    if (!userId) return;
    await Promise.all([loadMe(), getTrophyStats(userId).then(setTrophies).catch(() => undefined)]);
  }, [userId, loadMe]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  const reload = () => Promise.all([load(), feed.refresh(), reloadCommunity()]);
  const onRefresh = () => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); };
  const list = useRef<FlatList>(null);
  useTabReselect('ProfileTab', list, reload);

  const name = me?.name || profile?.full_name || '';
  const reviewYear = yearReviewFor(new Date());
  const tiles: Tile[] = [
    { icon: 'stats-chart-outline', label: t.social.statistics, onPress: () => navigation.navigate('Dashboard') },
    { icon: 'barbell-outline', label: t.social.exercises, onPress: () => navigation.navigate('Records') },
    { icon: 'body-outline', label: t.social.measures, onPress: () => navigation.navigate('Measurements') },
    { icon: 'calendar-outline', label: t.social.calendar, onPress: () => navigation.navigate('WorkoutCalendar') },
    { icon: 'images-outline', label: t.social.photos, onPress: () => navigation.navigate('ProgressPhotos') },
    { icon: 'flag-outline', label: t.settings.goals, onPress: () => navigation.navigate('Goals') },
  ];

  const header = (
    <View style={styles.head}>
      <View style={styles.identity}>
        <Pressable accessibilityRole="button" accessibilityLabel={t.social.edit_profile} onPress={() => navigation.navigate('EditProfile')}>
          <MyAvatar size={76} />
        </Pressable>
        <View style={styles.grow}>
          <MentoriaTag />
          <AppText variant="h3" color={colors.text.primary} numberOfLines={1}>{name}</AppText>
          <ProfileCounters workouts={me?.workouts ?? 0} followers={me?.followers ?? 0} following={me?.following ?? 0} disabled={!me} onPress={(kind) => navigation.push('People', { kind })} />
        </View>
      </View>
      {me?.bio ? <AppText variant="body14" color={colors.text.secondary}>{me.bio}</AppText> : null}
      {me?.link ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(me.link!).catch(() => undefined)}>
          <AppText variant="body14SemiBold" color={colors.primary.text} numberOfLines={1}>{me.link.replace(/^https?:\/\//, '')}</AppText>
        </Pressable>
      ) : null}
      {me && me.requests > 0 ? (
        <Pressable accessibilityRole="button" onPress={() => navigation.push('People', { kind: 'requests' })} style={styles.banner}>
          <Ionicons name="person-add-outline" size={20} color={colors.text.primary} />
          <AppText variant="body14Medium" color={colors.text.primary} style={styles.grow}>{me.requests === 1 ? t.social.request_banner : i18n(t.social.requests_banner, { n: me.requests })}</AppText>
          <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
        </Pressable>
      ) : null}

      {userId ? <View style={styles.section}><WeeklyChart userId={userId} /></View> : null}

      {community ? <View style={styles.section}><CommunityCard community={community} onPress={() => navigation.navigate('Community')} /></View> : null}

      <AppText variant="body16SemiBold" color={colors.text.primary} style={styles.section}>{t.social.dashboard}</AppText>
      <View style={styles.grid}>
        {tiles.map((tile) => (
          <Pressable key={tile.label} accessibilityRole="button" onPress={() => { hapticSelect(); tile.onPress(); }} style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
            <Ionicons name={tile.icon} size={20} color={colors.text.primary} />
            <AppText variant="body14Medium" color={colors.text.primary} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.grow}>{tile.label}</AppText>
          </Pressable>
        ))}
      </View>

      <Pressable accessibilityRole="button" onPress={() => navigation.navigate('Achievements')} style={({ pressed }) => [styles.trophies, styles.section, pressed && styles.pressed]}>
        <TrophyBadge size={56} locked={!trophies?.total} />
        <View style={styles.grow}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.social.trophies}</AppText>
          {trophies ? (
            <AppText variant="body13" color={colors.text.secondary}>
              {[i18n(t.social.trophies_n, { n: trophies.total }), trophies.currentStreak > 1 ? i18n(t.social.streak_n, { n: trophies.currentStreak }) : null].filter(Boolean).join(' · ')}
            </AppText>
          ) : null}
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
      </Pressable>

      {reviewYear ? (
        <Pressable accessibilityRole="button" onPress={() => navigation.navigate('YearReview', { year: reviewYear })}>
          <LinearGradient colors={['#0E3B2E', '#1B1B4B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.review}>
            <AppText variant="h3" color="#fff">{i18n(t.social.year_review, { y: reviewYear })}</AppText>
            <AppText variant="body14" color="#ffffffcc">{t.social.year_review_sub}</AppText>
          </LinearGradient>
        </Pressable>
      ) : null}

      <AppText variant="body16SemiBold" color={colors.text.primary} style={styles.section}>{t.social.workouts}</AppText>
    </View>
  );

  return (
    <View style={styles.flex}>
      <View style={[styles.top, { paddingTop: insets.top + spacing.xs }]}>
        <AppText variant="body17SemiBold" color={colors.text.primary} numberOfLines={1} style={styles.grow}>{me ? `@${me.username}` : t.profile.title}</AppText>
        <HeaderAction icon="edit" label={t.social.edit_profile} onPress={() => navigation.navigate('EditProfile')} />
        {me ? <HeaderAction icon="share" label={t.social.share_profile} onPress={() => inviteFriend(me.username, t.social)} /> : null}
        <HeaderAction icon="settings" label={t.settings.title} onPress={() => navigation.navigate('Settings')} />
      </View>
      <FlatList
        ref={list}
        data={feed.items ?? []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <WorkoutCard item={item} onLike={feed.toggleLike} />}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.text} onRefresh={onRefresh} />}
        ListHeaderComponent={header}
        ListEmptyComponent={<FeedEmpty feed={feed} message={t.social.feed_empty_me} />}
        ListFooterComponent={<FeedFooter loading={feed.loadingMore} />}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: layout.screenPadding, paddingBottom: spacing.xs },
  head: { paddingHorizontal: layout.screenPadding, gap: spacing.sm },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: layout.minHitTarget, paddingHorizontal: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  section: { marginTop: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  tile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexGrow: 1, flexBasis: '46%', height: 52, paddingHorizontal: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface.base },
  trophies: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface.base },
  review: { padding: spacing.lg, borderRadius: radius.md, gap: 4, marginTop: spacing.sm },
  pressed: { opacity: 0.7 },
});
