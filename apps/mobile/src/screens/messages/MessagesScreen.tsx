import React, { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { matchesSearch } from '@reset-fitness/shared';
import { AppText, Avatar, CardSkeleton, EmptyState, ErrorState, Input, ScreenHeader } from '../../components/common';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { timeAgo } from '../../lib/ago';
import { useHasCoach } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useInboxStore, type InboxThread } from '../../stores/inboxStore';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'Messages'>;

/** Con más conversaciones que estas aparece el buscador. */
const SEARCH_FROM = 8;

export function MessagesScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const scrollBottom = useTabBarScrollPadding();
  const { threads, loading, failed, loadInbox } = useInboxStore();
  const isTrainer = useAuthStore((s) => s.profile?.role === 'trainer');
  const hasCoach = useHasCoach();
  const [query, setQuery] = useState('');

  useFocusEffect(useCallback(() => { void loadInbox(); }, [loadInbox]));

  const open = ({ kind, id, name, avatarUrl, auto }: InboxThread) => {
    if (kind === 'group') navigation.navigate('CommunityChat', { communityId: id!, communityName: name ?? undefined, communityAvatarUrl: avatarUrl, auto });
    else navigation.navigate('CoachChat', kind === 'client' ? { clientId: id!, name, avatarUrl } : undefined);
  };

  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.home.messages} />
      {threads.length === 0 ? (
        failed ? <ErrorState message={t.messages.load_error} onRetry={() => void loadInbox()} />
          : loading ? <View style={styles.content}><CardSkeleton /><CardSkeleton /></View>
            : <EmptyState hideIllustration title={t.messages.empty_title} message={isTrainer ? t.messages.empty_trainer : t.messages.empty_body} />
      ) : (
        <FlatList
          data={threads.filter((thread) => matchesSearch(query, thread.name ?? ''))}
          keyExtractor={(item) => item.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={[styles.content, { paddingBottom: scrollBottom }]}
          ListHeaderComponent={threads.length > SEARCH_FROM ? (
            <Input icon="search" value={query} onChangeText={setQuery} placeholder={t.messages.search} autoCorrect={false} containerStyle={styles.search} />
          ) : null}
          renderItem={({ item }) => {
            const locked = item.kind === 'coach' && !item.lastAt && !hasCoach;
            const name = item.name ?? { coach: t.messages.my_coach, client: t.messages.client, group: t.messages.group }[item.kind];
            const preview = item.lastMessage ?? { coach: t.messages.write_anytime, client: t.messages.no_chat, group: t.messages.group_chat }[item.kind];
            return (
              <Pressable accessibilityRole="button" onPress={() => open(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Avatar name={name} imageUrl={item.avatarUrl} size={52} shape={item.kind === 'group' ? 'rounded' : 'circle'} />
                <View style={styles.body}>
                  <View style={styles.line}>
                    <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={1} style={styles.body}>{name}</AppText>
                    {item.lastAt ? <AppText variant="body12" color={colors.text.tertiary}>{timeAgo(item.lastAt, t.social)}</AppText> : null}
                  </View>
                  <View style={styles.line}>
                    <AppText variant="body14" color={item.unread > 0 ? colors.text.primary : colors.text.tertiary} numberOfLines={locked ? 2 : 1} style={styles.body}>{locked ? t.plans.reason.chat : preview}</AppText>
                    {item.unread > 0 ? <View style={styles.badge}><AppText variant="caps11" color={colors.primary.onText}>{item.unread > 9 ? '9+' : String(item.unread)}</AppText></View> : null}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.screenPadding },
  search: { marginBottom: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  pressed: { opacity: 0.6 },
  body: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { minWidth: 20, height: 20, borderRadius: radius.pill, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary.default },
});
