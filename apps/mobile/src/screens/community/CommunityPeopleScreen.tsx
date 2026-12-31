import React, { useState } from 'react';
import { Alert, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { matchesSearch } from '@reset-fitness/shared';
import { AppText, Avatar, CardSkeleton, EmptyState, ErrorState, Input, ScreenHeader } from '../../components/common';
import { useCommunity } from '../../hooks/useCommunity';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { removeFromCommunity, type CommunityPerson } from '../../services/community';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { layout, radius, spacing, useTheme, useThemedStyles, type Colors } from '../../theme';
import type { HomeStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<HomeStackParamList, 'CommunityPeople'>;

/** Quiénes participan de la comunidad. El entrenador puede sacar gente. */
export function CommunityPeopleScreen({ navigation }: Props): React.JSX.Element {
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
        <ScreenHeader title={t.community.people} />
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
      <ScreenHeader title={t.community.people} />
      <FlatList
        data={community.people.filter((person) => matchesSearch(filter, person.name, person.username))}
        keyExtractor={(person) => person.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom }}
        refreshControl={<RefreshControl refreshing={refreshing} tintColor={colors.primary.text} onRefresh={() => { setRefreshing(true); void reload().finally(() => setRefreshing(false)); }} />}
        ListHeaderComponent={community.people.length > 12 ? <Input icon="search" value={filter} onChangeText={setFilter} placeholder={t.social.filter_ph} autoCorrect={false} autoCapitalize="none" containerStyle={styles.pad} /> : null}
        ListEmptyComponent={<AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{t.social.search_empty}</AppText>}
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
      />
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: layout.screenPadding },
  empty: { marginTop: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.screenPadding, paddingVertical: spacing.xs },
  person: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  pressed: { opacity: 0.6 },
  text: { flex: 1, minWidth: 0 },
  coach: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: colors.primary.muted },
});
