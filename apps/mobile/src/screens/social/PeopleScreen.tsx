import React, { useCallback, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { matchesSearch, type SocialPerson } from '@reset-fitness/shared';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Button, CardSkeleton, ErrorState, Input, ScreenHeader } from '../../components/common';
import { PersonRow } from '../../components/social/PersonRow';
import { SentRequests } from '../../components/social/SentRequests';
import { fetchPeople, respondFollower, setBlocked } from '../../services/social';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';
import type { SocialStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SocialStackParamList, 'People'>;

/** Seguidores, seguidos, solicitudes o personas bloqueadas. */
export function PeopleScreen({ route }: Props): React.JSX.Element {
  const { kind, userId } = route.params;
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const myId = useAuthStore((s) => s.session?.user.id);
  const mine = !userId || userId === myId;
  const [people, setPeople] = useState<SocialPerson[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState('');

  const load = useCallback(() => {
    void fetchPeople(kind, { userId }).then((list) => { setPeople(list); setFailed(false); }).catch(() => setFailed(true));
  }, [kind, userId]);
  useFocusEffect(load);

  const title = { followers: t.social.followers, following: t.social.following, requests: t.social.requests, blocked: t.social.blocked_people }[kind];
  const empty = { followers: t.social.empty_followers, following: t.social.empty_following, requests: t.social.empty_requests, blocked: t.social.empty_blocked }[kind];
  const shown = (people ?? []).filter((person) => matchesSearch(filter, person.name, person.username));

  const act = (person: SocialPerson, run: () => Promise<void>) => {
    setPeople((prev) => prev?.filter((item) => item.id !== person.id) ?? null);
    void run().then(() => useSocialStore.getState().loadMe()).catch(() => { useUiStore.getState().showToast('error', t.social.action_error); load(); });
  };
  const removeFollower = (person: SocialPerson) => Alert.alert(i18n(t.social.remove_follower_q, { name: person.name || person.username }), undefined, [
    { text: t.ui.cancel, style: 'cancel' },
    { text: t.social.remove, style: 'destructive', onPress: () => act(person, () => respondFollower(person.id, false)) },
  ]);

  const actions = (person: SocialPerson): React.ReactNode => {
    if (kind === 'requests') {
      return (
        <View style={styles.actions}>
          <Button size="md" label={t.social.accept} onPress={() => act(person, () => respondFollower(person.id, true))} />
          <Pressable accessibilityRole="button" accessibilityLabel={`${t.social.decline}: ${person.name || person.username}`} hitSlop={10} onPress={() => act(person, () => respondFollower(person.id, false))}>
            <Ionicons name="close" size={22} color={colors.text.tertiary} />
          </Pressable>
        </View>
      );
    }
    if (kind === 'blocked') return <Button size="md" variant="secondary" label={t.social.unblock} onPress={() => act(person, () => setBlocked(person.id, false))} />;
    if (person.id === myId) return null;
    if (kind === 'followers' && mine) {
      return <Button size="md" variant="secondary" label={t.social.remove} onPress={() => removeFollower(person)} />;
    }
    return undefined;
  };

  return (
    <View style={styles.flex}>
      <ScreenHeader title={title} />
      {failed && !people ? (
        <ErrorState message={t.social.load_error} onRetry={load} />
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(person) => person.id}
          renderItem={({ item }) => <PersonRow person={item} right={actions(item)} />}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: layout.screenPadding, paddingBottom }}
          ListHeaderComponent={(
            <View>
              {(people?.length ?? 0) > 5 ? <Input icon="search" value={filter} onChangeText={setFilter} placeholder={t.social.filter_ph} autoCorrect={false} autoCapitalize="none" containerStyle={styles.search} /> : null}
              {kind === 'following' && mine && !filter ? <SentRequests title={shown.length > 0 ? t.social.following : undefined} /> : null}
            </View>
          )}
          ListEmptyComponent={people ? (
            <AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{filter ? t.social.search_empty : empty}</AppText>
          ) : <View><CardSkeleton /><CardSkeleton /></View>}
        />
      )}
    </View>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  search: { marginBottom: spacing.sm },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  empty: { paddingVertical: spacing.xxl },
});
