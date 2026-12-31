import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { SocialNotice } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, Button, CardSkeleton, EmptyState, ErrorState, ScreenHeader } from '../../components/common';
import { FollowButton } from '../../components/social/FollowButton';
import { timeAgo } from '../../lib/ago';
import { fetchNotices, respondFollower } from '../../services/social';
import { useSocialNavigation } from '../../hooks/useSocialNavigation';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';

/** Notificaciones: seguidores, solicitudes, me gusta y comentarios. */
export function SocialInboxScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const navigation = useSocialNavigation();
  const paddingBottom = useTabBarScrollPadding();
  const requests = useSocialStore((s) => s.me?.requests ?? 0);
  const [notices, setNotices] = useState<SocialNotice[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setNotices(await fetchNotices());
      setFailed(false);
      void useSocialStore.getState().loadMe();
    } catch {
      setFailed(true);
    }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const respond = (notice: SocialNotice, accept: boolean) => {
    setNotices((prev) => prev?.filter((item) => item.id !== notice.id) ?? null);
    void respondFollower(notice.user.id, accept)
      .then(() => { void useSocialStore.getState().loadMe(); void load(); })
      .catch(() => { useUiStore.getState().showToast('error', t.social.action_error); void load(); });
  };

  const renderItem = ({ item }: { item: SocialNotice }) => {
    const text = i18n(t.social[`n_${item.kind}` as const], { title: item.title ?? '' }).trim();
    const openPerson = () => navigation.push('UserProfile', { userId: item.user.id });
    return (
      <Pressable
        accessibilityRole="button"
        onPress={() => (item.log_id ? navigation.push('SharedWorkout', { logId: item.log_id, comment: item.kind === 'comment' || item.kind === 'discussion' }) : openPerson())}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <Pressable accessibilityRole="button" accessibilityLabel={item.user.name ?? item.user.username} onPress={openPerson}>
          <Avatar name={item.user.name || item.user.username} imageUrl={item.user.avatar_url} size={48} />
        </Pressable>
        <View style={styles.text}>
          <AppText variant="body14" color={colors.text.primary}>
            <AppText variant="body14SemiBold" color={colors.text.primary}>{item.user.name || item.user.username}</AppText> {text}
          </AppText>
          <AppText variant="body12" color={colors.text.tertiary}>{timeAgo(item.at, t.social)}</AppText>
          {item.kind === 'request' ? (
            <View style={styles.actions}>
              <Button size="md" label={t.social.accept} onPress={() => respond(item, true)} />
              <Button size="md" variant="secondary" label={t.social.decline} onPress={() => respond(item, false)} />
            </View>
          ) : null}
        </View>
        {item.kind === 'follow' ? <FollowButton person={item.user} /> : null}
        {item.read ? null : <View style={styles.dot} />}
      </Pressable>
    );
  };

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.social.inbox} />
      {failed && !notices ? (
        <ErrorState message={t.social.load_error} onRetry={() => void load()} />
      ) : (
        <FlatList
          data={notices ?? []}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom }}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.default} onRefresh={() => { setRefreshing(true); void load().finally(() => setRefreshing(false)); }} />}
          ListHeaderComponent={requests > 0 ? (
            <Pressable accessibilityRole="button" onPress={() => navigation.navigate('People', { kind: 'requests' })} style={styles.row}>
              <Ionicons name="person-add-outline" size={22} color={colors.text.primary} />
              <AppText variant="body16Medium" color={colors.text.primary} style={styles.text}>
                {requests === 1 ? t.social.request_banner : i18n(t.social.requests_banner, { n: requests })}
              </AppText>
              <Ionicons name="chevron-forward" size={18} color={colors.text.tertiary} />
            </Pressable>
          ) : null}
          ListEmptyComponent={notices ? <EmptyState hideIllustration title={t.social.inbox} message={t.social.inbox_empty} /> : <View><CardSkeleton /><CardSkeleton /></View>}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 64, paddingVertical: spacing.xs },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0, gap: 2 },
  actions: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.xs },
  dot: { width: 8, height: 8, borderRadius: radius.pill, backgroundColor: colors.primary.default },
});
