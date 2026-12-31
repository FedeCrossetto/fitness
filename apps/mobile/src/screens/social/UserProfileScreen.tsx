import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Linking, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { SocialProfile } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, BottomSheet, Button, CardSkeleton, EmptyState, ErrorState, IconButton, ListRow, ScreenHeader } from '../../components/common';
import { HeaderAction } from '../../components/home/HeaderAction';
import { FeedEmpty, FeedFooter } from '../../components/social/feedParts';
import { FollowButton } from '../../components/social/FollowButton';
import { ProfileCounters } from '../../components/social/ProfileCounters';
import { WeeklyChart } from '../../components/social/WeeklyChart';
import { WorkoutCard, WorkoutPhoto } from '../../components/social/WorkoutCard';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useWorkoutFeed } from '../../hooks/useWorkoutFeed';
import { shareText } from '../../lib/share';
import { fetchProfile, reportUser, respondFollower, setBlocked } from '../../services/social';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';
import type { SocialStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SocialStackParamList, 'UserProfile'>;

/** Perfil de otra persona. Con la cuenta privada, los entrenamientos se ven recién cuando acepta. */
export function UserProfileScreen({ navigation, route }: Props): React.JSX.Element {
  const { userId } = route.params;
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding(0);
  const forget = useSocialStore((s) => s.forget);
  const [profile, setProfile] = useState<SocialProfile | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [menu, setMenu] = useState<'options' | 'report' | null>(null);
  const visible = Boolean(profile?.can_view);
  const feed = useWorkoutFeed('user', userId, visible);

  const load = useCallback(async () => {
    try {
      setProfile(await fetchProfile(userId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [userId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const name = profile?.name || profile?.username || '';
  const toast = (ok: boolean, text?: string) => {
    if (!ok) useUiStore.getState().showToast('error', t.social.action_error);
    else if (text) useUiStore.getState().showToast('success', text);
  };
  const run = (action: Promise<void>, text?: string) => {
    void action.then(() => { toast(true, text); void load(); void useSocialStore.getState().loadMe(); }).catch(() => toast(false));
  };
  const block = () => {
    setMenu(null);
    if (profile?.blocked) { run(setBlocked(userId, false)); return; }
    // iOS no muestra una alerta mientras se está cerrando un modal.
    setTimeout(() => Alert.alert(i18n(t.social.block_q, { name }), t.social.block_msg, [
      { text: t.ui.cancel, style: 'cancel' },
      { text: t.social.block_yes, style: 'destructive', onPress: () => { forget(userId); run(setBlocked(userId, true)); } },
    ]), 350);
  };

  if (!profile) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title="" />
        {failed ? <ErrorState message={t.social.load_error} onRetry={() => void load()} />
          : profile === null ? <EmptyState hideIllustration title={t.social.gone_title} message={t.social.gone_msg} />
            : <View style={styles.pad}><CardSkeleton /><CardSkeleton /></View>}
      </View>
    );
  }

  const header = (
    <View style={styles.head}>
      {profile.photos.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
          {profile.photos.map((photo) => (
            <Pressable key={photo.log_id} accessibilityRole="button" accessibilityLabel={t.social.workout} onPress={() => navigation.push('SharedWorkout', { logId: photo.log_id })}>
              <WorkoutPhoto path={photo.path} style={styles.photo} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}
      <View style={styles.identity}>
        <Avatar name={name} imageUrl={profile.avatar_url} size={72} />
        <View style={styles.grow}>
          <AppText variant="h3" color={colors.text.primary} numberOfLines={1}>{name}</AppText>
          <ProfileCounters workouts={profile.workouts} followers={profile.followers} following={profile.following} disabled={!visible} onPress={(kind) => navigation.push('People', { kind, userId })} />
        </View>
      </View>
      {profile.bio ? <AppText variant="body14" color={colors.text.secondary}>{profile.bio}</AppText> : null}
      {profile.link ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(profile.link!).catch(() => undefined)}>
          <AppText variant="body14SemiBold" color={colors.primary.text} numberOfLines={1}>{profile.link.replace(/^https?:\/\//, '')}</AppText>
        </Pressable>
      ) : null}
      {profile.community ? (
        <View style={styles.community}>
          <Avatar name={profile.community.name} imageUrl={profile.community.avatar_url} size={24} shape="rounded" />
          <AppText variant="body13Medium" color={colors.text.secondary} numberOfLines={1} style={styles.grow}>{profile.community.name}</AppText>
        </View>
      ) : null}
      {profile.followed_by.length > 0 ? (
        <AppText variant="body13" color={colors.text.tertiary}>{i18n(t.social.followed_by, { names: profile.followed_by.join(', ') })}</AppText>
      ) : null}
      {profile.requested_me ? (
        <View style={styles.request}>
          <AppText variant="body14" color={colors.text.primary} style={styles.grow}>{i18n(t.social.wants_follow, { name })}</AppText>
          <Button size="md" label={t.social.accept} onPress={() => run(respondFollower(userId, true))} />
          <Button size="md" variant="secondary" label={t.social.decline} onPress={() => run(respondFollower(userId, false))} />
        </View>
      ) : null}
      {profile.blocked ? (
        <View style={styles.notice}>
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.social.blocked_title}</AppText>
          <Button size="md" variant="secondary" label={t.social.unblock} onPress={block} />
        </View>
      ) : (
        <FollowButton person={profile} fullWidth onChanged={() => void load()} />
      )}
      {visible ? (
        <>
          <View style={styles.gap}><WeeklyChart userId={userId} controls={false} /></View>
          <ListRow icon="git-compare-outline" label={t.social.compare} sub={i18n(t.social.compare_sub, { name })} onPress={() => navigation.push('CompareAthletes', { userId, name })} />
          <AppText variant="body16SemiBold" color={colors.text.primary} style={styles.gap}>{t.social.workouts}</AppText>
        </>
      ) : profile.blocked ? null : (
        <View style={styles.notice}>
          <Ionicons name="lock-closed-outline" size={36} color={colors.text.tertiary} />
          <AppText variant="body16SemiBold" color={colors.text.primary}>{t.social.private_title}</AppText>
          <AppText variant="body14" color={colors.text.secondary} align="center">{t.social.private_msg}</AppText>
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.flex}>
      <ScreenHeader
        title={`@${profile.username}`}
        right={(
          <>
            <HeaderAction icon="share" label={t.social.share} onPress={() => shareText(`${name} (@${profile.username}) — Reset`)} />
            <IconButton icon="ellipsis-horizontal" onPress={() => setMenu('options')} accessibilityLabel={t.ui.more_options} />
          </>
        )}
      />
      <FlatList
        data={visible ? feed.items ?? [] : []}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => <WorkoutCard item={item} onLike={feed.toggleLike} />}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.text} onRefresh={() => { setRefreshing(true); void Promise.all([load(), visible ? feed.refresh() : null]).finally(() => setRefreshing(false)); }} />}
        ListHeaderComponent={header}
        ListEmptyComponent={visible ? <FeedEmpty feed={feed} message={t.social.feed_empty_user} /> : null}
        ListFooterComponent={<FeedFooter loading={feed.loadingMore} />}
      />
      <BottomSheet visible={menu === 'options'} onClose={() => setMenu(null)}>
        <ListRow icon="flag-outline" label={t.social.report} danger onPress={() => { setMenu(null); setTimeout(() => setMenu('report'), 350); }} />
        <ListRow icon="ban-outline" label={profile.blocked ? t.social.unblock : t.social.block} danger onPress={block} />
      </BottomSheet>
      <BottomSheet visible={menu === 'report'} onClose={() => setMenu(null)} title={t.social.report_q}>
        {([['spam', t.social.report_spam], ['abuse', t.social.report_abuse], ['content', t.social.report_content]] as const).map(([reason, label]) => (
          <ListRow key={reason} label={label} onPress={() => { setMenu(null); run(reportUser(userId, reason), t.social.report_ok); }} />
        ))}
      </BottomSheet>
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  grow: { flex: 1, minWidth: 0 },
  pad: { paddingHorizontal: layout.screenPadding },
  head: { paddingHorizontal: layout.screenPadding, gap: spacing.sm, paddingBottom: spacing.xs },
  photos: { gap: spacing.xs },
  photo: { width: 120, height: 150, borderRadius: radius.md, backgroundColor: colors.surface.elevated },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.xs },
  community: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  request: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  notice: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  gap: { marginTop: spacing.md },
});
