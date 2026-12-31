import React, { useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { matchesSearch } from '@reset-fitness/shared';
import { CommunityFaces } from '../../components/community/CommunityCard';
import { AppText, Avatar, Button, CardSkeleton, EmptyState, ErrorState, Input, ScreenHeader } from '../../components/common';
import { useCommunity } from '../../hooks/useCommunity';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { removeFromCommunity, type CommunityPerson } from '../../services/community';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { layout, radius, spacing, useTheme, useThemedStyles, type Colors } from '../../theme';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'Community'>;

/** La comunidad: de qué se trata, el chat y quiénes participan. El entrenador puede sacar gente. */
export function CommunityScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const myId = useAuthStore((s) => s.session?.user.id);
  const { community, failed, reload } = useCommunity();
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState('');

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

  const name = (person: CommunityPerson) => person.name || person.username || t.messages.member;
  const remove = (person: CommunityPerson) => Alert.alert(i18n(t.community.remove_q, { name: name(person) }), t.community.remove_msg, [
    { text: t.ui.cancel, style: 'cancel' },
    {
      text: t.community.remove, style: 'destructive',
      onPress: () => void removeFromCommunity(community.id, person.id).catch(() => useUiStore.getState().showToast('error', t.social.action_error)).finally(() => void reload()),
    },
  ]);

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.community.title} />
      <FlatList
        data={community.people.filter((person) => matchesSearch(filter, person.name, person.username))}
        keyExtractor={(person) => person.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.pad, { paddingBottom }]}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.text} onRefresh={() => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); }} />}
        ListHeaderComponent={(
          <View style={styles.head}>
            <Avatar name={community.name} imageUrl={community.avatar_url} size={104} shape="rounded" />
            <AppText variant="h2" color={colors.text.primary} align="center">{community.name}</AppText>
            {community.description ? <AppText variant="body14" color={colors.text.secondary} align="center">{community.description}</AppText> : null}
            <CommunityFaces community={community} ring={colors.background} />
            <Button
              fullWidth
              label={community.unread > 0 ? i18n(t.community.open_chat_n, { n: community.unread }) : t.community.open_chat}
              onPress={() => navigation.navigate('CommunityChat', { communityId: community.id, communityName: community.name, communityAvatarUrl: community.avatar_url, auto: true })}
              style={styles.chat}
            />
            {community.mine ? <AppText variant="body12" color={colors.text.tertiary} align="center">{t.community.admin_note}</AppText> : null}
            <AppText variant="body17SemiBold" color={colors.text.primary} style={styles.section}>{t.community.people}</AppText>
            {community.people.length > 12 ? <Input icon="search" value={filter} onChangeText={setFilter} placeholder={t.social.filter_ph} autoCorrect={false} autoCapitalize="none" containerStyle={styles.search} /> : null}
          </View>
        )}
        renderItem={({ item }) => (
          <View style={styles.row}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={name(item)}
              disabled={item.id === myId || !item.username}
              onPress={() => navigation.push('UserProfile', { userId: item.id })}
              style={({ pressed }) => [styles.person, pressed && styles.pressed]}
            >
              <Avatar name={name(item)} imageUrl={item.avatar_url} size={48} />
              <View style={styles.text}>
                <AppText variant="body16Medium" color={colors.text.primary} numberOfLines={1}>{name(item)}{item.id === myId ? ` ${t.community.you}` : ''}</AppText>
                {item.username ? <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>@{item.username}</AppText> : null}
              </View>
            </Pressable>
            {item.coach ? <View style={styles.coach}><AppText variant="body12Medium" color={colors.primary.text}>{t.community.coach}</AppText></View>
              : community.mine ? (
                <Pressable accessibilityRole="button" accessibilityLabel={`${t.community.remove}: ${name(item)}`} hitSlop={12} onPress={() => remove(item)}>
                  <Ionicons name="person-remove-outline" size={20} color={colors.text.tertiary} />
                </Pressable>
              ) : null}
          </View>
        )}
        ListEmptyComponent={<AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.section}>{t.social.search_empty}</AppText>}
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: layout.screenPadding },
  head: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm },
  chat: { marginTop: spacing.sm },
  section: { alignSelf: 'stretch', marginTop: spacing.lg },
  search: { alignSelf: 'stretch' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0 },
  coach: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primary.muted },
});
