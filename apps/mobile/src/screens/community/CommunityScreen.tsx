import React, { useState } from 'react';
import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CommunityFaces } from '../../components/community/CommunityCard';
import { AppText, Avatar, Button, CardSkeleton, EmptyState, ErrorState, ScreenHeader } from '../../components/common';
import { FeedEmpty, FeedFooter } from '../../components/social/feedParts';
import { WorkoutCard } from '../../components/social/WorkoutCard';
import { useCommunity } from '../../hooks/useCommunity';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useWorkoutFeed } from '../../hooks/useWorkoutFeed';
import { useTranslation } from '../../stores/i18nStore';
import { layout, spacing, useTheme, useThemedStyles, type Colors } from '../../theme';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'Community'>;

/** La comunidad: de qué se trata, el chat, lo que publica el equipo y, al tocar las caras, quiénes participan. */
export function CommunityScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const { community, failed, reload } = useCommunity();
  const [refreshing, setRefreshing] = useState(false);
  const feed = useWorkoutFeed('team', undefined, !!community);

  if (!community) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title={t.community.title} />
        {failed ? <ErrorState message={t.community.load_error} onRetry={() => void reload()} />
          : community === null ? <EmptyState hideIllustration title={t.community.gone_title} message={t.community.gone_msg} />
            : <View style={styles.pad}><CardSkeleton /><CardSkeleton /></View>}
      </View>
    );
  }

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.community.title} />
      <FlatList
        data={feed.items ?? []}
        keyExtractor={(post) => post.id}
        onEndReached={feed.loadMore}
        onEndReachedThreshold={0.6}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.text} onRefresh={() => { setRefreshing(true); void Promise.all([reload(), feed.refresh()]).finally(() => setRefreshing(false)); }} />}
        ListHeaderComponent={(
          <View style={styles.head}>
            <Avatar name={community.name} imageUrl={community.avatar_url} size={104} shape="rounded" />
            <AppText variant="h2" color={colors.text.primary} align="center">{community.name}</AppText>
            {community.description ? <AppText variant="body14" color={colors.text.secondary} align="center">{community.description}</AppText> : null}
            <Pressable accessibilityRole="button" accessibilityLabel={t.community.people} onPress={() => navigation.navigate('CommunityPeople')} style={({ pressed }) => [styles.people, pressed && styles.pressed]}>
              <CommunityFaces community={community} ring={colors.background} />
              <Ionicons name="chevron-forward" size={16} color={colors.text.tertiary} />
            </Pressable>
            <Button
              fullWidth
              label={community.unread > 0 ? i18n(t.community.open_chat_n, { n: community.unread }) : t.community.open_chat}
              onPress={() => navigation.navigate('CommunityChat', { communityId: community.id, communityName: community.name, communityAvatarUrl: community.avatar_url, auto: true })}
              style={styles.chat}
            />
            {community.mine ? <AppText variant="body12" color={colors.text.tertiary} align="center">{t.community.admin_note}</AppText> : null}
            <AppText variant="body16SemiBold" color={colors.text.primary} style={styles.section}>{t.community.posts}</AppText>
          </View>
        )}
        renderItem={({ item }) => <WorkoutCard item={item} onLike={feed.toggleLike} />}
        ListEmptyComponent={<FeedEmpty feed={feed} title={t.community.posts_empty_title} message={t.community.posts_empty} />}
        ListFooterComponent={<FeedFooter loading={feed.loadingMore} />}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: layout.screenPadding },
  head: { paddingHorizontal: layout.screenPadding, alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  chat: { marginTop: spacing.sm },
  people: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44, paddingHorizontal: spacing.sm },
  pressed: { opacity: 0.6 },
  section: { alignSelf: 'stretch', marginTop: spacing.md },
});
